//! Reads the titles of the offered augments in ARAM: Mayhem from the screen.
//!
//! Only the strip with the card titles is captured, and only while the game or
//! the overlay has focus. The image stays in memory, goes to the text
//! recognition built into Windows and is dropped after it. Nothing is saved or
//! sent, and nothing is read from the game's memory. The frontend calls this
//! only in a Mayhem game with the setting on.

use serde::Serialize;

/// A word in the strip. `x` is its centre from the middle of the game window,
/// `y` its centre from the top, both in window heights.
#[derive(Serialize, Debug)]
pub struct ScreenWord {
    text: String,
    x: f64,
    y: f64,
}

/// The words in the title strip; null when the game does not have focus.
#[tauri::command]
pub async fn mayhem_read_titles() -> Result<Option<Vec<ScreenWord>>, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(win::read_titles)
            .await
            .map_err(|e| format!("Screen reading stopped: {e}"))?
    }
    #[cfg(not(target_os = "windows"))]
    Ok(None)
}

#[cfg(target_os = "windows")]
mod win {
    use super::ScreenWord;
    use crate::overlay::focused_game_area;
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };

    /// The strip, in window heights: room for titles of up to three lines,
    /// ending above the category tag, and wide enough for four cards.
    const TOP: f64 = 0.343;
    const BOTTOM: f64 = 0.4265;
    const HALF_WIDTH: f64 = 0.65;
    /// The strip is enlarged to at least this height, so that small windows
    /// still give letters large enough to recognize.
    const MIN_HEIGHT: usize = 180;

    /// Pixels as blue, green, red, alpha.
    pub struct Image {
        pub width: usize,
        pub height: usize,
        pub pixels: Vec<u8>,
    }

    /// The strip within a window of this size: left, top, width, height.
    pub fn strip(width: usize, height: usize) -> (usize, usize, usize, usize) {
        let h = height as f64;
        let half = (HALF_WIDTH * h).min(width as f64 / 2.0);
        let left = (width as f64 / 2.0 - half).round() as usize;
        let top = (TOP * h).round() as usize;
        let w = ((2.0 * half).round() as usize).min(width - left);
        (left, top, w, (BOTTOM * h).round() as usize - top)
    }

    pub fn capture(x: i32, y: i32, width: usize, height: usize) -> Result<Image, String> {
        let mut pixels = vec![0u8; width * height * 4];
        let (w, h) = (width as i32, height as i32);
        // SAFETY: every handle is released below, and the buffer has room for
        // `height` rows of `width` 32-bit pixels, as the header states.
        let ok = unsafe {
            let screen = GetDC(std::ptr::null_mut());
            let memory = CreateCompatibleDC(screen);
            let bitmap = CreateCompatibleBitmap(screen, w, h);
            let previous = SelectObject(memory, bitmap);
            let copied = BitBlt(memory, 0, 0, w, h, screen, x, y, SRCCOPY) != 0;
            SelectObject(memory, previous);
            let mut info: BITMAPINFO = std::mem::zeroed();
            info.bmiHeader = BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h, // top row first
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                ..info.bmiHeader
            };
            let rows = GetDIBits(
                memory,
                bitmap,
                0,
                h as u32,
                pixels.as_mut_ptr().cast(),
                &mut info,
                DIB_RGB_COLORS,
            );
            DeleteObject(bitmap);
            DeleteDC(memory);
            ReleaseDC(std::ptr::null_mut(), screen);
            copied && rows == h
        };
        if ok {
            Ok(Image { width, height, pixels })
        } else {
            Err("Could not capture the card titles".to_owned())
        }
    }

    /// Enlarges by a whole factor with bilinear interpolation, in grey.
    pub fn enlarge(image: &Image) -> Image {
        let factor = MIN_HEIGHT.div_ceil(image.height).max(1);
        let (width, height) = (image.width * factor, image.height * factor);
        let grey: Vec<f32> = image
            .pixels
            .chunks_exact(4)
            .map(|p| 0.114 * p[0] as f32 + 0.587 * p[1] as f32 + 0.299 * p[2] as f32)
            .collect();
        // The two source pixels around a target pixel, and the second's share.
        let around = |target: usize, size: usize| {
            let at = ((target as f32 + 0.5) / factor as f32 - 0.5).clamp(0.0, (size - 1) as f32);
            let low = at as usize;
            (low, (low + 1).min(size - 1), at - low as f32)
        };
        let columns: Vec<_> = (0..width).map(|x| around(x, image.width)).collect();
        let mut pixels = Vec::with_capacity(width * height * 4);
        for y in 0..height {
            let (y0, y1, fy) = around(y, image.height);
            let (upper, lower) = (&grey[y0 * image.width..], &grey[y1 * image.width..]);
            for &(x0, x1, fx) in &columns {
                let a = upper[x0] + (upper[x1] - upper[x0]) * fx;
                let b = lower[x0] + (lower[x1] - lower[x0]) * fx;
                let v = (a + (b - a) * fy).round() as u8;
                pixels.extend_from_slice(&[v, v, v, 255]);
            }
        }
        Image { width, height, pixels }
    }

    /// Recognizes a strip cut from a window of this size.
    pub fn recognize(strip_image: &Image, window: (usize, usize)) -> Result<Vec<ScreenWord>, String> {
        let (left, top, ..) = strip(window.0, window.1);
        let large = enlarge(strip_image);
        let factor = large.width as f64 / strip_image.width as f64;
        let run = || -> windows::core::Result<Vec<ScreenWord>> {
            let writer = DataWriter::new()?;
            writer.WriteBytes(&large.pixels)?;
            let bitmap = SoftwareBitmap::CreateCopyFromBuffer(
                &writer.DetachBuffer()?,
                BitmapPixelFormat::Bgra8,
                large.width as i32,
                large.height as i32,
            )?;
            let engine = OcrEngine::TryCreateFromUserProfileLanguages()?;
            let mut words = Vec::new();
            for line in engine.RecognizeAsync(&bitmap)?.get()?.Lines()? {
                for word in line.Words()? {
                    let r = word.BoundingRect()?;
                    let x = left as f64 + (r.X + r.Width / 2.0) as f64 / factor;
                    let y = top as f64 + (r.Y + r.Height / 2.0) as f64 / factor;
                    words.push(ScreenWord {
                        text: word.Text()?.to_string(),
                        x: (x - window.0 as f64 / 2.0) / window.1 as f64,
                        y: y / window.1 as f64,
                    });
                }
            }
            Ok(words)
        };
        run().map_err(|e| format!("Windows could not read the card titles: {e}"))
    }

    pub fn read_titles() -> Result<Option<Vec<ScreenWord>>, String> {
        let Some((x, y, width, height)) = focused_game_area() else {
            return Ok(None);
        };
        let window = (width as usize, height as usize);
        let (left, top, w, h) = strip(window.0, window.1);
        if w == 0 || h == 0 {
            return Ok(None);
        }
        let image = capture(x + left as i32, y + top as i32, w, h)?;
        recognize(&image, window).map(Some)
    }
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::win::{capture, enlarge, recognize, strip, Image};
    use windows::core::HSTRING;
    use windows::Graphics::Imaging::{
        BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat, BitmapTransform, ColorManagementMode,
        ExifOrientationMode,
    };
    use windows::Storage::{FileAccessMode, StorageFile};

    #[test]
    fn strip_is_centred_and_inside_the_window() {
        assert_eq!(strip(1920, 1080), (258, 370, 1404, 91));
        // Narrower than four cards: the whole width.
        let (left, _, width, _) = strip(1024, 1024);
        assert_eq!((left, width), (0, 1024));
    }

    #[test]
    fn enlarges_small_strips_only() {
        let image = |height| Image { width: 2, height, pixels: vec![200; 2 * height * 4] };
        let small = enlarge(&image(70));
        assert_eq!((small.width, small.height), (6, 210));
        assert_eq!(small.pixels[..4], [200, 200, 200, 255]);
        assert_eq!(enlarge(&image(200)).height, 200);
    }

    #[test]
    #[ignore = "needs a desktop session"]
    fn captures_the_screen() {
        let image = capture(0, 0, 400, 200).unwrap();
        assert_eq!(image.pixels.len(), 400 * 200 * 4);
        assert!(image.pixels.chunks_exact(4).any(|p| p[..3] != [0, 0, 0]));
    }

    fn load(path: &std::path::Path) -> windows::core::Result<Image> {
        let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(path))?.get()?;
        let decoder =
            BitmapDecoder::CreateAsync(&file.OpenAsync(FileAccessMode::Read)?.get()?)?.get()?;
        let data = decoder
            .GetPixelDataTransformedAsync(
                BitmapPixelFormat::Bgra8,
                BitmapAlphaMode::Ignore,
                &BitmapTransform::new()?,
                ExifOrientationMode::IgnoreExifOrientation,
                ColorManagementMode::DoNotColorManage,
            )?
            .get()?;
        Ok(Image {
            width: decoder.PixelWidth()? as usize,
            height: decoder.PixelHeight()? as usize,
            pixels: data.DetachPixelData()?.to_vec(),
        })
    }

    /// Prints the words read from full-size game screenshots, one JSON line
    /// per file:
    /// `LOCKIN_SHOTS=<dir> cargo test reads_screenshots -- --ignored --nocapture`
    #[test]
    #[ignore = "needs a folder of game screenshots"]
    fn reads_screenshots() {
        let dir = std::env::var("LOCKIN_SHOTS").expect("LOCKIN_SHOTS is not set");
        for entry in std::fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            let name = path.file_name().unwrap().to_string_lossy().into_owned();
            let full = match load(&path) {
                Ok(full) => full,
                Err(e) => {
                    println!("SKIP {name}: {e}");
                    continue;
                }
            };
            let (left, top, width, height) = strip(full.width, full.height);
            let pixels = (top..top + height)
                .flat_map(|y| {
                    let start = (y * full.width + left) * 4;
                    full.pixels[start..start + width * 4].iter().copied()
                })
                .collect();
            let started = std::time::Instant::now();
            let words =
                recognize(&Image { width, height, pixels }, (full.width, full.height)).unwrap();
            let ms = started.elapsed().as_millis();
            println!("SHOT {}", serde_json::json!({ "file": name, "ms": ms, "words": words }));
        }
    }
}
