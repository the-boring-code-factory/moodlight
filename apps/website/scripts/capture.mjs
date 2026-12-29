// Takes the website's screenshots from the real interface, on its mock
// backend: `nx run website:capture`. Run it when the interface changes.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const site = join(root, 'dist/apps/moodlight/browser');
const out = join(root, 'apps/website/public/screenshots');

const types = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
};

const server = createServer(async (request, response) => {
	const path = normalize(new URL(request.url, 'http://x').pathname);
	const file = extname(path) ? path : '/index.html';
	try {
		const body = await readFile(join(site, file));
		response.setHeader(
			'content-type',
			types[extname(file)] ?? 'application/octet-stream',
		);
		response.end(body);
	} catch {
		response.statusCode = 404;
		response.end();
	}
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1280, height: 800 },
		deviceScaleFactor: 1.5,
	});
	// A moving rainbow says more than the default fixed green.
	const rainbow = async () => {
		await page
			.getByRole('combobox', { name: 'Colour source' })
			.first()
			.selectOption({ label: 'Rainbow' });
	};
	for (const name of ['dashboard', 'studio', 'backgrounds', 'settings']) {
		await page.goto(`${base}/${name}`, { waitUntil: 'networkidle' });
		if (name === 'dashboard') {
			const summary = page.locator('group-card summary').first();
			await summary.click();
			await rainbow();
			await summary.click();
		}
		if (name === 'studio') await rainbow();
		if (name === 'backgrounds') {
			// The mock starts with an empty bank: give it its folder, then put
			// the pictures in the show, so the page shows what it is for.
			await page.getByRole('button', { name: 'Add a folder…' }).click();
			const adds = page.getByRole('button', { name: /^Add .* to the show$/ });
			await adds.first().waitFor();
			// An added picture leaves the shelf, so always take the first. The
			// button shows on hover only, hence `force`.
			while ((await adds.count()) > 0)
				await adds.first().click({ force: true });
		}
		// The effect studio is kept off the website until it is mature (#3):
		// leave its entry out of the app bar in every picture.
		await page
			.getByRole('button', { name: 'Effect studio' })
			.evaluateAll((buttons) => {
				for (const button of buttons) button.style.display = 'none';
			});
		await page.evaluate(() => scrollTo(0, 0));
		// The previews animate and the mock answers late on purpose.
		await page.waitForTimeout(1500);
		await page.screenshot({
			path: join(out, `${name}.jpg`),
			type: 'jpeg',
			quality: 86,
		});
		console.log(name);
	}
} finally {
	await browser.close();
	server.close();
}
