const { readFile } = require("node:fs/promises");
const { test, expect } = require("@playwright/test");

async function download(page, button, extension) {
	const pending = page.waitForEvent("download");
	await page.locator(button).click();
	const file = await pending;
	expect(file.suggestedFilename()).toMatch(extension);
	return readFile(await file.path());
}

// Pass in-memory bytes to WebKit on Windows, where path-backed files can expire.
async function openProject(page, buffer) {
	const pending = page.waitForEvent("filechooser");
	await page.getByRole("button", { name: "Open project" }).click();
	await (await pending).setFiles({
		name: "draft.web3d",
		mimeType: "application/octet-stream",
		buffer,
	});
}

async function observeScene(page) {
	await page.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
			if (detail.isScene) window.modelScene ??= detail;
		});
	});
}

function finish(page) {
	return page.evaluate(() => {
		const material = (name) => window.modelScene.getObjectByName(name).material;
		const body = material("PaintBody_Cabinet");
		return {
			body: body.uuid,
			woofer: material("Copper_Woofer").uuid,
			physical:
				body.isMeshPhysicalMaterial && Object.hasOwn(body.defines, "PHYSICAL"),
			clearcoat: body.clearcoat,
			clearcoatRoughness: body.clearcoatRoughness,
		};
	});
}

test("a project opens in a new tab and exports its model, clearcoat and hotspots after a failed open", async ({
	page,
	context,
}) => {
	test.setTimeout(90000);
	await page.goto("studio/?model=speaker");
	await expect(page.locator("body[data-ready]")).toHaveAttribute(
		"data-source",
		"speaker",
		{ timeout: 15000 },
	);
	const title = "Медь & графит";
	const caption = "Copper cone";
	await page.locator("#title").fill(title);
	await page.locator("#hotspot-title").fill(caption);
	await page.locator("#clearcoat").press("End");
	await page.locator("#clearcoatRoughness").press("Home");
	await page.locator("canvas").press("ArrowRight");
	await page.locator("#rim").click();
	const project = await download(page, "#save-project", /\.web3d$/);
	const tab = await context.newPage();
	await observeScene(tab);
	const errors = [];
	tab.on("pageerror", (error) => errors.push(error.message));
	tab.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});
	await tab.goto("studio/");
	const ready = tab.locator("body[data-ready]");
	await expect(ready).toBeVisible({ timeout: 15000 });
	await tab.locator("#title").fill("Discarded view");
	await expect(tab.locator("#undo")).toBeEnabled();
	await openProject(tab, project);
	await expect(ready).toHaveAttribute("data-source", "project", {
		timeout: 15000,
	});
	await expect(tab.locator("#title")).toHaveValue(title);
	await expect(tab.locator("#hotspot-title")).toHaveValue(caption);
	await expect(tab.locator(".hotspot")).toHaveCount(2);
	await expect(tab.locator("#azimuth")).toHaveValue("-20");
	await expect(tab.locator("#rim")).toHaveAttribute("aria-pressed", "true");
	await expect(tab.locator("#undo")).toBeDisabled();
	await expect(tab.locator("#redo")).toBeDisabled();
	const coating = { clearcoat: 1, clearcoatRoughness: 0 };
	expect(await finish(tab)).toMatchObject({ ...coating, physical: true });

	await tab.locator("#matte").click();
	const draft = await finish(tab);
	expect(draft.clearcoat).toBe(0);
	await openProject(tab, project.subarray(0, -1));
	await expect(tab.locator("#status[data-error]")).toHaveText(/\S/);
	await expect(ready).toHaveAttribute("data-source", "project");
	await expect(tab.locator("#title")).toHaveValue(title);
	await expect(tab.locator("#hotspot-title")).toHaveValue(caption);
	expect(await finish(tab)).toEqual(draft);
	await tab.locator("#undo").click();
	expect(await finish(tab)).toMatchObject(coating);
	await tab.locator("#redo").click();
	await tab.locator("#reset").click();
	await expect(tab.locator("#clearcoat")).toHaveValue("1");
	await expect(tab.locator("#clearcoatRoughness")).toHaveValue("0");

	const { unzipSync } = await import("three/addons/libs/fflate.module.js");
	const files = unzipSync(await download(tab, "#export", /\.zip$/));
	const model = await readFile("models/templates/speaker.glb");
	expect(Buffer.from(files["model.glb"]).equals(model)).toBe(true);
	expect(files["project.mjs"]).toBeUndefined();
	const settings = JSON.parse(Buffer.from(files["settings.json"]).toString());
	expect(settings).toMatchObject({
		...coating,
		tint: true,
		azimuth: -20,
		lightPreset: 2,
	});
	expect(settings.hotspots[0].title).toBe(caption);
	await tab.route("https://test.invalid/**", (route) => {
		const name =
			new URL(route.request().url()).pathname.slice(1) || "index.html";
		if (!Object.hasOwn(files, name)) return route.abort();
		const type = {
			html: "text/html; charset=utf-8",
			css: "text/css",
			js: "text/javascript",
			mjs: "text/javascript",
			glb: "model/gltf-binary",
			json: "application/json",
		};
		return route.fulfill({
			body: Buffer.from(files[name]),
			contentType: type[name.split(".").at(-1)],
		});
	});
	await tab.goto("https://test.invalid/");
	await expect(ready).toBeVisible({ timeout: 15000 });
	await expect(tab.locator("h1")).toHaveText(title);
	expect(await finish(tab)).toMatchObject({ ...coating, physical: true });
	expect(errors).toEqual([]);
});

test("undo and redo restore materials, text edits and hotspots and discard obsolete redo steps", async ({
	page,
	isMobile,
}) => {
	await observeScene(page);
	await page.goto("studio/?model=speaker");
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	const undo = page.getByRole("button", { name: "Undo" });
	const redo = page.getByRole("button", { name: "Redo" });
	const activate = (button) => (isMobile ? button.tap() : button.click());
	const canvas = page.locator("canvas");
	const title = page.locator("#title");
	const originalTitle = await title.inputValue();
	const original = await finish(page);
	await expect(undo).toBeDisabled();
	await expect(redo).toBeDisabled();
	await title.press("End");
	await title.pressSequentially(" v2");
	await activate(undo);
	await expect(title).toHaveValue(originalTitle);
	await expect(undo).toBeDisabled();
	await activate(redo);
	await expect(title).toHaveValue(`${originalTitle} v2`);

	await page.getByRole("slider", { name: "Clearcoat" }).press("End");
	await expect(page.locator("#tint")).toBeChecked();
	const coated = await finish(page);
	expect(coated).toMatchObject({
		physical: true,
		clearcoat: 1,
		clearcoatRoughness: 0.15,
		woofer: original.woofer,
	});
	await canvas.press("ControlOrMeta+z");
	await expect(page.locator("#tint")).not.toBeChecked();
	expect(await finish(page)).toEqual(original);
	await canvas.press("ControlOrMeta+Shift+z");
	expect(await finish(page)).toEqual(coated);
	await activate(undo);
	await page.locator("#hotspot-select").selectOption("1");
	await page.locator("#delete-hotspot").click();
	await expect(redo).toBeDisabled();
	await expect(page.locator(".hotspot")).toHaveCount(1);
	await activate(undo);
	await expect(page.locator(".hotspot")).toHaveCount(2);
	await expect(page.locator("#hotspot-title")).toHaveValue("Tweeter");
	await activate(redo);
	await expect(page.locator(".hotspot")).toHaveCount(1);
});

test("opening an animated project honors reduced motion and preserves clip and speed", async ({
	page,
}) => {
	const now = Date.now();
	await page.clock.install({ time: now });
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("studio/?model=rotor");
	const ready = page.locator("body[data-ready]");
	await expect(ready).toHaveAttribute("data-source", "rotor", {
		timeout: 15000,
	});
	await page.locator("#clip").selectOption("1");
	await page.locator("#speed").selectOption("2");
	const play = page.locator("#play");
	// Save a playing clip without drawing continuously during the download.
	await page.clock.pauseAt(now + 60000);
	await play.press("Enter");
	await page.clock.runFor(80);
	await expect(play).toHaveAccessibleName("Pause");
	const project = await download(page, "#save-project", /\.web3d$/);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(play).toHaveAccessibleName("Play");
	await page.clock.resume();
	await openProject(page, project);
	await expect(ready).toHaveAttribute("data-source", "project", {
		timeout: 15000,
	});
	await expect(page.locator("#clip")).toHaveValue("1");
	await expect(page.locator("#speed")).toHaveValue("2");
	await expect(play).toHaveAccessibleName("Play");
	await play.press("Enter");
	await expect(play).toHaveAccessibleName("Pause");
});

test("restoring a playing project respects new motion preferences and custom settings", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("studio/");
	const ready = page.locator("body[data-ready]");
	await expect(ready).toBeVisible({ timeout: 15000 });
	await page.evaluate(async () => {
		const { encodeProject } = await import("./project.mjs");
		const { DEFAULTS } = await import("./engine.mjs");
		const buffer = await (await fetch("../fixtures/rotor.glb")).arrayBuffer();
		const file = encodeProject({
			buffer,
			title: "Custom",
			settings: {
				...DEFAULTS,
				playing: true,
				speed: 1.25,
				rimColor: "#118833",
			},
			hotspots: [],
		});
		const input = document.querySelector("#project-file");
		const data = new DataTransfer();
		data.items.add(new File([file], "custom.web3d"));
		input.files = data.files;
		input.dispatchEvent(new Event("change"));
	});
	await expect(ready).toHaveAttribute("data-source", "project", {
		timeout: 15000,
	});
	const play = page.locator("#play");
	await expect(play).toHaveAccessibleName("Pause");
	await expect(page.locator("#speed")).toHaveValue("1.25");
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(play).toHaveAccessibleName("Play");
	await page.locator("#undo").click();
	await expect(play).toHaveAccessibleName("Play");
	await page.locator("#reset").click();
	await expect(play).toHaveAccessibleName("Play");
	const { unzipSync } = await import("three/addons/libs/fflate.module.js");
	const files = unzipSync(await download(page, "#export", /\.zip$/));
	const settings = JSON.parse(Buffer.from(files["settings.json"]).toString());
	expect(settings).toMatchObject({
		speed: 1.25,
		playing: false,
		rimColor: "#118833",
	});
});

test("Studio rejects invalid clearcoat settings during export", async ({
	page,
}) => {
	await page.goto("studio/");
	await page.evaluate(async () => {
		const { downloadSite } = await import("./export.mjs");
		const cube = await (await fetch("../fixtures/cube.glb")).arrayBuffer();
		for (const key of ["clearcoat", "clearcoatRoughness"]) {
			for (const value of [-0.01, 1.01, "1", true, null, NaN, Infinity]) {
				try {
					await downloadSite(cube, { [key]: value }, "Test");
				} catch (error) {
					if (!error.message.includes("Invalid clearcoat settings"))
						throw error;
					continue;
				}
				throw new Error(`Accepted ${key} = ${value}`);
			}
		}
	});
});
