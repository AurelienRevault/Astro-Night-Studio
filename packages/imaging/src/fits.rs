// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

//! Minimal FITS image reader (primary HDU, 2 axes).

use std::collections::HashMap;

const BLOCK: usize = 2880;
const CARD: usize = 80;

#[derive(Debug)]
pub struct FitsImage {
    pub width: usize,
    pub height: usize,
    /// Physical values (BZERO and BSCALE applied), row by row, origin at the top-left of the file.
    pub data: Vec<f32>,
    pub header: HashMap<String, String>,
}

fn parse_header(bytes: &[u8]) -> Result<(HashMap<String, String>, usize), String> {
    let mut header = HashMap::new();
    let mut pos = 0;
    loop {
        if pos + CARD > bytes.len() {
            return Err("incomplete FITS header (END keyword not found)".into());
        }
        let card = std::str::from_utf8(&bytes[pos..pos + CARD]).map_err(|_| "unreadable FITS header")?;
        pos += CARD;
        let key = card[..8].trim().to_string();
        if key == "END" {
            break;
        }
        if card.len() > 10 && &card[8..10] == "= " {
            let raw = &card[10..];
            let value = if let Some(stripped) = raw.trim_start().strip_prefix('\'') {
                stripped.split('\'').next().unwrap_or("").trim_end().to_string()
            } else {
                raw.split('/').next().unwrap_or("").trim().to_string()
            };
            header.insert(key, value);
        }
    }
    let data_start = pos.div_ceil(BLOCK) * BLOCK;
    Ok((header, data_start))
}

fn num(header: &HashMap<String, String>, key: &str) -> Option<f64> {
    header.get(key).and_then(|v| v.trim().parse::<f64>().ok())
}

pub fn read_fits(bytes: &[u8]) -> Result<FitsImage, String> {
    let (header, start) = parse_header(bytes)?;
    let bitpix = num(&header, "BITPIX").ok_or("missing BITPIX")? as i32;
    let naxis = num(&header, "NAXIS").ok_or("missing NAXIS")? as usize;
    if naxis != 2 {
        return Err(format!("{naxis}-axis image: only 2-axis raw frames are supported"));
    }
    let width = num(&header, "NAXIS1").ok_or("missing NAXIS1")? as usize;
    let height = num(&header, "NAXIS2").ok_or("missing NAXIS2")? as usize;
    let bzero = num(&header, "BZERO").unwrap_or(0.0) as f32;
    let bscale = num(&header, "BSCALE").unwrap_or(1.0) as f32;

    let n = width * height;
    let bpp = (bitpix.unsigned_abs() / 8) as usize;
    let end = start + n * bpp;
    if bytes.len() < end {
        return Err("truncated FITS file".into());
    }
    let raw = &bytes[start..end];
    let mut data = Vec::with_capacity(n);
    match bitpix {
        8 => data.extend(raw.iter().map(|&b| b as f32 * bscale + bzero)),
        16 => data.extend(raw.chunks_exact(2).map(|c| i16::from_be_bytes([c[0], c[1]]) as f32 * bscale + bzero)),
        32 => data.extend(raw.chunks_exact(4).map(|c| i32::from_be_bytes([c[0], c[1], c[2], c[3]]) as f32 * bscale + bzero)),
        -32 => data.extend(raw.chunks_exact(4).map(|c| f32::from_be_bytes([c[0], c[1], c[2], c[3]]) * bscale + bzero)),
        other => return Err(format!("unsupported BITPIX {other}")),
    }
    Ok(FitsImage { width, height, data, header })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn card(s: &str) -> String {
        format!("{s:<80}")
    }

    pub fn make_fits(width: usize, height: usize, pixels: &[u16]) -> Vec<u8> {
        let mut h = String::new();
        for c in [
            "SIMPLE  =                    T",
            "BITPIX  =                   16",
            "NAXIS   =                    2",
            &format!("NAXIS1  = {width:>20}"),
            &format!("NAXIS2  = {height:>20}"),
            "BZERO   =                32768",
            "BSCALE  =                    1",
            "BAYERPAT= 'GBRG    '           / Bayer pattern",
            "END",
        ] {
            h.push_str(&card(c));
        }
        let mut bytes = h.into_bytes();
        bytes.resize(bytes.len().div_ceil(BLOCK) * BLOCK, b' ');
        for &p in pixels {
            let v = (p as i32 - 32768) as i16;
            bytes.extend_from_slice(&v.to_be_bytes());
        }
        bytes.resize(bytes.len().div_ceil(BLOCK) * BLOCK, 0);
        bytes
    }

    #[test]
    fn reads_unsigned_16_bit() {
        let px: Vec<u16> = (0..12).map(|i| 1000 + i).collect();
        let img = read_fits(&make_fits(4, 3, &px)).unwrap();
        assert_eq!((img.width, img.height), (4, 3));
        assert_eq!(img.data[0], 1000.0);
        assert_eq!(img.data[11], 1011.0);
        assert_eq!(img.header.get("BAYERPAT").unwrap(), "GBRG");
    }
}

#[cfg(test)]
pub use tests::make_fits;
