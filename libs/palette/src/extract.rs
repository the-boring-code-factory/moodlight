use std::io::{BufRead, Seek};
use std::path::Path;
use std::sync::{Condvar, Mutex, OnceLock};

use image::imageops::FilterType;
use image::GenericImageView;

use crate::generator::{generator, Style};
use crate::oklab::{self, Oklab};
use crate::{Error, Result};

/// A colour, as everything outside this crate wants it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rgb {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

/// How wide the image is scaled to before anything is counted.
///
/// A palette does not improve past this — the extra pixels are the same
/// colours again — and decoding a 4K wallpaper into ten thousand samples costs
/// nothing after it, while the cut over a million costs seconds.
const SAMPLE_WIDTH: u32 = 96;

/// How wide the thumbnail sent to the interface is.
const THUMB_WIDTH: u32 = 192;

/// Below this, a box holds one colour as far as an eye is concerned.
///
/// In OKLab, where 1.0 is the whole range of lightness — so this is well under
/// a step anyone could see, and comfortably above the noise a resize leaves.
const FLAT: f32 = 0.01;

/// The widest and tallest image this crate agrees to decode.
///
/// A PNG header is 33 bytes and can claim 4 billion pixels a side: the decoder
/// would believe it and allocate. 16384 is twice an 8K screen in each
/// direction, so no wallpaper anyone shows comes near it.
pub(crate) const MAX_SIDE: u32 = 16_384;

/// The most a single decode may allocate. `image`'s own default, said here so
/// it does not move under us: an 8K RGBA picture is 130 MB, a quarter of it.
pub(crate) const MAX_ALLOC: u64 = 512 * 1024 * 1024;

/// Never more than this many decodes at once, whatever the machine.
///
/// A folder of wallpapers opened at once asks for every thumbnail together,
/// and each decode holds a whole picture in memory. The CPU count is the
/// natural bound for the work; this caps the memory on a machine with many
/// cores — eight 8K pictures are already a gigabyte.
const MAX_CONCURRENT_DECODES: usize = 4;

/// The limits every decode runs under.
fn limits() -> image::Limits {
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(MAX_ALLOC);
    limits
}

/// Decode an image from any reader, under [`limits`].
///
/// The format is sniffed from the bytes, so a picture with the wrong
/// extension still opens.
pub(crate) fn decode<R: BufRead + Seek>(
    reader: image::ImageReader<R>,
) -> image::ImageResult<image::DynamicImage> {
    let mut reader = reader.with_guessed_format()?;
    reader.limits(limits());
    reader.decode()
}

/// A counting semaphore over decodes, from `std` alone.
///
/// Not tokio's: decoding is blocking work and runs on whatever thread the
/// caller is on — a `spawn_blocking` thread in the application, the main
/// thread in an example. A blocking wait is what those threads can do.
struct Gate {
    busy: Mutex<usize>,
    freed: Condvar,
    limit: usize,
}

/// Held for as long as a decode and what is made from it are in memory.
struct Permit(&'static Gate);

impl Gate {
    fn enter(&'static self) -> Permit {
        let mut busy = self
            .busy
            .lock()
            .unwrap_or_else(|poison| poison.into_inner());
        while *busy >= self.limit {
            busy = self
                .freed
                .wait(busy)
                .unwrap_or_else(|poison| poison.into_inner());
        }
        *busy += 1;
        Permit(self)
    }
}

impl Drop for Permit {
    fn drop(&mut self) {
        let mut busy = self
            .0
            .busy
            .lock()
            .unwrap_or_else(|poison| poison.into_inner());
        *busy -= 1;
        self.0.freed.notify_one();
    }
}

fn gate() -> &'static Gate {
    static GATE: OnceLock<Gate> = OnceLock::new();
    GATE.get_or_init(|| Gate {
        busy: Mutex::new(0),
        freed: Condvar::new(),
        limit: std::thread::available_parallelism()
            .map_or(1, |cores| cores.get())
            .clamp(1, MAX_CONCURRENT_DECODES),
    })
}

/// Open and decode a file under the limits, and keep a decode permit for as
/// long as the caller works on the result.
fn open(path: &Path) -> Result<(image::DynamicImage, Permit)> {
    let unreadable = |detail: String| Error::Unreadable {
        path: path.display().to_string(),
        detail,
    };

    let permit = gate().enter();
    let reader = image::ImageReader::open(path).map_err(|error| unreadable(error.to_string()))?;
    let image = decode(reader).map_err(|error| unreadable(error.to_string()))?;
    Ok((image, permit))
}

/// The colours in an image, faithfully — see [`Style::Faithful`].
pub fn extract(path: &Path, count: usize) -> Result<Vec<Rgb>> {
    extract_with(path, count, Style::Faithful)
}

/// The colours in an image, as the given style picks them.
pub fn extract_with(path: &Path, count: usize, style: Style) -> Result<Vec<Rgb>> {
    let (image, _permit) = open(path)?;

    extract_from_with(&image, count, style)
}

/// The same, on an image already in hand. Exported so a test can build one
/// rather than carry a fixture file.
pub fn extract_from(image: &image::DynamicImage, count: usize) -> Result<Vec<Rgb>> {
    extract_from_with(image, count, Style::Faithful)
}

/// An image already in hand, in the given style.
pub fn extract_from_with(
    image: &image::DynamicImage,
    count: usize,
    style: Style,
) -> Result<Vec<Rgb>> {
    if count == 0 || count > 16 {
        return Err(Error::Count(count));
    }

    let small = image.resize(SAMPLE_WIDTH, SAMPLE_WIDTH, FilterType::Triangle);
    let samples: Vec<Oklab> = small
        .pixels()
        .map(|(_, _, pixel)| oklab::from_srgb(pixel.0[0], pixel.0[1], pixel.0[2]))
        .collect();

    if samples.is_empty() {
        return Ok(Vec::new());
    }

    let mut colours = generator(style).generate(&samples, count);

    // Ordered by hue, because these are laid *along* a device: adjacent entries
    // are adjacent on the strip, and sorting by how common they are would put
    // unrelated hues next to each other and blend through whatever lies
    // between. By population would be the faithful order for a swatch list;
    // this is not one.
    colours.sort_by(|a, b| {
        oklab::hue(*a)
            .partial_cmp(&oklab::hue(*b))
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    Ok(colours
        .into_iter()
        .map(|colour| {
            let (r, g, b) = oklab::to_srgb(colour);
            Rgb { r, g, b }
        })
        .collect())
}

/// Which dimensions of OKLab a cut may split along.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Axes {
    /// Lightness and both opponent axes — two shades of one hue are two
    /// colours.
    All,
    /// The opponent axes only. For a style that sets lightness itself
    /// afterwards: a box split off by lightness alone would come back as a
    /// copy of its neighbour, and the palette as five reds.
    Hue,
}

/// Split the samples into at most `count` boxes of similar colours.
///
/// Median cut: split the widest box along its widest axis, over and over.
/// Deterministic all the way down, which is what lets a test pin the answer.
pub(crate) fn median_cut(samples: Vec<Oklab>, count: usize, axes: Axes) -> Vec<Vec<Oklab>> {
    if samples.is_empty() {
        return Vec::new();
    }
    let mut boxes = vec![samples];
    while boxes.len() < count {
        let widest = boxes
            .iter()
            .enumerate()
            .filter(|(_, box_)| box_.len() > 1 && spread(box_, axes) > FLAT)
            .max_by(|(_, a), (_, b)| {
                spread(a, axes)
                    .partial_cmp(&spread(b, axes))
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|(index, _)| index);

        // ⚠️ Nothing left with any variation in it. A flat image has one
        // colour, and splitting it further returns the same colour several
        // times — which is what happened while the only stopping condition was
        // a box of one sample: thousands of identical pixels are not one
        // sample, so the cut went on halving them into identical pairs.
        let Some(widest) = widest else { break };

        let split = cut(boxes.swap_remove(widest), axes);
        boxes.push(split.0);
        boxes.push(split.1);
    }
    boxes
}

/// How far apart the extremes of a box are, on its widest axis.
fn spread(box_: &[Oklab], axes: Axes) -> f32 {
    widths(box_, axes).into_iter().fold(0.0, f32::max)
}

/// The width of a box on each axis; an axis the cut may not use counts as flat.
fn widths(box_: &[Oklab], axes: Axes) -> [f32; 3] {
    let (l, a, b) = extents(box_);
    let lightness = match axes {
        Axes::All => l.1 - l.0,
        Axes::Hue => 0.0,
    };
    [lightness, a.1 - a.0, b.1 - b.0]
}

fn extents(box_: &[Oklab]) -> ((f32, f32), (f32, f32), (f32, f32)) {
    let mut l = (f32::MAX, f32::MIN);
    let mut a = (f32::MAX, f32::MIN);
    let mut b = (f32::MAX, f32::MIN);

    for colour in box_ {
        l = (l.0.min(colour.l), l.1.max(colour.l));
        a = (a.0.min(colour.a), a.1.max(colour.a));
        b = (b.0.min(colour.b), b.1.max(colour.b));
    }
    (l, a, b)
}

/// Split a box in two, at the widest gap along its widest axis.
///
/// ⚠️ At the **gap**, not at the median, and the difference is the whole
/// result. Textbook median cut halves by population, which with three colours
/// in the picture and three asked for tears one cluster down the middle and
/// averages each half with its neighbour: red, blue and yellow came back as
/// blue, orange and a muddy pink. Later cuts normally repair that, and there
/// are no later cuts when the count is already reached.
///
/// Splitting where the samples are furthest apart respects the clusters that
/// are actually there, and is just as deterministic.
fn cut(mut box_: Vec<Oklab>, axes: Axes) -> (Vec<Oklab>, Vec<Oklab>) {
    let widths = widths(&box_, axes);

    let axis = widths
        .iter()
        .enumerate()
        .max_by(|(_, x), (_, y)| x.partial_cmp(y).unwrap_or(std::cmp::Ordering::Equal))
        .map(|(index, _)| index)
        .unwrap_or(0);

    let key = |colour: &Oklab| match axis {
        0 => colour.l,
        1 => colour.a,
        _ => colour.b,
    };
    box_.sort_by(|x, y| {
        key(x)
            .partial_cmp(&key(y))
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    // The largest step between neighbours, which is where one cluster ends and
    // the next begins. Never at 0, so both sides keep at least one sample.
    let at = (1..box_.len())
        .max_by(|x, y| {
            let gap = |index: usize| key(&box_[index]) - key(&box_[index - 1]);
            gap(*x)
                .partial_cmp(&gap(*y))
                .unwrap_or(std::cmp::Ordering::Equal)
        })
        .unwrap_or(box_.len() / 2)
        .max(1);

    let tail = box_.split_off(at);
    (box_, tail)
}

/// Just the thumbnail's bytes, decoded from a path.
/// A small PNG of the image, as bytes.
///
/// ⚠️ **Bytes, not a `data:` URI.** Base64 costs a third more on the wire and a
/// third more on disk, and a cache has no reason to pay it twice. Whoever puts
/// it in front of a webview encodes it there, once.
pub fn thumbnail_bytes(path: &Path) -> Result<Vec<u8>> {
    let (image, _permit) = open(path)?;

    let small = image.resize(THUMB_WIDTH, THUMB_WIDTH, FilterType::Triangle);
    let mut bytes = std::io::Cursor::new(Vec::new());
    small
        .write_to(&mut bytes, image::ImageFormat::Png)
        .map_err(|error| Error::Unreadable {
            path: path.display().to_string(),
            detail: error.to_string(),
        })?;
    Ok(bytes.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The CRC-32 a PNG chunk carries, so a forged header is otherwise valid
    /// and the decoder refuses it for its size rather than for its checksum.
    fn crc32(bytes: &[u8]) -> u32 {
        let mut crc = 0xffff_ffffu32;
        for byte in bytes {
            crc ^= u32::from(*byte);
            for _ in 0..8 {
                crc = if crc & 1 == 1 {
                    (crc >> 1) ^ 0xedb8_8320
                } else {
                    crc >> 1
                };
            }
        }
        !crc
    }

    /// A PNG that is nothing but a header claiming `width` × `height`.
    fn png_header(width: u32, height: u32) -> Vec<u8> {
        let mut ihdr = b"IHDR".to_vec();
        ihdr.extend_from_slice(&width.to_be_bytes());
        ihdr.extend_from_slice(&height.to_be_bytes());
        // 8-bit RGBA, default compression, filter and interlacing.
        ihdr.extend_from_slice(&[8, 6, 0, 0, 0]);

        let mut png = b"\x89PNG\r\n\x1a\n".to_vec();
        png.extend_from_slice(&13u32.to_be_bytes());
        png.extend_from_slice(&ihdr);
        png.extend_from_slice(&crc32(&ihdr).to_be_bytes());
        png
    }

    fn decode_bytes(bytes: Vec<u8>) -> image::ImageResult<image::DynamicImage> {
        decode(image::ImageReader::new(std::io::Cursor::new(bytes)))
    }

    #[test]
    fn the_checksum_is_the_one_png_uses() {
        // The IEEE polynomial's check value.
        assert_eq!(crc32(b"123456789"), 0xcbf4_3926);
    }

    #[test]
    fn a_header_claiming_a_huge_image_is_refused_before_decoding() {
        let error = decode_bytes(png_header(100_000, 100_000)).unwrap_err();
        assert!(
            matches!(error, image::ImageError::Limits(_)),
            "refused for the wrong reason: {error}"
        );
    }

    #[test]
    fn one_side_past_the_limit_is_enough() {
        let error = decode_bytes(png_header(MAX_SIDE + 1, 1)).unwrap_err();
        assert!(matches!(error, image::ImageError::Limits(_)), "{error}");
    }

    #[test]
    fn an_ordinary_image_still_decodes() {
        let mut bytes = std::io::Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(4, 3)
            .write_to(&mut bytes, image::ImageFormat::Png)
            .unwrap();

        let image = decode_bytes(bytes.into_inner()).unwrap();
        assert_eq!((image.width(), image.height()), (4, 3));
    }

    #[test]
    fn the_gate_never_lets_more_than_its_limit_through() {
        use std::sync::atomic::{AtomicUsize, Ordering};

        static GATE: OnceLock<Gate> = OnceLock::new();
        let gate = GATE.get_or_init(|| Gate {
            busy: Mutex::new(0),
            freed: Condvar::new(),
            limit: 2,
        });
        static INSIDE: AtomicUsize = AtomicUsize::new(0);
        static MOST: AtomicUsize = AtomicUsize::new(0);

        let threads: Vec<_> = (0..8)
            .map(|_| {
                std::thread::spawn(move || {
                    let _permit = gate.enter();
                    let now = INSIDE.fetch_add(1, Ordering::SeqCst) + 1;
                    MOST.fetch_max(now, Ordering::SeqCst);
                    std::thread::sleep(std::time::Duration::from_millis(10));
                    INSIDE.fetch_sub(1, Ordering::SeqCst);
                })
            })
            .collect();
        for thread in threads {
            thread.join().unwrap();
        }

        assert_eq!(MOST.load(Ordering::SeqCst), 2);
    }
}
