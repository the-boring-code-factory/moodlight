import type { Mock } from './mock';

/**
 * A folder of wallpapers, in the browser.
 *
 * There is no filesystem here and no native picker, so the folder is invented
 * and the images with it. What matters is that the *shape* is the one the
 * backend sends: a thumbnail as a PNG `data:` URI and a palette of `#rrggbb`
 * ordered by hue.
 *
 * ⚠️ The thumbnails are generated **from the palettes**, not the other way
 * round — the real extractor reads a photograph and this cannot. That makes
 * them honest about what they are: a picture of the colours, not a picture the
 * colours came from. A page built against them looks right and proves nothing
 * about the cut, which `libs/palette` tests on its own.
 */

/** Where the browser pretends the images are. */
const FOLDER = '/home/you/Pictures/Wallpapers';

type Sample = { name: string; palette: string[] };

const SAMPLES: Sample[] = [
	{
		name: 'Harbour at dusk',
		palette: ['#1b3a5c', '#3d6b8e', '#c86a3d', '#f2c14e', '#8a4b2a'],
	},
	{
		name: 'Pine slope',
		palette: ['#16351f', '#2f5d3a', '#7a9b5c', '#c9d6a3', '#4a3b28'],
	},
	{
		name: 'Salt flat',
		palette: ['#2a2f45', '#6b7594', '#b9bed0', '#e8e4d9', '#d7a86e'],
	},
	{
		name: 'Neon alley',
		palette: ['#12111c', '#4b1f5e', '#a02b7a', '#e0457b', '#f5a25d'],
	},
];

/**
 * A gradient of the palette, as a base64 PNG `data:` URI.
 *
 * ⚠️ **A PNG, because that is all the backend sends** and all the store takes
 * (`ThumbnailUri`): an SVG here would be refused, and the browser path would
 * show no thumbnails at all. One row of pixels is enough — the `<img>` scales
 * it, and smoothing between the pixels is the gradient.
 */
function thumbnail(palette: string[]): string {
	return `data:image/png;base64,${base64(png(gradient(palette, 64)))}`;
}

/** `width` pixels from the first colour to the last, as RGB triples. */
function gradient(palette: string[], width: number): number[] {
	const rgb = palette.map((hex) =>
		[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)),
	);
	const pixels: number[] = [];
	for (let x = 0; x < width; x++) {
		const along = (x / Math.max(1, width - 1)) * Math.max(0, rgb.length - 1);
		const from = rgb[Math.floor(along)] ?? [0, 0, 0];
		const to = rgb[Math.ceil(along)] ?? from;
		const t = along - Math.floor(along);
		for (let channel = 0; channel < 3; channel++) {
			pixels.push(
				Math.round(from[channel] + (to[channel] - from[channel]) * t),
			);
		}
	}
	return pixels;
}

/**
 * A one-row, 8-bit RGB PNG, uncompressed — a "stored" deflate block needs no
 * compressor, and the row is a couple of hundred bytes.
 */
function png(rgb: number[]): Uint8Array {
	const width = rgb.length / 3;
	const row = [0, ...rgb]; // filter type 0, then the pixels
	const header = [...u32(width), ...u32(1), 8, 2, 0, 0, 0];
	const stored = [
		0x78,
		0x01, // zlib, no compression
		0x01, // the final block, stored
		row.length & 0xff,
		row.length >> 8,
		~row.length & 0xff,
		(~row.length >> 8) & 0xff,
		...row,
		...u32(adler32(row)),
	];
	return new Uint8Array([
		0x89,
		0x50,
		0x4e,
		0x47,
		0x0d,
		0x0a,
		0x1a,
		0x0a,
		...chunk('IHDR', header),
		...chunk('IDAT', stored),
		...chunk('IEND', []),
	]);
}

function chunk(type: string, data: number[]): number[] {
	const typed = [...type].map((c) => c.charCodeAt(0));
	return [
		...u32(data.length),
		...typed,
		...data,
		...u32(crc32([...typed, ...data])),
	];
}

function u32(value: number): number[] {
	return [
		value >>> 24,
		(value >>> 16) & 0xff,
		(value >>> 8) & 0xff,
		value & 0xff,
	];
}

function crc32(bytes: number[]): number {
	let crc = 0xffffffff;
	for (const byte of bytes) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit++) {
			crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: number[]): number {
	let a = 1;
	let b = 0;
	for (const byte of bytes) {
		a = (a + byte) % 65521;
		b = (b + a) % 65521;
	}
	return ((b << 16) | a) >>> 0;
}

function base64(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes));
}

/** The path the bank would report for a sample. */
const pathOf = (name: string) =>
	`${FOLDER}/${name.toLowerCase().replaceAll(' ', '-')}.jpg`;

export function mockWallpapers(
	setters: { name: string; program: string }[] = [
		{ name: 'swww', program: 'swww' },
	],
): Pick<
	Mock,
	| 'choose_wallpaper_folder'
	| 'wallpaper_bank'
	| 'wallpaper_thumbnail'
	| 'wallpaper_palette'
	| 'wallpaper_cache'
	| 'clear_wallpaper_cache'
	| 'wallpaper_fits'
	| 'wallpaper_setters'
	| 'set_wallpaper'
> {
	return {
		// The found ones first, then a few known and absent — the shape the
		// backend answers, so the choice in the settings has both to show.
		wallpaper_setters: () => [
			...setters.map((setter) => ({ ...setter, found: true })),
			...[
				{ name: 'GNOME', program: 'gsettings' },
				{ name: 'sway', program: 'swaymsg' },
				{ name: 'feh', program: 'feh' },
			]
				.filter((known) => !setters.some((s) => s.name === known.name))
				.map((known) => ({ ...known, found: false })),
		],

		set_wallpaper: () => {
			// ⚠️ Nothing is set: there is no desktop here. It answers the way the
			// backend would so the interface can be built against the shape,
			// and refuses the way the backend would when nothing is available —
			// which is the branch worth being able to see.
			const first = setters[0];
			if (!first) throw new Error('no wallpaper setter found');
			return first.name;
		},

		choose_wallpaper_folder: () => FOLDER,

		// ⚠️ Names only, like the backend. Listing used to carry a thumbnail and
		// a palette per picture; the grid now asks per tile, and a mock that
		// answered the old shape would let the page be built against something
		// the real backend stopped sending.
		wallpaper_bank: ({ folders }) =>
			// Answers for the invented folder and nothing else, so a page that
			// asks about somewhere it was never given gets an empty answer
			// rather than the same four pictures.
			folders.includes(FOLDER)
				? SAMPLES.map((sample) => ({
						path: pathOf(sample.name),
						name: sample.name,
					}))
				: [],

		wallpaper_thumbnail: ({ path }) => {
			const sample = SAMPLES.find((entry) => pathOf(entry.name) === path);
			if (!sample) throw new Error(`no such image: ${path}`);
			return thumbnail(sample.palette);
		},

		wallpaper_palette: ({ path }) => {
			const sample = SAMPLES.find((entry) => pathOf(entry.name) === path);
			if (!sample) throw new Error(`no such image: ${path}`);
			return sample.palette;
		},

		// A cache with nothing in it: there is no disk here, and pretending to
		// a size would put a number on the page that means nothing.
		wallpaper_cache: () => ({ bytes: 0, files: 0 }),
		clear_wallpaper_cache: () => null,

		// What swww can honour. Reported rather than assumed, the same way the
		// backend does — the browser path has to show the same absences.
		wallpaper_fits: () => (setters.length ? ['fill', 'contain', 'centre'] : []),
	};
}
