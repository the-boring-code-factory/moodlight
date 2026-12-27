// Renders a lesson's beats into silent MP4 clips, one per step, for OBS.
//
//   node apps/academy-studio/render.mjs <lesson> <lang> [--only <beat-id>] [--hold <seconds>] [--guides]
//
// A beat is a <section class="beat"> in studio/<lesson>/<lang>/beats.html, in
// the academy's content: the private repository when it is cloned, the demo
// otherwise (see apps/academy/content.mjs). `demo` is the demo's lesson.
// With data-steps="n" it becomes n clips: step k shows every element whose
// data-step is <= k and animates the ones equal to k, so clip k+1 starts on
// the exact frame clip k ended on. Each clip then holds its last frame for
// --hold seconds: the narrator talks over the still and presses "next" in OBS.
//
// Time is not real: every animation is paused and seeked frame by frame, so a
// render is identical on any machine, however slow.

import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { codeToHtml, codeToTokens } from 'shiki';
import { contentRoot } from '../academy/content.mjs';

const FPS = 30;
const WIDTH = 1920;
const HEIGHT = 1080;

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

// Positional or named: Nx forwards `--lesson=primitives --lang=fr`.
const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		lesson: { type: 'string' },
		lang: { type: 'string' },
		only: { type: 'string' },
		hold: { type: 'string', default: '600' },
		guides: { type: 'boolean', default: false },
	},
});
const lesson = values.lesson ?? positionals[0];
const lang = values.lang ?? positionals[1];
const { only, guides } = values;
const hold = Number(values.hold);

if (!lesson || !lang || !(hold > 0)) {
	console.error(
		'usage: render.mjs <lesson> <lang> [--only <beat-id>] [--hold <seconds>] [--guides]',
	);
	process.exit(1);
}

const source = (
	await readFile(
		join(contentRoot(), 'studio', lesson, lang, 'beats.html'),
		'utf8',
	)
).replace(/<!--[\s\S]*?-->/g, '');
const out = join(root, 'dist/academy-studio', lesson, lang);

/** `<meta name="title" content="Les primitifs">` at the top of beats.html. */
const title = source.match(/<meta name="title" content="([^"]*)"/)?.[1] ?? '';

// ---------------------------------------------------------------- beats

/** `name="value"` pairs of a start tag, in order. */
function attributes(text) {
	return Object.fromEntries(
		[...text.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
	);
}

const beats = [
	...source.matchAll(/<section class="beat"([^>]*)>([\s\S]*?)<\/section>/g),
].map((m) => {
	const attrs = attributes(m[1]);
	if (!attrs.id) throw new Error(`a beat has no id: ${m[0].slice(0, 80)}`);
	return {
		id: attrs.id,
		steps: Number(attrs['data-steps'] ?? '1'),
		// Title and outro cards go without the progress label.
		bare: /\bdata-bare\b/.test(m[1]),
		body: m[2],
	};
});

// ---------------------------------------------------------------- code

const decode = (text) =>
	text
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&amp;', '&');

/** "2:3, 4-5:2" → Map { 2 → 3, 4 → 2, 5 → 2 } (line → step). */
function lineSteps(spec) {
	const map = new Map();
	for (const part of (spec ?? '').split(',').filter((p) => p.trim())) {
		const [lines, step] = part.trim().split(':');
		const [from, to = from] = lines.split('-').map(Number);
		for (let line = from; line <= to; line++) map.set(line, step);
	}
	return map;
}

const escape = (text) =>
	text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** A version of the code as words at fixed (line, column) cells: it is monospace. */
async function words(code, lang) {
	const { tokens } = await codeToTokens(code, { lang, theme: 'vitesse-dark' });
	const result = [];
	tokens.forEach((line, row) => {
		let col = 0;
		for (const token of line) {
			for (const piece of token.content.split(/(\s+)/)) {
				if (piece && !/^\s+$/.test(piece))
					result.push({
						text: piece,
						row,
						col,
						color: token.color,
						italic: Boolean((token.fontStyle ?? 0) & 1),
					});
				col += piece.length;
			}
		}
	});
	return {
		words: result,
		lines: tokens.length,
		cols: Math.max(...code.split('\n').map((l) => l.length)),
	};
}

/** Pairs (i, j) of a longest common subsequence of a and b, by text. */
function common(a, b) {
	const n = a.length;
	const m = b.length;
	const len = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i--)
		for (let j = m - 1; j >= 0; j--)
			len[i][j] =
				a[i].text === b[j].text
					? len[i + 1][j + 1] + 1
					: Math.max(len[i + 1][j], len[i][j + 1]);
	const pairs = [];
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		if (a[i].text === b[j].text) pairs.push([i++, j++]);
		else if (len[i + 1][j] >= len[i][j + 1]) i++;
		else j++;
	}
	return pairs;
}

/**
 * <div class="morph" data-lang [data-file] [data-class]> holding <pre data-version="k"> blocks: code
 * that changes in place. At step k the words both versions share slide to
 * their new place, the others fade out or in. Word positions are computed
 * here; the page only animates them (see `morph` in the page script).
 */
async function morph(body) {
	for (const [whole, rawAttrs, inner] of [
		...body.matchAll(/<div\s+class="morph"([^>]*)>([\s\S]*?)<\/div>/g),
	]) {
		const attrs = attributes(rawAttrs);
		const lang = attrs['data-lang'];
		const versions = [];
		for (const [, vAttrs, rawCode] of inner.matchAll(
			/<pre\b([^>]*)>([\s\S]*?)<\/pre\s*>/g,
		)) {
			const va = attributes(vAttrs);
			const code = decode(rawCode.replace(/^\n/, '').replace(/\n\s*$/, ''));
			versions.push({
				step: Number(va['data-version']),
				marks: [...lineSteps(va['data-mark']).keys()],
				...(await words(code, lang)),
			});
		}
		// A track is one word followed across versions.
		const tracks = [];
		let previous = [];
		versions.forEach((version, v) => {
			const owner = new Array(version.words.length);
			if (v > 0)
				for (const [i, j] of common(versions[v - 1].words, version.words))
					owner[j] = previous[i];
			version.words.forEach((word, j) => {
				if (owner[j] === undefined) {
					owner[j] = tracks.length;
					tracks.push({ text: word.text, at: {} });
				}
				tracks[owner[j]].at[version.step] = [
					word.row,
					word.col,
					word.color,
					word.italic ? 1 : 0,
				];
			});
			previous = owner;
		});
		const spans = tracks
			.map(
				(t) =>
					`<span class="word" data-at='${JSON.stringify(t.at)}'>${escape(t.text)}</span>`,
			)
			.join('');
		const rows = versions
			.flatMap((v) =>
				v.marks.map(
					(line) =>
						`<i class="row" data-version="${v.step}" style="top: calc(${line - 1} * 1.5em)"></i>`,
				),
			)
			.join('');
		const lines = Object.fromEntries(versions.map((v) => [v.step, v.lines]));
		const cols = Math.max(...versions.map((v) => v.cols));
		const label =
			{
				ts: 'TypeScript',
				typescript: 'TypeScript',
				js: 'JavaScript',
				rust: 'Rust',
			}[lang] ?? '';
		const file = attrs['data-file']
			? `<span class="file">${attrs['data-file']}</span>`
			: '';
		const kept = Object.entries(attrs)
			.filter(
				([name]) => !['data-lang', 'data-file', 'data-class'].includes(name),
			)
			.map(([name, value]) => ` ${name}="${value}"`)
			.join('');
		body = body.replace(
			whole,
			`<figure class="code morphing ${lang} ${attrs['data-class'] ?? ''}"${kept}><figcaption><span class="tag">${label}</span>${file}</figcaption><pre class="shiki morph-box" style="width: ${cols}ch" data-lines='${JSON.stringify(lines)}'>${rows}${spans}</pre></figure>`,
		);
	}
	return body;
}

/** Replaces each <pre data-lang> with shiki's highlighting, line attributes kept. */
async function highlight(body) {
	const blocks = [...body.matchAll(/<pre\b([^>]*)>([\s\S]*?)<\/pre\s*>/g)];
	let result = body;
	for (const [whole, rawAttrs, rawCode] of blocks) {
		const attrs = attributes(rawAttrs);
		if (!attrs['data-lang']) continue;
		const code = decode(rawCode.replace(/^\n/, '').replace(/\n\s*$/, ''));
		const reveal = lineSteps(attrs['data-reveal']);
		const mark = lineSteps(attrs['data-mark']);
		const error = lineSteps(attrs['data-error']);
		const html = await codeToHtml(code, {
			lang: attrs['data-lang'],
			theme: 'vitesse-dark',
			transformers: [
				{
					line(node, line) {
						// Lines of an entering block arrive one after the other.
						node.properties.style = `--i: ${line - 1}`;
						if (reveal.has(line))
							node.properties['data-step'] = reveal.get(line);
						if (mark.has(line)) node.properties['data-mark'] = mark.get(line);
						if (error.has(line))
							node.properties['data-error'] = error.get(line);
					},
				},
			],
		});
		const kept = Object.entries(attrs)
			.filter(
				([name]) =>
					![
						'data-lang',
						'data-reveal',
						'data-mark',
						'data-error',
						'class',
					].includes(name),
			)
			.map(([name, value]) => ` ${name}="${value}"`)
			.join('');
		const label =
			{
				ts: 'TypeScript',
				typescript: 'TypeScript',
				js: 'JavaScript',
				rust: 'Rust',
			}[attrs['data-lang']] ?? '';
		const file = attrs['data-file']
			? `<span class="file">${attrs['data-file']}</span>`
			: '';
		result = result.replace(
			whole,
			`<figure class="code ${attrs['data-lang']} ${attrs.class ?? ''}"${kept}><figcaption><span class="tag">${label}</span>${file}</figcaption>${html}</figure>`,
		);
	}
	return result;
}

// ---------------------------------------------------------------- page

const fonts = pathToFileURL(join(root, 'apps/academy/public/fonts')).href;
const css = pathToFileURL(join(here, 'studio.css')).href;
const assets = pathToFileURL(join(root, 'apps/academy/public')).href;
const counted = beats.filter((b) => !b.bare);

const page = (beat, body) => `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<style>
@font-face { font-family: Gabarito; src: url('${fonts}/gabarito.woff2') format('woff2'); font-weight: 400 900; }
@font-face { font-family: Figtree; src: url('${fonts}/figtree.woff2') format('woff2'); font-weight: 300 900; }
</style>
<link rel="stylesheet" href="${css}">
</head>
<body class="${guides ? 'guides' : ''}">
<main class="stage" id="${beat.id}">${body.replaceAll('%ASSETS%', assets)}</main>
${beat.bare ? '' : `<p class="progress">${title} · ${counted.indexOf(beat) + 1} / ${counted.length}</p>`}
<div class="webcam" aria-hidden="true"></div>
<script>
window.show = (k) => {
	for (const el of document.querySelectorAll('[data-step]')) {
		const step = Number(el.dataset.step);
		el.classList.toggle('later', step > k);
		el.classList.toggle('enter', step === k);
	}
	for (const [key, name] of [['mark', 'marked'], ['error', 'errored']]) {
		for (const el of document.querySelectorAll('[data-' + key + ']')) {
			const step = Number(el.dataset[key]);
			el.classList.toggle(name, step <= k);
			el.classList.toggle(name + '-now', step === k);
		}
	}
	for (const el of document.querySelectorAll('[data-at]')) el.style.setProperty('--at', el.dataset.at + 's');
	morph(k);
	void document.body.offsetWidth;
	let end = 0;
	for (const a of document.getAnimations()) {
		a.pause();
		a.currentTime = 0;
		end = Math.max(end, a.effect.getComputedTiming().endTime);
	}
	return end;
};
// Code that changes in place: see morph() in render.mjs.
let morphs = [];
function morph(k) {
	for (const a of morphs) a.cancel();
	morphs = [];
	const ease = 'cubic-bezier(0.65, 0, 0.35, 1)';
	const play = (el, frames, options) => morphs.push(el.animate(frames, { easing: ease, ...options }));
	for (const box of document.querySelectorAll('.morph-box')) {
		const lines = JSON.parse(box.dataset.lines);
		const steps = Object.keys(lines).map(Number).sort((a, b) => a - b);
		const at = (s) => steps.filter((v) => v <= s).pop() ?? steps[0];
		const now = at(k);
		const before = k > steps[0] ? at(k - 1) : now;
		const moving = now !== before;
		const height = (v) => 'calc(' + lines[v] + ' * 1.5em)';
		box.style.height = height(now);
		if (moving) play(box, [{ height: height(before) }, { height: height(now) }], { duration: 700 });
		for (const el of box.querySelectorAll('.word')) {
			const where = JSON.parse(el.dataset.at);
			const a = where[now];
			const b = moving ? where[before] : undefined;
			const place = (q) => {
				el.style.top = 'calc(' + q[0] + ' * 1.5em)';
				el.style.left = q[1] + 'ch';
				el.style.color = q[2];
				el.style.fontStyle = q[3] ? 'italic' : 'normal';
			};
			if (a) {
				place(a);
				el.style.opacity = 1;
				if (b) play(el, [
					{ translate: (b[1] - a[1]) + 'ch calc(' + (b[0] - a[0]) + ' * 1.5em)', color: b[2] },
					{ translate: '0 0', color: a[2] },
				], { duration: 700 });
				else if (moving) play(el, [{ opacity: 0, translate: '0 0.3em' }, { opacity: 1, translate: '0 0' }], { duration: 450, delay: 300, fill: 'backwards' });
			} else if (b) {
				place(b);
				el.style.opacity = 0;
				play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
			} else el.style.opacity = 0;
		}
		for (const row of box.querySelectorAll('.row')) {
			const mine = Number(row.dataset.version) === now;
			row.style.opacity = mine ? 1 : 0;
			if (mine && moving) play(row, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 900, fill: 'backwards' });
		}
	}
}
window.seek = (ms) => { for (const a of document.getAnimations()) a.currentTime = ms; };
</script>
</body>
</html>`;

// ---------------------------------------------------------------- render

/**
 * Encodes the animation's frames at FPS, followed by `still` (its last frame)
 * shown for `hold` seconds at one frame every four seconds: padding the hold at
 * FPS took two minutes per clip. No B-frames: at such a low rate, their
 * reordering delay makes VLC — and so OBS's VLC source — fail with
 * "Timestamp conversion failed".
 */
async function encode(frames, still, file) {
	const ffmpeg = spawn(
		'ffmpeg',
		[
			['-y', '-loglevel', 'error'],
			['-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'],
			[
				'-loop',
				'1',
				'-framerate',
				hold >= 20 ? '0.25' : '1',
				'-t',
				String(hold),
				'-i',
				still,
			],
			// Screenshots are sRGB: convert with the BT.709 matrix and say so, or
			// players assume 709 anyway and every colour drifts. 4:4:4 keeps
			// coloured text sharp: OBS subsamples once, when it records.
			[
				'-filter_complex',
				'[0][1]concat=n=2:v=1:a=0,scale=out_color_matrix=bt709:out_range=tv,format=yuv444p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv',
			],
			['-fps_mode', 'vfr'],
			[
				'-c:v',
				'libx264',
				'-preset',
				'slow',
				'-crf',
				'14',
				'-tune',
				'stillimage',
				'-bf',
				'0',
			],
			['-colorspace', 'bt709', '-color_primaries', 'bt709'],
			['-color_trc', 'bt709', '-color_range', 'tv'],
			['-an', '-movflags', '+faststart', file],
		].flat(),
		{ stdio: ['pipe', 'inherit', 'inherit'] },
	);
	const done = new Promise((ok, fail) =>
		ffmpeg.on('close', (code) =>
			code === 0
				? ok()
				: fail(new Error(`ffmpeg exited with ${code} on ${file}`)),
		),
	);
	for (const frame of frames) {
		if (!ffmpeg.stdin.write(frame))
			await new Promise((ok) => ffmpeg.stdin.once('drain', ok));
	}
	ffmpeg.stdin.end();
	await done;
}

if (!only) await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'clips'), { recursive: true });
await mkdir(join(out, 'stills'), { recursive: true });
await mkdir(join(out, 'pages'), { recursive: true });

const browser = await chromium.launch();
const tab = await browser.newPage({
	viewport: { width: WIDTH, height: HEIGHT },
});

for (const [index, beat] of beats.entries()) {
	if (only && beat.id !== only) continue;
	const number = String(index + 1).padStart(2, '0');
	// A file, not setContent: an about:blank page may not load file:// styles.
	const html = join(out, 'pages', `${number}-${beat.id}.html`);
	await writeFile(html, page(beat, await highlight(await morph(beat.body))));
	await tab.goto(pathToFileURL(html).href, { waitUntil: 'load' });
	await tab.evaluate(() => document.fonts.ready);

	for (let step = 1; step <= beat.steps; step++) {
		const name = `${number}-${step}-${beat.id}`;
		const end = await tab.evaluate((k) => window.show(k), step);
		const frames = Math.max(1, Math.ceil(((end + 300) / 1000) * FPS));
		const shots = [];
		for (let frame = 0; frame < frames; frame++) {
			await tab.evaluate((ms) => window.seek(ms), (frame * 1000) / FPS);
			shots.push(await tab.screenshot({ type: 'png' }));
		}
		const still = join(out, 'stills', `${name}.png`);
		await writeFile(still, shots.at(-1));
		await encode(shots, still, join(out, 'clips', `${name}.mp4`));
		console.log(`${name}  ${(frames / FPS).toFixed(1)} s`);
	}
}

await browser.close();
console.log(`→ ${join(out, 'clips')}`);
