import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pageHTML, pagePaths, siteRoot } from "./pages.mjs";

const html = '<meta name="robots" content="noindex">';
test("local noindex and per-page canonical URLs", () => {
	assert.equal(pageHTML(html, siteRoot(), ""), html);
	const root = siteRoot("https://example.org/a$&b/");
	assert.deepEqual(pagePaths, [
		"",
		"example/",
		"studio/",
		"gallery/",
		"learn/",
		"learn/export/",
		"learn/integrations/",
	]);
	for (const path of pagePaths)
		assert.equal(
			pageHTML(html, root, path),
			`<link rel="canonical" href="https://example.org/a$&amp;b/${path}">`,
		);
});
test("invalid site addresses do not echo their input", () => {
	for (const value of [
		"https://user:marker@example.org:bad/",
		"https://marker@example.org/",
		"https://example.org/?marker",
		"http://example.org/marker/",
		"https://example.org/marker",
	]) {
		assert.throws(
			() => siteRoot(value),
			(error) =>
				error.message.startsWith("SITE_URL") &&
				!String(error).includes("marker"),
		);
	}
});

test("every page has one title and a canonical URL under the deployment path", () => {
	const titles = new Set();
	const root = siteRoot("https://example.org/my-kit/");
	for (const path of pagePaths) {
		const source = readFileSync(
			new URL(`../${path}index.html`, import.meta.url),
			"utf8",
		);
		const page = pageHTML(source, root, path);
		const headings = [...page.matchAll(/<title>(.+?)<\/title>/gi)];
		assert.equal(headings.length, 1, path);
		titles.add(headings[0][1]);
		assert.ok(
			page.includes(`<link rel="canonical" href="${root.href}${path}">`),
			path,
		);
		assert.equal(page.match(/rel="canonical"/g)?.length, 1, path);
		assert.doesNotMatch(page, /name="robots" content="noindex"/, path);
	}
	assert.equal(titles.size, pagePaths.length);
});
