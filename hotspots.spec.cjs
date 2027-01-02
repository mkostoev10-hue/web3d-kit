const { readFile } = require("node:fs/promises");
const { extname } = require("node:path");
const { test, expect } = require("@playwright/test");

// Load only the downloaded bytes under a separate origin and nested path.
async function openExport(page) {
	const pending = page.waitForEvent("download");
	await page.locator("#export").click();
	const { unzipSync } = await import("three/addons/libs/fflate.module.js");
	const download = await pending;
	const files = unzipSync(await readFile(await download.path()));
	const root = "https://test.invalid/product/";
	const types = {
		".html": "text/html; charset=utf-8",
		".mjs": "text/javascript",
		".js": "text/javascript",
		".css": "text/css",
		".json": "application/json",
		".glb": "model/gltf-binary",
		".jpg": "image/jpeg",
	};
	await page.route("**/*", (route) => {
		const url = route.request().url();
		const name = url.slice(root.length) || "index.html";
		if (!url.startsWith(root) || !Object.hasOwn(files, name))
			return route.abort();
		return route.fulfill({
			body: Buffer.from(files[name]),
			contentType: types[extname(name)],
		});
	});
	await page.goto(root);
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	return files;
}

test("edited and newly placed speaker hotspots survive export and follow the model", async ({
	page,
	isMobile,
}) => {
	test.setTimeout(90000);
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("studio/?model=speaker");
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"speaker",
		{ timeout: 15000 },
	);
	const activate = (locator) =>
		isMobile ? locator.tap() : locator.press("Enter");
	const pins = page.locator(".hotspots .hotspot");
	await expect(pins).toHaveCount(2);
	await expect(pins.first()).toBeVisible();
	await expect(pins.last()).toBeVisible();
	await expect(pins.last()).toHaveAccessibleName(/Tweeter/i);
	const card = page.locator(".hotspot-card");
	const title = page.locator("#hotspot-title");
	const text = page.locator("#hotspot-text");
	const select = page.locator("#hotspot-select");
	const edited = {
		title: "Driver <b>90 mm</b>",
		text: "Copper & <i>rubber</i>",
	};
	await expect(pins.first()).toHaveAccessibleName(/Woofer/i);
	await activate(pins.first());
	await expect(select).toHaveValue("0");
	await title.fill(edited.title);
	await text.fill(edited.text);
	await expect(card.locator("strong")).toHaveText(edited.title);
	await expect(card.locator("p")).toHaveText(edited.text);
	await expect(card.locator("b, i")).toHaveCount(0);
	const add = page.locator("#add-hotspot");
	await activate(add);
	await expect(add).toHaveAttribute("aria-pressed", "true");
	const canvas = page.locator("canvas");
	await expect(canvas).toBeFocused();
	await activate(canvas);
	await expect(title).toBeFocused();
	await expect(select).toHaveValue("2");
	await expect(pins).toHaveCount(3);
	const custom = { title: "Center", text: "At the center of the cabinet" };
	await title.fill(custom.title);
	await text.fill(custom.text);
	await page.locator("#reset").click();
	await expect(pins).toHaveCount(3);
	await select.selectOption("0");
	await expect(title).toHaveValue(edited.title);
	const files = await openExport(page);
	const settings = JSON.parse(Buffer.from(files["settings.json"]).toString());
	expect(settings.hotspots).toHaveLength(3);
	expect(settings.hotspots[0]).toMatchObject(edited);
	expect(settings.hotspots[2]).toMatchObject(custom);
	const point = settings.hotspots[2].point;
	expect(point).toHaveLength(3);
	expect(point.every(Number.isFinite)).toBe(true);
	await expect(pins).toHaveCount(3);
	const center = pins.last();
	await expect(center).toBeVisible();
	const frame = await canvas.boundingBox();
	const marker = await center.boundingBox();
	expect(
		Math.abs(marker.x + marker.width / 2 - (frame.x + frame.width / 2)),
	).toBeLessThan(3);
	expect(
		Math.abs(marker.y + marker.height / 2 - (frame.y + frame.height / 2)),
	).toBeLessThan(3);
	await activate(center);
	await expect(center).toHaveAttribute("aria-expanded", "true");
	await expect(card).toBeInViewport({ ratio: 1 });
	await expect(card.locator("p")).toHaveText(custom.text);
	if (isMobile) await card.getByRole("button", { name: "Close hotspot" }).tap();
	else {
		await page.keyboard.press("Tab");
		await expect(card.getByRole("status")).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(center).toBeFocused();
	}
	await expect(center).toHaveAttribute("aria-expanded", "false");
	await expect(card).toBeHidden();
	const spin = page.locator("#spin");
	await spin.press("Enter");
	await expect(spin).toHaveAccessibleName("Pause rotation");
	await pins.first().press("Space");
	await expect(spin).toHaveAccessibleName("Start rotation");
	await expect(card.locator("strong")).toHaveText(edited.title);
	await expect(card.locator("p")).toHaveText(edited.text);
	await expect(card.locator("b, i")).toHaveCount(0);
	await page.locator("#angle").press("End");
	await expect(center).toBeHidden();
	await expect(card).toBeHidden();
	await page.locator("#reset").click();
	await expect(center).toBeVisible();

	// Damaged data must fail closed. Older archives with no hotspots still work.
	settings.hotspots[0].point = [1, 2];
	files["settings.json"] = Buffer.from(JSON.stringify(settings));
	await page.reload();
	await expect(page.locator("#status")).toContainText("Could not display", {
		timeout: 15000,
	});
	await expect(pins).toHaveCount(0);
	delete settings.hotspots;
	files["settings.json"] = Buffer.from(JSON.stringify(settings));
	await page.locator("#retry").click();
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	await expect(pins).toHaveCount(0);
	expect(errors).toEqual([]);
});

test("canceling placement and deleting the last hotspot restore keyboard focus", async ({
	page,
}) => {
	await page.goto("studio/");
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	const add = page.getByRole("button", { name: "Add hotspot" });
	const remove = page.getByRole("button", { name: "Delete hotspot" });
	const editor = page.locator("#hotspot-editor");
	await add.press("Space");
	await page.keyboard.press("Escape");
	await expect(add).toBeFocused();
	await expect(add).toHaveAttribute("aria-pressed", "false");
	await expect(editor).toBeHidden();
	await add.press("Enter");
	await page.keyboard.press("Enter");
	await expect(editor).toBeVisible();
	await expect(page.locator(".hotspot")).toHaveCount(1);
	await add.press("Enter");
	await page.keyboard.press("Enter");
	await expect(page.locator("#status")).toContainText("already here");
	await expect(page.locator(".hotspot")).toHaveCount(1);
	await page.keyboard.press("Escape");
	await remove.press("Enter");
	await expect(add).toBeFocused();
	await expect(editor).toBeHidden();
	await expect(page.locator(".hotspot")).toHaveCount(0);
	await expect(page.locator(".hotspot-card")).toBeHidden();
});

test("Studio rejects invalid hotspot data before creating a ZIP", async ({
	page,
}) => {
	await page.goto("studio/");
	await page.evaluate(async () => {
		const { downloadSite } = await import("./export.mjs");
		const cube = await (await fetch("../fixtures/cube.glb")).arrayBuffer();
		const pin = { point: [0, 0, 1], title: "Top", text: "" };
		for (const hotspots of [
			null,
			{},
			[null],
			Array(13).fill(pin),
			[pin, { ...pin, title: "Same location" }],
			[{ ...pin, point: [0, 0] }],
			[{ ...pin, point: [0, "1", 2] }],
			[{ ...pin, point: [0, 0, NaN] }],
			[{ ...pin, point: [0, -1001, 0] }],
			[{ ...pin, title: " " }],
			[{ ...pin, title: "a".repeat(81) }],
			[{ ...pin, text: 123 }],
			[{ ...pin, text: "a".repeat(361) }],
		]) {
			try {
				await downloadSite(cube, {}, "Test", hotspots);
			} catch (error) {
				if (!/hotspot/i.test(error.message)) throw error;
				continue;
			}
			throw new Error(`Accepted invalid hotspots: ${JSON.stringify(hotspots)}`);
		}
	});
});
