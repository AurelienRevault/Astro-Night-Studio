// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

//! Quality measurements of a raw frame, on one of the two green channels of the Bayer matrix.
//!
//! Method checked by hand on the M31 nights (handover notes of 2026-11-29):
//! - sky: raw green median in the four corners (to be compared between nights: the Vespera
//!   already applies its white balance, so the absolute level has no physical meaning);
//! - noise: dispersion of the green pixels after subtracting a smoothed background, expressed
//!   as a MAD equivalent but computed as a clipped standard deviation so it is not quantized;
//! - stars: local maxima more than N sigma above the background, spread over several pixels
//!   (a lone bright pixel is a hot pixel, not a star);
//! - star shape: elliptical Gaussian fitted to unsaturated bright stars, giving the FWHM and the
//!   elongation without depending on the sky noise;
//! - star positions: the brightest stars, used later to align the frames with each other.

use crate::fits::FitsImage;

pub struct MeasureParams {
    pub bayer: String,
    pub star_sigma: f32,
}

#[derive(Debug, Clone)]
pub struct Measures {
    pub width: u32,
    pub height: u32,
    /// Raw sky background, in ADU (mean of the two middle corner medians).
    pub sky_adu: f64,
    /// Raw background of each corner: top-left, top-right, bottom-left, bottom-right (ADU).
    pub corners_adu: [f64; 4],
    /// Noise of the green channel after background subtraction, as a MAD equivalent (0.6745 × std).
    pub noise_mad: f64,
    /// Number of detected stars.
    pub stars: u32,
    /// Median FWHM of the stars, in pixels of the full-resolution frame (NaN if no star could be measured).
    pub fwhm_px: f64,
    /// Median elongation of the stars, 1 − minor axis / major axis (NaN if no star could be measured).
    pub elongation: f64,
    /// Number of stars used for the shape measurement.
    pub shape_stars: u32,
    /// Brightest stars, (column, row) in pixels of the full-resolution frame, brightest first.
    pub star_positions: Vec<(f64, f64)>,
}

/// Number of brightest stars kept for aligning the frames.
const POSITION_STARS: usize = 40;
/// Number of brightest unsaturated stars used for the shape measurement.
const SHAPE_STARS: usize = 200;
/// Minimum peak of a star used for the shape measurement, in sigma.
const SHAPE_MIN_SIGMA: f32 = 20.0;


/// Position (column, row) of the first green pixel in the 2×2 cell of the matrix.
fn green_offset(bayer: &str) -> Result<(usize, usize), String> {
    match bayer.trim().to_ascii_uppercase().as_str() {
        "GBRG" | "GRBG" => Ok((0, 0)),
        "RGGB" | "BGGR" => Ok((1, 0)),
        other => Err(format!("unknown Bayer pattern: {other}")),
    }
}

/// Single-channel image (width, height, pixels).
struct Plane {
    w: usize,
    h: usize,
    px: Vec<f32>,
}

fn green_plane(img: &FitsImage, bayer: &str) -> Result<Plane, String> {
    let (ox, oy) = green_offset(bayer)?;
    let w = (img.width - ox) / 2;
    let h = (img.height - oy) / 2;
    let mut px = Vec::with_capacity(w * h);
    for y in 0..h {
        let row = (2 * y + oy) * img.width;
        for x in 0..w {
            px.push(img.data[row + 2 * x + ox]);
        }
    }
    Ok(Plane { w, h, px })
}

fn median(v: &mut [f32]) -> f32 {
    if v.is_empty() {
        return f32::NAN;
    }
    let mid = v.len() / 2;
    let (_, m, _) = v.select_nth_unstable_by(mid, |a, b| a.total_cmp(b));
    *m
}

fn region_median(p: &Plane, x0: usize, y0: usize, w: usize, h: usize) -> f32 {
    let mut v = Vec::with_capacity(w * h);
    for y in y0..y0 + h {
        v.extend_from_slice(&p.px[y * p.w + x0..y * p.w + x0 + w]);
    }
    median(&mut v)
}

/// Smoothed background: median per block, then bilinear interpolation between block centres.
fn background(p: &Plane, block: usize) -> Vec<f32> {
    let gw = p.w.div_ceil(block);
    let gh = p.h.div_ceil(block);
    let mut grid = vec![0f32; gw * gh];
    for gy in 0..gh {
        for gx in 0..gw {
            let x0 = gx * block;
            let y0 = gy * block;
            let w = block.min(p.w - x0);
            let h = block.min(p.h - y0);
            grid[gy * gw + gx] = region_median(p, x0, y0, w, h);
        }
    }
    let mut bg = vec![0f32; p.w * p.h];
    let half = block as f32 / 2.0;
    for y in 0..p.h {
        let fy = ((y as f32 - half) / block as f32).clamp(0.0, (gh - 1) as f32);
        let y0 = fy.floor() as usize;
        let y1 = (y0 + 1).min(gh - 1);
        let ty = fy - y0 as f32;
        for x in 0..p.w {
            let fx = ((x as f32 - half) / block as f32).clamp(0.0, (gw - 1) as f32);
            let x0 = fx.floor() as usize;
            let x1 = (x0 + 1).min(gw - 1);
            let tx = fx - x0 as f32;
            let a = grid[y0 * gw + x0] * (1.0 - tx) + grid[y0 * gw + x1] * tx;
            let b = grid[y1 * gw + x0] * (1.0 - tx) + grid[y1 * gw + x1] * tx;
            bg[y * p.w + x] = a * (1.0 - ty) + b * ty;
        }
    }
    bg
}

struct Star {
    x: usize,
    y: usize,
    peak: f32,
    /// Sum of the 5×5 pixels around the peak: ranks the stars even when their cores are saturated.
    flux: f32,
}

/// Local maxima above `threshold` (5×5 neighbourhood) with at least 4 of their 8 neighbours
/// above `neighbour_threshold`: a star covers several pixels, a hot pixel only one.
fn find_stars(res: &[f32], w: usize, h: usize, threshold: f32, neighbour_threshold: f32) -> Vec<Star> {
    const R: usize = 2;
    let mut stars = Vec::new();
    for y in R + 4..h.saturating_sub(R + 4) {
        for x in R + 4..w.saturating_sub(R + 4) {
            let v = res[y * w + x];
            if v <= threshold {
                continue;
            }
            let mut is_max = true;
            'n: for dy in 0..=2 * R {
                for dx in 0..=2 * R {
                    let (yy, xx) = (y + dy - R, x + dx - R);
                    if yy == y && xx == x {
                        continue;
                    }
                    let u = res[yy * w + xx];
                    // on a tie, only the first pixel (reading order) counts
                    if u > v || (u == v && (yy, xx) < (y, x)) {
                        is_max = false;
                        break 'n;
                    }
                }
            }
            if !is_max {
                continue;
            }
            let mut lit = 0;
            for dy in 0..3 {
                for dx in 0..3 {
                    if (dy, dx) != (1, 1) && res[(y + dy - 1) * w + x + dx - 1] > neighbour_threshold {
                        lit += 1;
                    }
                }
            }
            if lit >= 4 {
                let mut flux = 0.0;
                for dy in 0..=2 * R {
                    for dx in 0..=2 * R {
                        flux += res[(y + dy - R) * w + x + dx - R];
                    }
                }
                stars.push(Star { x, y, peak: v, flux });
            }
        }
    }
    stars.sort_by(|a, b| b.flux.total_cmp(&a.flux));
    stars
}

/// Half size of the window used for the Gaussian fit, in pixels of the green channel.
const FIT_RADIUS: usize = 4;

/// Solves the 7×7 linear system `a x = b` (Gaussian elimination with partial pivoting).
fn solve7(mut a: [[f64; 7]; 7], mut b: [f64; 7]) -> Option<[f64; 7]> {
    for col in 0..7 {
        let pivot = (col..7).max_by(|&i, &j| a[i][col].abs().total_cmp(&a[j][col].abs()))?;
        if a[pivot][col].abs() < 1e-12 {
            return None;
        }
        a.swap(col, pivot);
        b.swap(col, pivot);
        for row in col + 1..7 {
            let f = a[row][col] / a[col][col];
            for k in col..7 {
                a[row][k] -= f * a[col][k];
            }
            b[row] -= f * b[col];
        }
    }
    let mut x = [0f64; 7];
    for row in (0..7).rev() {
        let mut v = b[row];
        for k in row + 1..7 {
            v -= a[row][k] * x[k];
        }
        x[row] = v / a[row][row];
    }
    Some(x)
}

/// FWHM (green-channel pixels) and elongation of a star, from an elliptical Gaussian fitted to
/// the pixels around it (Levenberg–Marquardt). Unlike moments above a noise threshold, the fit
/// does not depend on the sky noise. None if the window touches a saturated pixel or the fit fails.
fn star_shape(p: &Plane, res: &[f32], s: &Star, saturation: f32) -> Option<(f64, f64)> {
    let r = FIT_RADIUS;
    if s.x < r + 1 || s.y < r + 1 || s.x + r + 1 >= p.w || s.y + r + 1 >= p.h {
        return None;
    }
    let mut px: Vec<(f64, f64, f64)> = Vec::with_capacity((2 * r + 1) * (2 * r + 1));
    for y in s.y - r..=s.y + r {
        for x in s.x - r..=s.x + r {
            if p.px[y * p.w + x] >= saturation {
                return None;
            }
            px.push((x as f64 - s.x as f64, y as f64 - s.y as f64, res[y * p.w + x] as f64));
        }
    }
    // parameters: amplitude, centre x, centre y, inverse covariance (a, b, c), background
    let peak = px.iter().map(|q| q.2).fold(f64::MIN, f64::max);
    let mut q = [peak, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0];
    let eval = |q: &[f64; 7], dx: f64, dy: f64| -> (f64, [f64; 7]) {
        let (ux, uy) = (dx - q[1], dy - q[2]);
        let e = (-0.5 * (q[3] * ux * ux + 2.0 * q[4] * ux * uy + q[5] * uy * uy)).exp();
        let g = q[0] * e;
        let jac = [
            e,
            g * (q[3] * ux + q[4] * uy),
            g * (q[4] * ux + q[5] * uy),
            -0.5 * g * ux * ux,
            -g * ux * uy,
            -0.5 * g * uy * uy,
            1.0,
        ];
        (g + q[6], jac)
    };
    let cost = |q: &[f64; 7]| px.iter().map(|&(dx, dy, v)| (eval(q, dx, dy).0 - v).powi(2)).sum::<f64>();
    let mut lambda = 1e-3;
    let mut current = cost(&q);
    for _ in 0..50 {
        let mut jtj = [[0f64; 7]; 7];
        let mut jtr = [0f64; 7];
        for &(dx, dy, v) in &px {
            let (f, j) = eval(&q, dx, dy);
            let rr = v - f;
            for i in 0..7 {
                jtr[i] += j[i] * rr;
                for k in 0..7 {
                    jtj[i][k] += j[i] * j[k];
                }
            }
        }
        let mut improved = false;
        for _ in 0..10 {
            let mut a = jtj;
            for i in 0..7 {
                a[i][i] *= 1.0 + lambda;
            }
            let Some(step) = solve7(a, jtr) else { break };
            let mut next = q;
            for i in 0..7 {
                next[i] += step[i];
            }
            let c = cost(&next);
            if c.is_finite() && c < current {
                let gain = (current - c) / current.max(1e-12);
                q = next;
                current = c;
                lambda = (lambda / 3.0).max(1e-9);
                improved = true;
                if gain < 1e-6 {
                    return shape_of(&q);
                }
                break;
            }
            lambda *= 4.0;
        }
        if !improved {
            break;
        }
    }
    shape_of(&q)
}

/// FWHM and elongation from the fitted parameters, or None if the fit is not a plausible star.
fn shape_of(q: &[f64; 7]) -> Option<(f64, f64)> {
    let (a, b, c) = (q[3], q[4], q[5]);
    let det = a * c - b * b;
    if q[0] <= 0.0 || det <= 0.0 || a <= 0.0 || q[1].abs() > 1.5 || q[2].abs() > 1.5 {
        return None;
    }
    // covariance = inverse of [[a, b], [b, c]]; its eigenvalues are the squared axes
    let (sxx, syy, sxy) = (c / det, a / det, -b / det);
    let half_trace = (sxx + syy) / 2.0;
    let d = (((sxx - syy) / 2.0).powi(2) + sxy * sxy).sqrt();
    let major = half_trace + d;
    let minor = half_trace - d;
    if minor <= 0.0 {
        return None;
    }
    let (sa, sb) = (major.sqrt(), minor.sqrt());
    Some((2.3548 * (sa * sb).sqrt(), 1.0 - sb / sa))
}

fn median_f64(mut v: Vec<f64>) -> f64 {
    if v.is_empty() {
        return f64::NAN;
    }
    v.sort_by(|a, b| a.total_cmp(b));
    let n = v.len();
    if n % 2 == 1 { v[n / 2] } else { (v[n / 2 - 1] + v[n / 2]) / 2.0 }
}

pub fn measure(img: &FitsImage, params: &MeasureParams) -> Result<Measures, String> {
    let p = green_plane(img, &params.bayer)?;
    if p.w < 64 || p.h < 64 {
        return Err("image too small to be measured".into());
    }

    // Sky: four corners of 10 % of the width and height.
    let cw = (p.w / 10).max(8);
    let ch = (p.h / 10).max(8);
    let corners = [
        region_median(&p, 0, 0, cw, ch),
        region_median(&p, p.w - cw, 0, cw, ch),
        region_median(&p, 0, p.h - ch, cw, ch),
        region_median(&p, p.w - cw, p.h - ch, cw, ch),
    ];
    // Background: mean of the two middle corners (median of an even number of values),
    // so the value does not jump from one corner to another between frames.
    let mut c = corners;
    c.sort_by(|a, b| a.total_cmp(b));
    let sky = (c[1] + c[2]) / 2.0;

    // Noise: MAD of the residual after subtracting a smoothed background (32 px blocks of the green channel).
    let bg = background(&p, 32);
    let res: Vec<f32> = p.px.iter().zip(&bg).map(|(v, b)| v - b).collect();
    let mut tmp = res.clone();
    let med = median(&mut tmp);
    for v in tmp.iter_mut() {
        *v = (*v - med).abs();
    }
    let mad = median(&mut tmp);

    // 3-sigma clipped standard deviation (3 passes): continuous estimate, insensitive to stars.
    let mut sigma = 1.4826 * mad.max(0.5);
    let mut center = med;
    for _ in 0..3 {
        let (mut n, mut s1, mut s2) = (0f64, 0f64, 0f64);
        for &v in &res {
            if (v - center).abs() < 3.0 * sigma {
                let d = (v - center) as f64;
                n += 1.0;
                s1 += d;
                s2 += d * d;
            }
        }
        if n < 10.0 {
            break;
        }
        let mean = s1 / n;
        center += mean as f32;
        sigma = (s2 / n - mean * mean).max(0.0).sqrt() as f32;
        // correction for truncating a normal distribution at ±3 sigma
        sigma /= 0.9866;
    }
    let stars = find_stars(&res, p.w, p.h, center + params.star_sigma * sigma, center + 3.0 * sigma);

    // Shape: unsaturated stars well above the noise. Saturation: 95 % of the brightest pixel,
    // as the sensor clips at its maximum value.
    let saturation = 0.95 * p.px.iter().copied().fold(f32::MIN, f32::max);
    let shapes: Vec<(f64, f64)> = stars
        .iter()
        .filter(|s| s.peak > center + SHAPE_MIN_SIGMA * sigma)
        .filter_map(|s| star_shape(&p, &res, s, saturation))
        .take(SHAPE_STARS)
        .collect();
    let (ox, oy) = green_offset(&params.bayer)?;
    let star_positions = stars
        .iter()
        .take(POSITION_STARS)
        .map(|s| ((2 * s.x + ox) as f64, (2 * s.y + oy) as f64))
        .collect();

    Ok(Measures {
        width: img.width as u32,
        height: img.height as u32,
        sky_adu: sky as f64,
        corners_adu: corners.map(|v| v as f64),
        noise_mad: (0.6745 * sigma) as f64,
        stars: stars.len() as u32,
        // the green channel samples every other pixel: FWHM × 2 in full-resolution pixels
        fwhm_px: 2.0 * median_f64(shapes.iter().map(|s| s.0).collect()),
        elongation: median_f64(shapes.iter().map(|s| s.1).collect()),
        shape_stars: shapes.len() as u32,
        star_positions,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fits::{make_fits, read_fits};

    /// Deterministic pseudo-random generator (no external dependency).
    struct Lcg(u64);
    impl Lcg {
        fn next(&mut self) -> f32 {
            self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            ((self.0 >> 33) as f32) / (u32::MAX >> 1) as f32
        }
        /// Approximate normal distribution (sum of 12 uniforms).
        fn gauss(&mut self) -> f32 {
            (0..12).map(|_| self.next()).sum::<f32>() - 6.0
        }
    }

    #[test]
    fn measures_synthetic_frame() {
        let (w, h) = (400usize, 300usize);
        let mut rng = Lcg(42);
        let sky = 100.0f32;
        let sigma = 10.0f32;
        let mut px: Vec<f32> = (0..w * h).map(|_| 240.0 + sky + sigma * rng.gauss()).collect();
        // 20 round Gaussian stars (sigma 3 px, FWHM 7.06 px) and 5 hot pixels
        for i in 0..20 {
            let cx = 40 + (i % 5) * 70;
            let cy = 40 + (i / 5) * 60;
            for y in cy - 12..=cy + 12 {
                for x in cx - 12..=cx + 12 {
                    let r2 = ((x as f32 - cx as f32).powi(2) + (y as f32 - cy as f32).powi(2)) / (2.0 * 9.0);
                    px[y * w + x] += 1500.0 * (-r2).exp();
                }
            }
        }
        for i in 0..5 {
            px[(20 + 50 * i) * w + 380] += 3000.0;
        }
        let pixels: Vec<u16> = px.iter().map(|v| v.round().clamp(0.0, 65535.0) as u16).collect();
        let img = read_fits(&make_fits(w, h, &pixels)).unwrap();
        let m = measure(&img, &MeasureParams { bayer: "GBRG".into(), star_sigma: 10.0 }).unwrap();
        assert!((m.sky_adu - 340.0).abs() < 3.0, "sky = {}", m.sky_adu);
        // MAD of a Gaussian = 0.6745 sigma
        assert!((m.noise_mad - 6.745).abs() < 0.3, "noise = {}", m.noise_mad);
        assert_eq!(m.stars, 20);
        assert!((m.fwhm_px - 7.06).abs() < 0.8, "fwhm = {}", m.fwhm_px);
        assert!(m.elongation < 0.12, "elongation = {}", m.elongation);
        assert_eq!(m.star_positions.len(), 20);
    }
}
