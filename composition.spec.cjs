const { readFile } = require("node:fs/promises");
const { extname } = require("node:path");
const { pathToFileURL } = require("node:url");
const { test, expect } = require("@playwright/test");

function disableWebGL() {
	const get = HTMLCanvasElement.prototype.getContext;
	HTMLCanvasElement.prototype.getContext = function (type, ...args) {
		return type === "webgl2" ? null : get.call(this, type, ...args);
	};
}

async function download(page, button) {
	const pending = page.waitForEvent("download");
	await page.locator(button).click();
	return readFile(await (await pending).path());
}

// Serve only the ZIP bytes, including dependencies, at an unrelated nested URL.
async function openSite(page, { fallback = false } = {}) {
	const { unzipSync } = await import("three/addons/libs/fflate.module.js");
	const files = unzipSync(await download(page, "#export"));
	const root = "https://test.invalid/product/";
	const types = {
		".html": "text/html; charset=utf-8",
		".mjs": "text/javascript",
		".js": "text/javascript",
		".css": "text/css",
		".json": "application/json",
		".glb": "model/gltf-binary",
		".bin": "application/octet-stream",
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
	await expect(
		page.locator(fallback ? "#retry" : "body[data-ready]"),
	).toBeVisible({
		timeout: 15000,
	});
	return JSON.parse(Buffer.from(files["settings.json"]).toString());
}

function cubes(page) {
	return page.evaluate(() => {
		const result = [];
		window.modelScene.traverse((mesh) => {
			if (!mesh.isMesh || !mesh.material.isMeshStandardMaterial) return;
			result.push({
				color: mesh.material.color.getHexString(),
				roughness: mesh.material.roughness,
				scale: mesh.scale.x,
				y: mesh.position.y,
				visible: mesh.visible,
				x: mesh.getWorldPosition(mesh.position.clone()).x,
			});
		});
		return result;
	});
}

async function loadCube(page) {
	await page.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
			if (!detail.isScene || window.modelScene) return;
			window.modelScene = detail;
			detail.onBeforeRender = (_renderer, _scene, camera) => {
				const { x, z } = camera.position;
				window.yaw = (Math.atan2(x, z) * 180) / Math.PI;
				window.cameraZoom = camera.zoom;
				window.exposure = _renderer.toneMappingExposure;
			};
		});
	});
	await page.goto("studio/");
	const ready = page.locator("body[data-ready]");
	await expect(ready).toBeVisible({ timeout: 15000 });
	const cube = {
		name: "cube.glb",
		mimeType: "model/gltf-binary",
		buffer: await readFile("fixtures/cube.glb"),
	};
	await page.locator("#file").setInputFiles(cube);
	await expect(ready).toHaveAttribute("data-source", "local");
	return cube;
}

test("one HTML file plays the real scene offline with safe titles, choices and a tour", async ({
	page,
	context,
}, testInfo) => {
	test.setTimeout(60000);
	await page.goto("studio/?scene=lacquer");
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"lacquer",
		{ timeout: 15000 },
	);
	const title = 'A & B </title><b>text</b> $& src="./poster.jpg"';
	await page.locator("#title").fill(title);
	const pending = page.waitForEvent("download");
	await page.locator("#save-html").click();
	const download = await pending;
	expect(download.suggestedFilename()).toBe("Web3D-preview.html");
	const file = testInfo.outputPath("private preview.html");
	await download.saveAs(file);
	const offline = await context.newPage();
	const errors = [];
	offline.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
	offline.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text().slice(0, 200));
	});
	offline.on("request", (request) => {
		if (/^https?:/.test(request.url()))
			errors.push("Unexpected remote request");
	});
	// Read the actual bottom row before the WebGL drawing buffer is cleared.
	await offline.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
			if (!detail.isScene || window.sceneObserved) return;
			window.sceneObserved = true;
			detail.onAfterRender = (renderer) => {
				const gl = renderer.getContext();
				const width = gl.drawingBufferWidth;
				const row = new Uint8Array(width * 4);
				gl.readPixels(0, 0, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
				// The close view of Flux has a #dce5ef background. A hard
				// shadow cutoff previously darkened this edge by 16 levels.
				window.edgeMatches = row.every(
					(channel, i) => i % 4 !== 0 || Math.abs(channel - 220) <= 2,
				);
			};
		});
	});
	await context.setOffline(true);
	await offline.goto(pathToFileURL(file).href);
	await expect(offline.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	await expect
		.poll(() => offline.evaluate(() => window.edgeMatches))
		.toBe(true);
	await expect(offline.getByRole("heading")).toHaveText(title);
	await expect(offline.locator("h1 b")).toHaveCount(0);
	await expect(offline.locator("#finish-label")).toHaveText("Cobalt");
	await offline.getByRole("button", { name: "Forest" }).press("Enter");
	await expect(offline.locator("#finish-label")).toHaveText("Forest");
	await offline.locator("#tour-step").selectOption("1");
	await expect(offline.locator("#angle")).toHaveValue("90");
	await expect(offline.locator("#finish-label")).toHaveText("Forest");
	const checked = await offline.evaluate(() => {
		const notes = document.querySelector("#web3d-notices").content.textContent;
		return Boolean(
			document.querySelector("canvas").getContext("webgl2") &&
				document.querySelector("#poster").naturalWidth &&
				notes.includes("MIT License") &&
				notes.includes("Three.js"),
		);
	});
	expect(checked).toBe(true);
	await offline.addInitScript(disableWebGL);
	await offline.reload();
	await expect(offline.locator("#retry")).toBeVisible({ timeout: 15000 });
	await expect(offline.locator("#poster")).toBeVisible();
	await expect(offline.locator("#status")).toContainText("WebGL 2");
	await expect(offline.locator("#status")).not.toContainText("HTTP");
	expect(errors).toEqual([]);
});

test("a portable JPEG is available on its own and in an export without WebGL", async ({
	page,
}) => {
	await loadCube(page);
	await page.locator("#color").fill("#e84d13");
	const poster = await download(page, "#save-poster");
	expect([...poster.subarray(0, 3)]).toEqual([255, 216, 255]);
	await page.addInitScript(disableWebGL);
	await openSite(page, { fallback: true });
	await expect(page.locator("canvas")).toBeHidden();
	await expect(page.locator("#poster")).toBeVisible();
	await expect(page.locator("#status")).toContainText("WebGL 2");
	const colors = await page.locator("#poster").evaluate(async (image) => {
		await image.decode();
		const data = document.createElement("canvas");
		data.width = data.height = 64;
		const ctx = data.getContext("2d");
		ctx.drawImage(image, 0, 0, 64, 64);
		const pixel = (n) => ctx.getImageData(n, n, 1, 1).data;
		return Math.abs(pixel(0)[2] - pixel(32)[2]);
	});
	expect(colors).toBeGreaterThan(30);
});

test("a failed JPEG capture keeps ZIP and HTML export available", async ({
	page,
}) => {
	const { unzipSync } = await import("three/addons/libs/fflate.module.js");
	await loadCube(page);
	await page.evaluate(() => {
		HTMLCanvasElement.prototype.toBlob = (done) => done(null);
	});
	await page.locator("#save-poster").click();
	await expect(page.locator("#status")).toContainText("could not capture");
	const files = unzipSync(await download(page, "#export"));
	expect(files["model.glb"]).toBeDefined();
	expect(files["poster.jpg"]).toBeUndefined();
	await expect(page.locator("#status")).toContainText("without a JPEG");
	const html = (await download(page, "#save-html")).toString();
	expect(html).toContain('id="embedded-model.glb"');
	expect(html).not.toContain('id="poster"');
	await expect(page.locator("#status")).toContainText("without a JPEG");
});

test("bundled scenes open from the keyboard and allow adding samples without replacing the project", async ({
	page,
}) => {
	test.setTimeout(75000);
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	await page.goto("studio/?scene=forma");
	const ready = page.locator("body[data-ready]");
	await expect(ready).toHaveAttribute("data-source", "forma", {
		timeout: 15000,
	});
	await expect(page.locator("#title")).toHaveValue("Forma Collection");
	await expect(page.locator("#tour-label")).toHaveValue("Front view");
	await expect(page.locator("#tour-shots button")).toHaveCount(5);
	await page.locator("#examples").press("Enter");
	const choices = page.locator("#example-list a");
	await expect(choices).toHaveCount(3);
	await expect
		.poll(() =>
			choices.evaluateAll((list) =>
				list.every(
					(a) =>
						a.target === "_blank" &&
						a.rel === "noopener" &&
						a.querySelector("img").naturalWidth > 0,
				),
			),
		)
		.toBe(true);
	await expect(page.locator("#close-examples")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(page.locator("#examples")).toBeFocused();
	await page.locator("#parts-panel summary").click();
	await page.locator("#sample-select").selectOption("speaker");
	await page.locator("#sample-add").click();
	await expect(page.locator("#model-select option")).toHaveCount(3, {
		timeout: 15000,
	});
	await expect(page.locator("#title")).toHaveValue("Forma Collection");
	await expect(page.locator("#tour-shots button")).toHaveCount(5);
	await page.locator("#undo").click();
	await expect(page.locator("#model-select option")).toHaveCount(2, {
		timeout: 15000,
	});
	await page.goto("studio/?scene=stereo");
	await expect(ready).toHaveAttribute("data-source", "stereo", {
		timeout: 15000,
	});
	await expect(page.locator("#model-select option")).toHaveCount(3);
	await page.goto("studio/?scene=lacquer");
	await expect(ready).toHaveAttribute("data-source", "lacquer", {
		timeout: 15000,
	});
	await expect(page.locator("#rimColor")).toHaveValue("#d5b98e");
	await page.locator("#rim-reset").click();
	await expect(page.locator("#rim-reset")).toBeDisabled();
	await page.locator("#undo").click();
	await expect(page.locator("#rimColor")).toHaveValue("#d5b98e");
	await page.setViewportSize({ width: 320, height: 640 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
	expect(errors).toEqual([]);
});

test("finish choices survive undo, project transfer and keyboard selection on the exported site", async ({
	page,
}) => {
	test.setTimeout(60000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (msg) => {
		if (msg.type() === "error") errors.push(msg.text());
	});
	await loadCube(page);
	await page.locator("#finish-panel summary").click();
	const name = page.locator("#finish-name");
	await page.locator("#color").fill("#c24610");
	await name.fill("Copper");
	await name.press("Enter");
	await expect(page.locator("#finish-count")).toHaveText("1/5");
	await name.fill("Duplicate");
	await page.locator("#finish-add").click();
	await expect(page.locator("#status[data-error]")).toContainText("already");
	await page.locator("#color").fill("#1046b2");
	const label = "Ocean <b>blue</b>";
	await name.fill(label);
	await page.locator("#finish-add").click();
	await expect(page.locator("#finish-list b")).toHaveCount(0);
	await expect(page.locator("#finish-count")).toHaveText("2/5");
	await page.getByRole("button", { name: "Remove Copper" }).click();
	await expect(page.locator("#finish-count")).toHaveText("1/5");
	await page.locator("#undo").click();
	await expect(page.locator("#finish-count")).toHaveText("2/5");
	await page.locator("#finish-list [aria-pressed]").first().press("Enter");
	await expect(page.locator("#color")).toHaveValue("#c24610");
	await page.locator("#color").fill("#336633");
	const payload = await download(page, "#save-project");
	await page.reload();
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	await page.locator("#project-file").setInputFiles({
		name: "options.web3d",
		mimeType: "application/octet-stream",
		buffer: payload,
	});
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"project",
	);
	await expect(page.locator("#finish-count")).toHaveText("2/5");
	const settings = await openSite(page);
	expect(settings.finishes.map((item) => item.label)).toEqual([
		"Copper",
		label,
	]);
	const labelEl = page.locator("#finish-label");
	await expect(labelEl).toHaveText("As exported");
	const color = async () => (await cubes(page))[0].color;
	await expect.poll(color).toBe("336633");
	await page.getByRole("button", { name: label, exact: true }).press("Enter");
	await expect(labelEl).toHaveText(label);
	await expect(page.locator("#finishes b")).toHaveCount(0);
	await expect.poll(color).toBe("1046b2");
	await page.getByRole("button", { name: "Copper", exact: true }).click();
	await expect.poll(color).toBe("c24610");
	await page.locator("canvas").press("Home");
	await expect.poll(color).toBe("336633");
	await expect(labelEl).toHaveText("As exported");
	await page.setViewportSize({ width: 320, height: 540 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
	expect(errors).toEqual([]);
});

test("the initial finish has a unique accessible name", async ({ page }) => {
	await loadCube(page);
	await page.locator("#finish-panel summary").click();
	await page.locator("#color").fill("#443388");
	await page.locator("#finish-name").fill("As exported");
	await page.locator("#finish-add").click();
	await page.locator("#color").fill("#665511");
	await openSite(page);
	const original = page.getByRole("button", {
		name: "As exported",
		exact: true,
	});
	await expect(original).toHaveCount(1);
	await expect(page.locator("#finish-label")).toHaveText("As exported 2");
	await original.press("Enter");
	await expect(page.locator("#finish-label")).toHaveText("As exported");
});

test("a new surface label follows a rigid part and disappears with it", async ({
	page,
}) => {
	await loadCube(page);
	await page.locator("#add-hotspot").click();
	await page.locator("canvas").press("Enter");
	await page.keyboard.press("Escape");
	const pin = page.locator(".hotspot");
	await expect(pin).toBeVisible();
	const x = async () => (await pin.boundingBox())?.x;
	const original = await x();
	await page.locator("#parts-panel summary").click();
	await page.locator("#part-x").fill("0.25");
	await expect.poll(x).toBeGreaterThan(original + 3);
	await page.locator("#part-visible").uncheck();
	await expect(pin).toBeHidden();
	await page.locator("#undo").click();
	await expect(pin).toBeVisible();
	await expect.poll(x).toBeGreaterThan(original + 3);
	const settings = await openSite(page);
	expect(settings.hotspots[0].anchor.id).toBe(0);
	await expect(pin).toBeVisible();
	await pin.click();
	await expect(page.locator(".hotspot-card")).toBeVisible();
});

test("private image names stay out of projects and exports as textures and HDR lighting survive both", async ({
	page,
}) => {
	test.setTimeout(60000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});
	const cube = await loadCube(page);
	const png = await page.evaluate(() => {
		const canvas = document.createElement("canvas");
		canvas.width = 16;
		canvas.height = 16;
		const ctx = canvas.getContext("2d");
		ctx.fillStyle = "#884422";
		ctx.fillRect(0, 0, 16, 16);
		return canvas.toDataURL().split(",")[1];
	});
	await page.locator("#parts-panel summary").click();
	await page.locator("#map-file").setInputFiles({
		name: "private-draft.png",
		mimeType: "image/png",
		buffer: Buffer.from(png, "base64"),
	});
	await expect(page.locator("#map-info")).toContainText("16 × 16");
	await page.locator("#light-direction summary").click();
	const input = page.locator("#environment-file");
	const hdr = {
		name: "private-draft.hdr",
		mimeType: "application/octet-stream",
		buffer: Buffer.concat([
			Buffer.from("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 32 +X 64\n"),
			Buffer.alloc(64 * 32 * 4, 128),
		]),
	};
	await input.setInputFiles(hdr);
	await expect(page.locator("#environment-info")).toHaveText("64 × 32 · HDR", {
		timeout: 10000,
	});
	const check = async () => {
		await expect
			.poll(() =>
				page.evaluate(() => {
					const scene = window.modelScene;
					const pixels = scene.getObjectByName("Cube").material.map?.image.data;
					return [
						pixels ? Array.from(pixels.slice(0, 4)) : null,
						scene.environment.image.width,
						scene.environment.image.data?.BYTES_PER_ELEMENT,
					];
				}),
			)
			.toEqual([[136, 68, 34, 255], 64, 2]);
	};
	await check();
	await input.setInputFiles({ ...hdr, buffer: hdr.buffer.subarray(0, -1) });
	await expect(page.locator("#status[data-error]")).toContainText("Radiance");
	await check();
	await page.locator("#reset").click();
	await expect(page.locator("#image-count")).toHaveText("2");
	await expect(page.locator("#custom-images")).toContainText("project and ZIP");
	await check();
	await page.locator("#images-clear").click();
	await expect(page.locator("#custom-images")).toBeHidden();
	await expect(page.locator("#environment-clear")).toBeHidden();
	await expect(page.locator("#map-clear")).toBeHidden();
	const cleared = await download(page, "#save-project");
	const { decodeProject } = await import("./studio/project.mjs");
	expect(decodeProject(Uint8Array.from(cleared).buffer).maps).toBeUndefined();
	await page.locator("#undo").click();
	await expect(page.locator("#image-count")).toHaveText("2");
	await check();
	await page.locator("#map-clear").click();
	await expect(page.locator("#map-clear")).toBeHidden();
	await page.locator("#undo").click();
	await check();
	const file = await download(page, "#save-project");
	expect(file.includes(Buffer.from("private-draft"))).toBe(false);
	await page.locator("#file").setInputFiles(cube);
	await expect(page.locator("#map-clear")).toBeHidden();
	await page.locator("#project-file").setInputFiles({
		name: "local.web3d",
		mimeType: "application/octet-stream",
		buffer: file,
	});
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"project",
	);
	await check();
	const settings = await openSite(page);
	expect(JSON.stringify(settings)).not.toContain("private-draft");
	expect(settings.maps).toMatchObject([
		{ slot: 0, format: "rgba8" },
		{ slot: "environment", format: "rgba16f" },
	]);
	await check();
	expect(errors).toEqual([]);
});

test("local drafts are opt-in, recover changes and protect a newer version in another tab", async ({
	page,
	context,
}) => {
	test.setTimeout(60000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const cube = await loadCube(page);
	await page.locator("#draft-panel summary").click();
	const toggle = page.locator("#draft-toggle");
	await expect(toggle).toBeEnabled();
	await expect(toggle).not.toBeChecked();
	await page.locator("#title").fill("Local draft 1");
	await toggle.check();
	await expect(page.locator("#draft-info")).toContainText("Local draft 1");
	const canLeave = () =>
		page.evaluate(() =>
			window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
		);
	expect(await canLeave()).toBe(true);
	expect(
		await page.locator("#title").evaluate((input) => {
			input.value = "Pending edit";
			input.dispatchEvent(new Event("input", { bubbles: true }));
			return window.dispatchEvent(
				new Event("beforeunload", { cancelable: true }),
			);
		}),
	).toBe(false);
	await expect(page.locator("#draft-info")).toContainText("Pending edit");
	expect(await canLeave()).toBe(true);
	await page.locator("#title").fill("Recover this");
	await page.locator("#exposure").evaluate((slider) => {
		slider.value = "1.65";
		slider.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await expect(page.locator("#draft-info")).toContainText("Recover this");
	await expect(page.locator("#draft-state")).toHaveText("On");
	const other = await context.newPage();
	await other.goto("studio/");
	await expect(other.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	await expect(other.locator("#draft-state")).toHaveText("Available");
	await other.locator("#draft-panel summary").click();
	await expect(other.locator("#draft-toggle")).not.toBeChecked();
	await other.locator("#draft-load").click();
	await expect(other.locator("#title")).toHaveValue("Recover this");
	await expect(other.locator("#exposure")).toHaveValue("1.65");
	await expect(other.locator("#draft-toggle")).toBeChecked();
	await other.locator("#title").fill("Latest copy");
	await expect(other.locator("#draft-info")).toContainText("Latest copy");
	await page.bringToFront();
	await page.locator("#title").fill("Stale copy");
	// Replacing the scene must wait for this tab's pending draft transaction.
	await page.locator("#file").setInputFiles(cube);
	await expect(page.locator("#draft-info")).toContainText("Another tab");
	await expect(page.locator("#save-project")).toBeEnabled();
	await expect(toggle).not.toBeChecked();
	await expect(page.locator("#title")).toHaveValue("Stale copy");
	// The conflict may already have arrived while the user was in the file picker.
	let warning = "";
	page.once("dialog", async (dialog) => {
		warning = dialog.message();
		await dialog.dismiss();
	});
	await page.locator("#file").setInputFiles(cube);
	await expect.poll(() => warning).toContain("Discard");
	await expect(page.locator("#title")).toHaveValue("Stale copy");
	const { decodeProject } = await import("./studio/project.mjs");
	const recovery = await download(page, "#save-project");
	expect(decodeProject(Uint8Array.from(recovery).buffer).title).toBe(
		"Stale copy",
	);
	await other.bringToFront();
	await other.locator("#file").setInputFiles(cube);
	await expect(other.locator("#draft-state")).toHaveText("Available");
	await expect(other.locator("#draft-toggle")).not.toBeChecked();
	await expect(other.locator("#draft-info")).toContainText("Latest copy");
	other.once("dialog", (dialog) => dialog.accept());
	await other.locator("#draft-delete").click();
	await expect(other.locator("#draft-state")).toHaveText("Off");
	await other.close();
	await page.reload();
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	await page.locator("#draft-panel summary").click();
	await expect(toggle).toBeEnabled();
	await expect(page.locator("#draft-load")).toBeHidden();
	expect(errors).toEqual([]);
});

test("a composition requires format 2 even before any object moves", async ({
	page,
}) => {
	await loadCube(page);
	await page.locator("#color").fill("#c43720");
	expect((await download(page, "#save-project"))[7]).toBe(1);
	await page.locator("#parts-panel summary").click();
	await page.locator("#sample-select").selectOption("speaker");
	await page.locator("#sample-add").click();
	await expect(page.locator("#model-select option")).toHaveCount(2, {
		timeout: 15000,
	});
	const pair = await download(page, "#save-project");
	expect(pair[7]).toBe(2);
	await page.locator("#undo").click();
	await expect(page.locator("#object-scope")).toBeHidden();
	expect((await download(page, "#save-project"))[7]).toBe(1);
	await page.locator("#project-file").setInputFiles({
		name: "two.web3d",
		mimeType: "application/octet-stream",
		buffer: pair,
	});
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"project",
	);
	expect((await download(page, "#save-project"))[7]).toBe(2);
});

test("model layout and adjustable lighting survive re-opening, history and standalone export", async ({
	page,
}) => {
	test.setTimeout(60000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const cube = await loadCube(page);
	await page.locator("#parts-panel summary").click();
	await expect(page.locator("#object-scope")).toBeHidden();
	await page.locator("#append-model").setInputFiles(cube);
	await page.locator("#edit-models").click();
	await expect(page.locator("#model-select")).toHaveValue("1");
	await page.locator("#model-ry").fill("35");
	await page.locator("#model-scale").fill("0.7");
	await page.locator("#model-visible").uncheck();
	await page.locator("#undo").click();
	await expect(page.locator("#model-visible")).toBeChecked();
	await page.locator("#light-direction summary").click();
	await page.locator("#lightAngle").fill("90");
	await page.locator("#lightHeight").fill("4.5");
	await page.locator("#shadow").fill("0.35");
	await page.locator("#exposure").fill("1.3");
	const check = async () => {
		await expect
			.poll(() =>
				page.evaluate(() => {
					const scene = window.modelScene;
					const light = scene.children.find((node) => node.isDirectionalLight);
					const plane = scene.children.find((node) => node.isMesh);
					const group = scene.getObjectByName("Added_model")?.parent?.parent;
					return {
						scale: group?.scale.x,
						yaw: Math.round((group?.rotation.y * 180) / Math.PI),
						key: light.position.toArray().map((n) => Math.round(n * 10) / 10),
						exposure: window.exposure,
						shadow: plane.material.uniforms.strength.value,
					};
				}),
			)
			.toEqual({
				scale: 0.7,
				yaw: 35,
				key: [5, 4.5, 4],
				exposure: 1.3,
				shadow: 0.35,
			});
	};
	await check();
	const saved = await download(page, "#save-project");
	await page.locator("#reset-lighting").click();
	await expect(page.locator("#exposure")).toHaveValue("1");
	await page.locator("#project-file").setInputFiles({
		name: "lights.web3d",
		mimeType: "application/octet-stream",
		buffer: saved,
	});
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"project",
	);
	await check();
	const settings = await openSite(page);
	expect(settings.layout).toEqual([{ id: 1, ry: 35, scale: 0.7 }]);
	await check();
	expect(errors).toEqual([]);
});

test("two local models keep separate edits and camera shots through history, project and ZIP", async ({
	page,
	isMobile,
}) => {
	test.setTimeout(90000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});
	const now = Date.now();
	await page.clock.install({ time: now });
	await page.emulateMedia({ reducedMotion: "no-preference" });
	const activate = (selector) => {
		const target = page.locator(selector);
		return isMobile ? target.tap() : target.press("Enter");
	};
	const cube = await loadCube(page);
	const ready = page.locator("body[data-ready]");
	await page.locator("#title").fill("Two cubes");
	await activate("#parts-panel summary");
	const options = page.locator("#part-select option");
	await page.locator("#part-color").fill("#235ea1");
	await page.locator("#part-roughness").press("End");
	const first = await cubes(page);
	expect(first).toMatchObject([{ color: "235ea1", roughness: 1 }]);

	// A hidden surface must not receive new hotspots.
	await page.locator("#part-visible").uncheck();
	expect(await cubes(page)).toMatchObject([{ visible: false }]);
	await activate("#add-hotspot");
	await page.locator("canvas").press("Enter");
	await expect(page.locator("#status")).toContainText("No surface");
	await page.keyboard.press("Escape");
	await activate("#undo");
	expect(await cubes(page)).toEqual(first);

	const pending = page.waitForEvent("filechooser");
	await activate("#append-button");
	await (await pending).setFiles(cube);
	await expect(options).toHaveCount(2);
	const pair = await cubes(page);
	expect(pair[0]).toMatchObject({ color: "235ea1", roughness: 1 });
	expect(pair[1].x).not.toBe(pair[0].x);
	expect(pair[1].color).not.toBe(pair[0].color);
	await activate("#undo");
	await expect(options).toHaveCount(1);
	expect(await cubes(page)).toEqual(first);
	// A failed append must preserve the working scene and the pending redo.
	await page.locator("#append-model").setInputFiles({
		...cube,
		buffer: cube.buffer.subarray(0, -1),
	});
	await expect(page.locator("#status[data-error]")).toHaveText(/\S/);
	expect(await cubes(page)).toEqual(first);
	await activate("#redo");
	await expect(options).toHaveCount(2);
	expect(await cubes(page)).toEqual(pair);

	await page.locator("#part-select").selectOption("1");
	const x = await page.locator("#part-x").boundingBox();
	const z = await page.locator("#part-z").boundingBox();
	expect(Math.abs(x.y - z.y)).toBeLessThan(1);
	await page.locator("#part-color").fill("#d48b21");
	await page.locator("#part-y").fill("0.25");
	await page.locator("#part-scale").fill("0.5");
	await page.locator("#part-scale").press("Tab");
	const edited = await cubes(page);
	expect(edited).toMatchObject([
		{ color: "235ea1", roughness: 1, scale: 1, y: 0 },
		{ color: "d48b21", scale: 0.5, y: 0.25 },
	]);
	await activate("#part-reset");
	expect(await cubes(page)).toEqual(pair);
	await activate("#undo");
	expect(await cubes(page)).toEqual(edited);

	await activate("#tour-panel summary");
	const shots = page.locator("#tour-shots [data-shot]");
	await activate("#tour-capture");
	await expect(page.locator("#tour-play")).toBeDisabled();
	await page.locator("#azimuth").fill("120");
	await activate("#tour-capture");
	await expect(shots).toHaveCount(2);
	await activate("#undo");
	await expect(shots).toHaveCount(1);
	await activate("#redo");
	await expect(shots).toHaveCount(2);
	await activate('#tour-shots [data-shot="1"]');
	const shotTitle = "Side · <b>замок</b>";
	await page.locator("#tour-label").fill(shotTitle);
	await page.locator("#tour-time").fill("1.6");
	await activate("#tour-replace");
	await expect(page.locator("#tour-label")).toHaveValue(shotTitle);
	await expect(page.locator("#tour-time")).toHaveValue("1.6");
	expect(
		await page
			.locator("aside")
			.evaluate((el) => el.scrollWidth <= el.clientWidth),
	).toBe(true);

	// Observe an actual intermediate camera pose without rendering the entire tour.
	async function preview(button) {
		await activate(button);
		await page.clock.runFor(256);
		const yaw = await page.evaluate(() => window.yaw);
		expect(yaw).toBeGreaterThan(25.01);
		expect(yaw).toBeLessThan(119.99);
	}
	await page.clock.pauseAt(now + 60000);
	await preview("#tour-play");
	await page.locator("#tour-play").focus();
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(page.locator("#tour-play")).toBeDisabled();
	await expect(shots.first()).toBeFocused();
	await activate('#tour-shots [data-shot="1"]');
	await expect(page.locator("#azimuth")).toHaveValue("120");
	await shots.last().press("ArrowLeft");
	await expect(shots.first()).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator("#azimuth")).toHaveValue("25");
	await page.clock.resume();

	const project = await download(page, "#save-project");
	await page.locator("#file").setInputFiles(cube);
	await expect(options).toHaveCount(1);
	await expect(shots).toHaveCount(0);
	await page.locator("#project-file").setInputFiles({
		name: "pair.web3d",
		mimeType: "application/octet-stream",
		buffer: project,
	});
	await expect(ready).toHaveAttribute("data-source", "project");
	await expect(page.locator("#undo")).toBeDisabled();
	await expect(page.locator("#title")).toHaveValue("Two cubes");
	await expect(shots).toHaveCount(2);
	expect(await cubes(page)).toEqual(edited);

	const settings = await openSite(page);
	expect(settings.parts).toMatchObject([
		{ id: 0, color: "#235ea1", roughness: 1 },
		{ id: 1, color: "#d48b21", y: 0.25, scale: 0.5 },
	]);
	expect(settings.tour).toMatchObject([
		{ azimuth: 25 },
		{ azimuth: 120, label: shotTitle, ms: 1600 },
	]);
	await expect(page.locator('#tour-step option[value="1"]')).toHaveText(
		shotTitle,
	);
	expect(await cubes(page)).toEqual(edited);
	await expect(page.locator("#play-tour")).toBeHidden();
	await page.locator("#tour-step").selectOption("1");
	await expect(page.locator("#angle")).toHaveValue("120");
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await expect(page.locator("#play-tour")).toBeVisible();
	await page.clock.pauseAt(now + 180000);
	await preview("#play-tour");
	await page.clock.fastForward(2000);
	await page.clock.runFor(32);
	expect(await page.evaluate(() => window.yaw)).toBeCloseTo(120);
	await expect(page.locator("#angle")).toHaveValue("120");
	expect(errors).toEqual([]);
});

test("Home and hotspots interrupt tours and adding a painted template preserves the first model’s tint", async ({
	page,
}) => {
	test.setTimeout(60000);
	const now = Date.now();
	await page.clock.install({ time: now });
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await loadCube(page);
	await page.locator("#add-hotspot").press("Enter");
	await page.locator("canvas").press("Enter");
	await page.keyboard.press("Escape");
	await page.locator("#tour-panel summary").click();
	await page.locator("#tour-capture").click();
	await page.locator("#azimuth").fill("120");
	await page.locator("#zoom").fill("1.85");
	await page.locator("#tour-capture").click();
	await page.locator("#scroll").check();
	// At the top of the page both controls should follow the first shot.
	await expect(page.locator("#azimuth")).toHaveValue("25");
	await expect(page.locator("#zoom")).toHaveValue("1.1");
	await page.locator("canvas").press("Home");
	await expect(page.locator("#scroll")).not.toBeChecked();
	await expect
		.poll(() =>
			page.evaluate(() => [Math.round(window.yaw), window.cameraZoom]),
		)
		.toEqual([25, 1.1]);

	await page.clock.pauseAt(now + 60000);
	await page.locator("#tour-play").press("Enter");
	await page.clock.runFor(96);
	await expect(page.locator("#tour-play")).toHaveAccessibleName("Stop tour");
	await page.locator(".hotspot").press("Enter");
	await page.clock.runFor(64);
	await expect(page.locator(".hotspot-card")).toBeVisible();
	await expect(page.locator("#tour-play")).toHaveAccessibleName("Play tour");
	await page.clock.resume();

	const colors = () =>
		page.evaluate(() =>
			["Cube", "PaintBody_Cabinet"].map((name) =>
				window.modelScene.getObjectByName(name)?.material.color.getHexString(),
			),
		);
	await page.locator("#color").fill("#992277");
	expect((await colors())[0]).toBe("992277");
	await page.locator("#parts-panel summary").click();
	await page.locator("#append-model").setInputFiles({
		name: "speaker.glb",
		mimeType: "model/gltf-binary",
		buffer: await readFile("models/templates/speaker.glb"),
	});
	await expect(page.locator("#part-select")).toHaveValue("1", {
		timeout: 15000,
	});
	expect(await colors()).toEqual(["992277", "992277"]);
	await page.locator("#part-color").fill("#edbe64");
	expect(await colors()).toEqual(["992277", "edbe64"]);
	await page.locator("#undo").click();
	expect(await colors()).toEqual(["992277", "992277"]);
});
