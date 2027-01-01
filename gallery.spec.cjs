const { test, expect } = require("@playwright/test");

const models = {
	watch: "#explode",
	car: 'button[data-color="#184d43"]',
	house: 'button[data-angle="90"]',
	sneaker: 'button[data-material="matte"]',
	headphones: "#spin",
	turntable: "#explode",
	speaker: 'button[data-material="chrome"]',
	phone: "#scroll",
};

test("all eight products load under the project path and open in Studio", async ({
	page,
	baseURL,
}) => {
	test.setTimeout(90000);
	const errors = [];
	const modelsLoaded = new Set();
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	const localBlob = `blob:${new URL(baseURL).origin}/`;
	page.on("response", (r) => {
		// Embedded textures can be decoded from temporary same-origin blob URLs.
		if (
			!r.ok() ||
			!(r.url().startsWith(baseURL) || r.url().startsWith(localBlob))
		)
			errors.push(r.url());
		if (r.url().endsWith(".glb")) modelsLoaded.add(r.url());
	});
	await page.goto("gallery/");
	await expect(page.locator("#templates a")).toHaveCount(
		Object.keys(models).length,
	);
	const titles = new Set();
	const edit = page.locator("#edit");
	for (const [id, selector] of Object.entries(models)) {
		const link = page.locator(`a[href="?model=${id}"]`);
		if (id !== "watch") await link.click();
		await expect(link).toHaveAttribute("aria-current", "page");
		await expect(edit).toHaveAttribute("href", `../studio/?model=${id}`);
		await expect(page.locator("body[data-ready]")).toBeVisible({
			timeout: 15000,
		});
		await expect(page.locator("canvas")).toBeVisible();
		await expect(page.locator("#reset")).toBeEnabled();
		await expect(page.locator("#download")).toHaveAttribute(
			"href",
			`../models/templates/${id}.glb`,
		);
		await expect
			.poll(() => link.locator("img").evaluate((img) => img.naturalWidth))
			.toBeGreaterThan(0);
		await expect(page.locator("h1")).toHaveText(/\S/);
		titles.add(await page.locator("h1").innerText());
		expect(modelsLoaded.has(`${baseURL}models/templates/${id}.glb`)).toBe(true);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBe(true);
		const control = page.locator(selector);
		if (id === "watch" || id === "turntable") {
			const before = await page.locator("canvas").screenshot();
			await control.press("End");
			await expect(control).toHaveValue("100");
			await expect
				.poll(
					async () =>
						!(await page.locator("canvas").screenshot()).equals(before),
				)
				.toBe(true);
			await page.locator("#reset").click();
			await expect(control).toHaveValue("0");
		} else {
			await control.click();
			await expect(control).toHaveAttribute("aria-pressed", "true");
			await page.locator("#reset").click();
			await expect(control).toHaveAttribute("aria-pressed", "false");
		}
	}
	expect(titles.size).toBe(Object.keys(models).length);
	modelsLoaded.clear();
	await edit.click();
	await expect(page).toHaveURL(`${baseURL}studio/?model=phone`);
	await expect(page.locator("body[data-ready]")).toBeVisible({
		timeout: 15000,
	});
	expect([...modelsLoaded]).toEqual([`${baseURL}models/templates/phone.glb`]);
	const canvas = page.locator("canvas");
	const angle = page.locator("#azimuth");
	const preset = await angle.inputValue();
	await canvas.press("ArrowLeft");
	await expect(angle).not.toHaveValue(preset);
	await canvas.press("Home");
	await expect(angle).toHaveValue(preset);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.locator("#scroll").check({ force: true });
	await expect(page.locator("#hint")).toHaveText("Drag to orbit");
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await expect(page.locator("#hint")).toHaveText("Scroll to orbit");
	expect(errors).toEqual([]);
});

test("gallery keeps a real poster and Studio link when WebGL is unavailable", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, ...args) {
			return type === "webgl2" ? null : get.call(this, type, ...args);
		};
	});
	await page.goto("gallery/?model=car");
	await expect(page.locator("#status")).toContainText("3D unavailable");
	const poster = page.locator("#poster");
	await expect(poster).toBeVisible();
	await expect
		.poll(() => poster.evaluate((img) => img.naturalWidth))
		.toBeGreaterThan(0);
	await expect(page.locator("canvas")).toBeHidden();
	await expect(page.locator("#edit")).toHaveAttribute(
		"href",
		"../studio/?model=car",
	);
});
