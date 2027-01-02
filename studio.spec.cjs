const { once } = require("node:events");
const { readFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const { extname } = require("node:path");
const { test, expect } = require("@playwright/test");

// Observe the actual scene through Three's devtools hook, including in the ZIP.
async function observeScene(page) {
	await page.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
			if (detail.isScene) window.modelScene ??= detail;
		});
	});
}

function lighting(page) {
	return page.evaluate(() => [
		window.modelScene.environmentIntensity,
		...window.modelScene.children
			.filter((object) => object.isDirectionalLight)
			.map((light) => light.intensity),
	]);
}

async function exportSite(page) {
	const pending = page.waitForEvent("download");
	await page.locator("#export").click();
	const zip = await pending;
	expect(zip.suggestedFilename()).toMatch(/\.zip$/);
	const { unzipSync } = await import("three/addons/libs/fflate.module.js");
	return unzipSync(await readFile(await zip.path()));
}

// Serve only unpacked bytes at a fresh origin. Nested paths catch absolute URLs;
// no archive-supplied filenames are ever written to disk.
async function serveExport(files) {
	const types = {
		".html": "text/html; charset=utf-8",
		".mjs": "text/javascript",
		".js": "text/javascript",
		".css": "text/css",
		".json": "application/json",
		".glb": "model/gltf-binary",
		".jpg": "image/jpeg",
	};
	const server = createServer((request, response) => {
		const path = new URL(request.url, "http://localhost").pathname;
		const name = path.slice("/product/".length) || "index.html";
		if (!path.startsWith("/product/") || !Object.hasOwn(files, name)) {
			response.writeHead(404).end();
			return;
		}
		response
			.writeHead(200, {
				"Content-Type": types[extname(name)] || "text/plain",
				"X-Content-Type-Options": "nosniff",
			})
			.end(files[name]);
	});
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	return server;
}

test("a local GLB and its custom materials survive export to an independent website", async ({
	page,
	baseURL,
}) => {
	test.setTimeout(90000);
	await observeScene(page);
	const errors = [];
	let allowed = baseURL;
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	page.on("response", (r) => {
		if (r.status() >= 400) errors.push(r.url());
	});
	await page.route(/^https?:/, (route) => {
		const req = route.request();
		if (req.method() === "GET" && req.url().startsWith(allowed))
			return route.continue();
		errors.push(`${req.method()} ${req.url()}`);
		return route.abort();
	});
	await page.goto("studio/");
	const ready = page.locator("body[data-ready]");
	const canvas = page.locator("canvas");
	await expect(ready).toBeVisible({ timeout: 15000 });
	await expect(canvas).toBeVisible();
	const file = page.locator("#file");
	const cube = await readFile("fixtures/cube.glb");
	await file.setInputFiles({
		name: "private-draft.glb",
		mimeType: "model/gltf-binary",
		buffer: cube,
	});
	await expect(ready).toHaveAttribute("data-source", "local", {
		timeout: 15000,
	});
	const title = "Slate <b>Black</b> & Lens";
	await page.locator("#title").fill(title);
	await page.locator("#mobile").click();
	await expect(page.locator("#mobile")).toHaveAttribute("aria-pressed", "true");
	await page.locator("#desktop").click();
	await expect(page.locator("#desktop")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
	const before = await canvas.screenshot();
	await page.locator("#color").fill("#235ea1");
	await expect(page.locator("#tint")).toBeChecked();
	await page.locator("#roughness").press("End");
	await page.getByRole("button", { name: "Rim" }).press("Enter");
	await page.locator("#light").press("End");
	await expect.poll(() => lighting(page)).toEqual([0.48 * 3, 1.2 * 3, 6 * 3]);
	await expect
		.poll(async () => !(await canvas.screenshot()).equals(before))
		.toBe(true);
	await page.locator("#scroll").check();
	await expect(page.locator("#scroll")).toBeChecked();
	const files = await exportSite(page);
	expect(Buffer.from(files["model.glb"]).equals(cube)).toBe(true);
	expect(files.LICENSE.length).toBeGreaterThan(0);
	expect(files["THIRD_PARTY.md"].length).toBeGreaterThan(0);
	expect(Buffer.from(files["THIRD_PARTY.md"]).toString()).toContain(
		"Copyright (c) 2024, Mapbox",
	);
	const settings = JSON.parse(Buffer.from(files["settings.json"]).toString());
	expect(settings).toMatchObject({
		color: "#235ea1",
		light: 3,
		lightPreset: 2,
		roughness: 1,
		tint: true,
		scroll: true,
	});
	for (const name of ["index.html", "settings.json"]) {
		expect(Buffer.from(files[name]).toString()).not.toContain("private-draft");
	}
	const server = await serveExport(files);
	try {
		allowed = `http://127.0.0.1:${server.address().port}/product/`;
		await page.goto(allowed);
		await expect(ready).toBeVisible({ timeout: 15000 });
		await expect(page.locator("h1")).toHaveText(title);
		await expect(page.locator("h1 b")).toHaveCount(0);
		await expect(canvas).toBeVisible();
		await expect.poll(() => lighting(page)).toEqual([0.48 * 3, 1.2 * 3, 6 * 3]);
		const playerFrame = await canvas.screenshot();
		const angle = page.locator("#angle");
		await angle.press("Home");
		await expect
			.poll(async () => !(await canvas.screenshot()).equals(playerFrame))
			.toBe(true);
		// Sites exported before lighting presets have no lightPreset property.
		delete settings.lightPreset;
		files["settings.json"] = JSON.stringify(settings);
		await page.reload();
		await expect(ready).toBeVisible({ timeout: 15000 });
		await expect
			.poll(() => lighting(page))
			.toEqual([0.88 * 3, 1.9 * 3, 2.5 * 3]);
		expect(errors).toEqual([]);
	} finally {
		server.close();
		server.closeAllConnections();
	}
});

test("Studio presets preserve the view and leave unmarked materials intact", async ({
	page,
	isMobile,
}) => {
	test.setTimeout(60000);
	await observeScene(page);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("studio/?model=sneaker");
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	const button = (name) => page.getByRole("button", { name, exact: true });
	async function select(name) {
		const choice = button(name);
		if (isMobile) await choice.tap();
		else await choice.press("Space");
		await expect(choice).toHaveAttribute("aria-pressed", "true");
	}
	const surfaces = () =>
		page.evaluate(() =>
			["Paint_Suede_Upper", "Lace_Laces"].map((name) => {
				const { color, metalness, roughness } =
					window.modelScene.getObjectByName(name).material;
				return [color.getHexString(), metalness, roughness];
			}),
		);
	const original = await surfaces();
	const canvas = page.locator("canvas");
	await canvas.press("ArrowRight");
	await page.locator("#background").fill("#eef4ff");
	const before = await canvas.screenshot();
	await select("Soft fill");
	const soft = await canvas.screenshot();
	await select("Rim");
	const rim = await canvas.screenshot();
	expect(soft.equals(before)).toBe(false);
	expect(rim.equals(before)).toBe(false);
	expect(rim.equals(soft)).toBe(false);
	await expect(button("Soft fill")).toHaveAttribute("aria-pressed", "false");

	await select("Matte");
	await expect(page.locator("#tint")).toBeChecked();
	await expect(page.locator("#color")).toHaveValue("#44514c");
	await expect(page.locator("#metalness")).toHaveValue("0");
	await expect(page.locator("#roughness")).toHaveValue("0.98");
	expect(await surfaces()).toEqual([["44514c", 0, 0.98], original[1]]);
	await select("Chrome");
	await expect(button("Matte")).toHaveAttribute("aria-pressed", "false");
	await expect(page.locator("#color")).toHaveValue("#ced5db");
	await expect(page.locator("#metalness")).toHaveValue("1");
	await expect(page.locator("#roughness")).toHaveValue("0.14");
	expect(await surfaces()).toEqual([["ced5db", 1, 0.14], original[1]]);
	await expect(button("Rim")).toHaveAttribute("aria-pressed", "true");
	await select("Default");
	await select("Soft fill");
	const files = await exportSite(page);
	expect(
		JSON.parse(Buffer.from(files["settings.json"]).toString()),
	).toMatchObject({
		tint: true,
		color: "#ced5db",
		metalness: 1,
		roughness: 0.14,
		lightPreset: 1,
		light: 1,
		background: "#eef4ff",
		azimuth: -22,
		elevation: 17,
		zoom: 1.14,
	});
	await page.locator("#roughness").press("ArrowRight");
	await expect(button("Chrome")).toHaveAttribute("aria-pressed", "false");
	await page.locator("#tint").uncheck();
	expect(await surfaces()).toEqual(original);
	await select("Matte");
	await button("Reset").click();
	await expect(button("Default")).toHaveAttribute("aria-pressed", "true");
	await expect(button("Matte")).toHaveAttribute("aria-pressed", "false");
	await expect(page.locator("#tint")).not.toBeChecked();
	expect(await surfaces()).toEqual(original);
	await expect.poll(() => lighting(page)).toEqual([0.88, 1.9, 2.5]);
	expect(
		await page
			.locator("aside")
			.evaluate((panel) => panel.scrollWidth <= panel.clientWidth),
	).toBe(true);
	// WebKit on Windows can lose a path-backed File before arrayBuffer() reads it.
	await page.locator("#file").setInputFiles({
		name: "cube.glb",
		mimeType: "model/gltf-binary",
		buffer: await readFile("fixtures/cube.glb"),
	});
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"local",
	);
	await select("Matte");
	await expect(page.locator("#color")).toHaveValue("#ff622e");
	await button("Reset").click();
	await expect(page.locator("#color")).toHaveValue("#ff622e");
	await expect(page.locator("#azimuth")).toHaveValue("25");
	await expect(page.locator("#metalness")).toHaveValue("0.5");
	await expect(page.locator("#roughness")).toHaveValue("0.32");
	await expect(page.locator("#zoom")).toHaveValue("1.1");
});

test("Studio rejects invalid light presets during export", async ({ page }) => {
	await page.goto("studio/");
	const rejected = await page.evaluate(async () => {
		const { downloadSite } = await import("./export.mjs");
		const cube = await (await fetch("../fixtures/cube.glb")).arrayBuffer();
		for (const lightPreset of [-1, 0.5, 3, "1", "#ffffff", null, true, NaN]) {
			try {
				await downloadSite(cube, { lightPreset }, "Test");
				return false;
			} catch (error) {
				if (!error.message.includes("Invalid lighting preset")) throw error;
			}
		}
		return true;
	});
	expect(rejected).toBe(true);
});

test("an invalid drop cannot overwrite the last working model", async ({
	page,
}) => {
	await page.goto("studio/");
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	await page.evaluate(() => {
		const transfer = new DataTransfer();
		transfer.items.add(
			new File(["invalid"], "broken.glb", { type: "model/gltf-binary" }),
		);
		window.dispatchEvent(
			new DragEvent("drop", {
				bubbles: true,
				cancelable: true,
				dataTransfer: transfer,
			}),
		);
	});
	await expect(page.locator("#status[data-error]")).toHaveText(/\S/);
	await expect(page.locator("#export")).toBeEnabled();
	await expect(page.locator("canvas")).toBeVisible();
	await page.locator("#light").press("End");
	await page.locator("#reset").click();
	await expect(page.locator("#light")).toHaveValue("1");
});

test("Studio explains a missing WebGL context without offering a broken export", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, ...args) {
			return type === "webgl2" ? null : get.call(this, type, ...args);
		};
	});
	await page.goto("studio/");
	await expect(page.locator("#status")).toContainText("WebGL 2");
	await expect(page.locator("#export")).toBeDisabled();
	await expect(page.locator("#import")).toBeDisabled();
	await expect(page.locator("#reset")).toBeDisabled();
});

test("audio templates open in Studio and export the selected GLB", async ({
	page,
}) => {
	test.setTimeout(60000);
	for (const id of ["turntable", "speaker"]) {
		await page.goto(`gallery/?model=${id}`);
		await expect(page.locator("body[data-ready]")).toBeVisible({
			timeout: 15000,
		});
		await page.locator("#edit").click();
		await expect(page.locator("body[data-ready]")).toHaveAttribute(
			"data-source",
			id,
			{ timeout: 15000 },
		);
		await page.locator("#matte").click();
		await page.locator("#soft-fill").click();
		const files = await exportSite(page);
		const model = await readFile(`models/templates/${id}.glb`);
		expect(Buffer.from(files["model.glb"]).equals(model)).toBe(true);
		expect(
			JSON.parse(Buffer.from(files["settings.json"]).toString()),
		).toMatchObject({
			tint: true,
			lightPreset: 1,
			color: id === "speaker" ? "#165560" : "#852b14",
		});
	}
});

async function expectAnimation(page, clip, speed, playing) {
	const panel = page.locator("#animation-panel");
	await expect(panel).toBeVisible();
	await expect(panel.locator("#clip")).toHaveAccessibleName(/clip/i);
	await expect(panel.locator("#clip option")).toHaveText(["Orbit", "Pulse"]);
	await expect(panel.locator("#clip")).toHaveValue(String(clip));
	await expect(panel.locator("#speed")).toHaveAccessibleName(/speed/i);
	await expect(panel.locator("#speed")).toHaveValue(String(speed));
	expect(
		await panel
			.locator("#speed option")
			.evaluateAll((options) => options.map((option) => option.value)),
	).toEqual(["0.25", "0.5", "1", "1.5", "2"]);
	await expect(panel.locator("#play")).toHaveRole("button");
	await expect(panel.locator("#play")).toHaveAccessibleName(
		playing ? /^Pause/i : /^Play/i,
	);
	expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
		true,
	);
}

test("Studio plays, pauses and resets Rotor and clears playback on a static import", async ({
	page,
	isMobile,
}) => {
	test.setTimeout(60000);
	await observeScene(page);
	const now = Date.now();
	await page.clock.install({ time: now });
	await page.goto("studio/?model=rotor");
	const ready = page.locator("body[data-ready]");
	await expect(ready).toHaveAttribute("data-source", "rotor", {
		timeout: 15000,
	});
	await expectAnimation(page, 0, 1, false);
	await page.clock.pauseAt(now + 60000);
	const play = page.locator("#play");
	const toggle = () => (isMobile ? play.tap() : play.press("Space"));
	const angle = () =>
		page.evaluate(
			() => window.modelScene.getObjectByName("Impeller").rotation.z,
		);
	const rest = await angle();
	await page.clock.runFor(80);
	expect(await angle()).toBe(rest);
	// The model uses millimetres inside a scaled parent. Use the real assembly transforms.
	const gap = () =>
		page.evaluate(() => {
			const scene = window.modelScene;
			const a = scene.getObjectByName("Outer");
			const b = scene.getObjectByName("Turbine");
			return a
				.getWorldPosition(a.position.clone())
				.distanceTo(b.getWorldPosition(b.position.clone()));
		});
	const startGap = await gap();
	await page.locator("#explode").press("End");
	expect(await gap()).toBeGreaterThan(startGap);
	await toggle();
	await expect(play).toHaveAccessibleName(/^Pause/i);

	// Measure actual rotation over equal simulated intervals, independent of GPU speed.
	async function turn() {
		await page.clock.runFor(32);
		const start = await angle();
		await page.clock.runFor(64);
		return Math.abs((await angle()) - start);
	}
	const normal = await turn();
	expect(normal).toBeGreaterThan(0.01);
	expect(await gap()).toBeGreaterThan(startGap);
	await page.locator("#speed").selectOption("2");
	expect((await turn()) / normal).toBeCloseTo(2, 1);
	const paused = await angle();
	await toggle();
	await page.clock.runFor(160);
	expect(await angle()).toBe(paused);
	await page.locator("#reset").click();
	expect(await angle()).toBeCloseTo(rest);
	await page.locator("#clip").selectOption("1");
	await page.locator("#speed").selectOption("2");
	await toggle();
	await expectAnimation(page, 1, 2, true);
	await page.locator("#reset").click();
	await expectAnimation(page, 0, 1, false);
	await page.clock.runFor(80);
	expect(await angle()).toBeCloseTo(rest);
	await page.clock.resume();
	await page.locator("#clip").selectOption("1");
	await page.locator("#speed").selectOption("0.5");
	await toggle();
	await page.locator("#file").setInputFiles({
		name: "cube.glb",
		mimeType: "model/gltf-binary",
		buffer: await readFile("fixtures/cube.glb"),
	});
	await expect(ready).toHaveAttribute("data-source", "local");
	await expect(page.locator("#animation-panel")).toBeHidden();
	const files = await exportSite(page);
	const settings = JSON.parse(Buffer.from(files["settings.json"]).toString());
	expect(settings).toMatchObject({ clip: 0, speed: 1, playing: false });
	// Older exports have no animation settings.
	delete settings.clip;
	delete settings.speed;
	delete settings.playing;
	files["settings.json"] = JSON.stringify(settings);
	const server = await serveExport(files);
	try {
		await page.goto(`http://127.0.0.1:${server.address().port}/product/`);
		await expect(ready).toBeVisible({ timeout: 15000 });
		await expect(page.locator("#animation-panel")).toBeHidden();
	} finally {
		server.close();
		server.closeAllConnections();
	}
});

test("a local animated GLB keeps its selected clip and speed in the ZIP and respects reduced motion", async ({
	page,
}) => {
	test.setTimeout(90000);
	await observeScene(page);
	const now = Date.now();
	await page.clock.install({ time: now });
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("studio/");
	const ready = page.locator("body[data-ready]");
	await expect(ready).toBeVisible({ timeout: 15000 });
	await expect(page.locator("#animation-panel")).toBeHidden();
	const rotor = await readFile("fixtures/rotor.glb");
	await page.locator("#file").setInputFiles({
		name: "local.glb",
		mimeType: "model/gltf-binary",
		buffer: rotor,
	});
	await expect(ready).toHaveAttribute("data-source", "local", {
		timeout: 15000,
	});
	await expectAnimation(page, 0, 1, false);
	// Render only the frames we measure. The editor still exports a playing
	// clip, without queuing WebGL frames during ZIP download and navigation.
	await page.clock.pauseAt(now + 60000);
	const clip = page.locator("#clip");
	const speed = page.locator("#speed");
	const play = page.locator("#play");
	// Only Pulse translates the hub. A moving camera cannot satisfy this check.
	const hub = () =>
		page.evaluate(() => window.modelScene.getObjectByName("Hub").position.z);
	const rest = await hub();
	await clip.selectOption("1");
	await speed.selectOption("1.5");
	await play.press("Enter");
	await page.clock.runFor(80);
	expect(await hub()).not.toBe(rest);
	const files = await exportSite(page);
	expect(Buffer.from(files["model.glb"]).equals(rotor)).toBe(true);
	expect(
		JSON.parse(Buffer.from(files["settings.json"]).toString()),
	).toMatchObject({ clip: 1, speed: 1.5, playing: true });
	const server = await serveExport(files);
	try {
		await page.goto(`http://127.0.0.1:${server.address().port}/product/`);
		await expect(ready).toBeVisible({ timeout: 15000 });
		await expectAnimation(page, 1, 1.5, true);
		const started = await hub();
		await page.clock.runFor(80);
		expect(await hub()).not.toBe(started);
		await play.press("Space");
		const paused = await hub();
		await speed.selectOption("0.25");
		await expectAnimation(page, 1, 0.25, false);
		await page.clock.runFor(80);
		expect(await hub()).toBe(paused);
		await clip.selectOption("0");
		await expect.poll(hub).toBeCloseTo(rest);
		await page.locator("#reset").click();
		await expectAnimation(page, 1, 1.5, true);

		await page.emulateMedia({ reducedMotion: "reduce" });
		await expect(play).toHaveAccessibleName(/^Play/i);
		await page.reload();
		await expect(ready).toBeVisible({ timeout: 15000 });
		await expectAnimation(page, 1, 1.5, false);
		await page.clock.runFor(80);
		expect(await hub()).toBeCloseTo(rest);
		await play.press("Enter");
		await expect(play).toHaveAccessibleName(/^Pause/i);
		// The first frame sets the time origin. Check motion on the second
		// before testing continued playback on the running browser clock.
		await page.clock.runFor(32);
		const moving = await hub();
		expect(moving).not.toBe(rest);
		await page.clock.resume();
		await expect.poll(hub).not.toBe(moving);
		await page.locator("#reset").click();
		await expectAnimation(page, 1, 1.5, false);
		expect(await hub()).toBeCloseTo(rest);
		expect(errors).toEqual([]);
	} finally {
		server.close();
		server.closeAllConnections();
	}
});

test("Studio refuses invalid animation settings before creating a ZIP", async ({
	page,
}) => {
	await page.goto("studio/");
	await page.evaluate(async () => {
		const { downloadSite } = await import("./export.mjs");
		const rotor = await (await fetch("../fixtures/rotor.glb")).arrayBuffer();
		const cube = await (await fetch("../fixtures/cube.glb")).arrayBuffer();
		async function reject(model, settings) {
			try {
				await downloadSite(model, settings, "Test");
			} catch (error) {
				if (!error.message.includes("Invalid animation settings")) throw error;
				return;
			}
			throw new Error(`Accepted invalid settings: ${JSON.stringify(settings)}`);
		}
		for (const clip of [-1, 0.5, 2, "1", false, null, NaN])
			await reject(rotor, { clip });
		for (const speed of [0, -1, 0.24, 2.01, "1", true, null, Infinity])
			await reject(rotor, { speed });
		for (const playing of [0, 1, "false", null])
			await reject(rotor, { playing });
		await reject(cube, { clip: 1 });
		await reject(cube, { playing: true });
	});
});
