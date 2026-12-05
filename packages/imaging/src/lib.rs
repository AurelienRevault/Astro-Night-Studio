// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

//! Native module of the app: fast measurements on FITS frames, called from Node (napi-rs).

pub mod fits;
pub mod measure;

use napi::bindgen_prelude::*;
use napi::{Env, Task};
use napi_derive::napi;
use rayon::prelude::*;

#[napi(object)]
#[derive(Clone)]
pub struct MeasureOptions {
    /// Bayer pattern of the sensor (e.g. "GBRG").
    pub bayer: String,
    /// Star detection threshold, in sigma (10 by default).
    pub star_sigma: Option<f64>,
}

#[napi(object)]
pub struct FrameMeasure {
    pub path: String,
    /// Error message if the frame could not be measured.
    pub error: Option<String>,
    pub width: u32,
    pub height: u32,
    pub sky_adu: f64,
    pub corners_adu: Vec<f64>,
    pub noise_mad: f64,
    pub stars: u32,
    /// Median FWHM of the stars, in pixels (NaN if no star could be measured).
    pub fwhm_px: f64,
    /// Median elongation of the stars, 1 − minor / major axis (NaN if no star could be measured).
    pub elongation: f64,
    /// Number of stars used for the shape measurement.
    pub shape_stars: u32,
    /// Brightest stars, flattened as [x0, y0, x1, y1, …] in pixels, brightest first.
    pub star_positions: Vec<f64>,
}

fn measure_path(path: &str, opts: &MeasureOptions) -> FrameMeasure {
    let params = measure::MeasureParams {
        bayer: opts.bayer.clone(),
        star_sigma: opts.star_sigma.unwrap_or(10.0) as f32,
    };
    let result = std::fs::read(path)
        .map_err(|e| format!("cannot read file: {e}"))
        .and_then(|bytes| fits::read_fits(&bytes))
        .and_then(|img| measure::measure(&img, &params));
    match result {
        Ok(m) => FrameMeasure {
            path: path.to_string(),
            error: None,
            width: m.width,
            height: m.height,
            sky_adu: m.sky_adu,
            corners_adu: m.corners_adu.to_vec(),
            noise_mad: m.noise_mad,
            stars: m.stars,
            fwhm_px: m.fwhm_px,
            elongation: m.elongation,
            shape_stars: m.shape_stars,
            star_positions: m.star_positions.iter().flat_map(|&(x, y)| [x, y]).collect(),
        },
        Err(e) => FrameMeasure {
            path: path.to_string(),
            error: Some(e),
            width: 0,
            height: 0,
            sky_adu: f64::NAN,
            corners_adu: vec![],
            noise_mad: f64::NAN,
            stars: 0,
            fwhm_px: f64::NAN,
            elongation: f64::NAN,
            shape_stars: 0,
            star_positions: vec![],
        },
    }
}

/// Measures one frame (blocking call: prefer `measureFrames` from the user interface).
#[napi]
pub fn measure_frame(path: String, options: MeasureOptions) -> FrameMeasure {
    measure_path(&path, &options)
}

pub struct MeasureFramesTask {
    paths: Vec<String>,
    options: MeasureOptions,
}

impl Task for MeasureFramesTask {
    type Output = Vec<FrameMeasure>;
    type JsValue = Vec<FrameMeasure>;

    fn compute(&mut self) -> Result<Self::Output> {
        let opts = self.options.clone();
        Ok(self.paths.par_iter().map(|p| measure_path(p, &opts)).collect())
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output)
    }
}

/// Measures several frames in parallel, on every core, without blocking Node.
/// Results keep the order of the paths; an unreadable frame carries a message in `error`.
#[napi(ts_return_type = "Promise<Array<FrameMeasure>>")]
pub fn measure_frames(paths: Vec<String>, options: MeasureOptions) -> AsyncTask<MeasureFramesTask> {
    AsyncTask::new(MeasureFramesTask { paths, options })
}
