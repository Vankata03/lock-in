//! Copies parts of the screen into memory, for the features that look at the
//! game's picture. Windows only.

use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits,
    ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
};

/// Pixels as blue, green, red, alpha.
pub struct Image {
    pub width: usize,
    pub height: usize,
    pub pixels: Vec<u8>,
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
        Ok(Image {
            width,
            height,
            pixels,
        })
    } else {
        Err("Could not capture the screen".to_owned())
    }
}

/// Loads game screenshots for the tests that need a folder of them.
#[cfg(test)]
pub mod shots {
    use super::Image;
    use windows::core::HSTRING;
    use windows::Graphics::Imaging::{
        BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat, BitmapTransform, ColorManagementMode,
        ExifOrientationMode,
    };
    use windows::Storage::{FileAccessMode, StorageFile};

    pub fn load(path: &std::path::Path) -> windows::core::Result<Image> {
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
}

#[cfg(test)]
mod tests {
    use super::capture;

    #[test]
    #[ignore = "needs a desktop session"]
    fn captures_the_screen() {
        let image = capture(0, 0, 400, 200).unwrap();
        assert_eq!(image.pixels.len(), 400 * 200 * 4);
        assert!(image.pixels.chunks_exact(4).any(|p| p[..3] != [0, 0, 0]));
    }
}
