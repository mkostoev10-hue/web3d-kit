const { test, expect } = require("@playwright/test");

test("tour, materials, orbit, zoom, keyboard and guide work under a project path", async ({
	page,
	baseURL,
	isMobile,
}) => {
	// Software WebGL can be slow when several browser screenshots are compared.
	test.setTimeout(60000);
	const errors = [];
	page.on("console", (msg) => {
		if (msg.type() === "error") errors.push(msg.text());
	});
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("requestfailed", (req) => errors.push(req.url()));
	page.on("response", (res) => {
		if (res.status() >= 400 || !res.url().startsWith(baseURL))
			errors.push(res.url());
	});
	await page.goto("./");
	await expect(page).toHaveTitle(/Kino 35.*Web3D Kit/);
	await expect(page.locator("[data-ready]")).toBeVisible({ timeout: 15000 });
	const model = page.locator("canvas");
	const button = (name) => page.getByRole("button", { name, exact: true });
	const box = await model.boundingBox();
	// Exclude hover states on controls that overlap the canvas edge.
	const frame = async () => {
		await page.evaluate(
			() =>
				new Promise((done) =>
					requestAnimationFrame(() => requestAnimationFrame(done)),
				),
		);
		return page.screenshot({
			// Isolate the model from one-level color shifts in Chromium's CSS backdrop.
			style: "canvas { background: white; }",
			clip: {
				x: box.x + box.width * 0.1,
				y: box.y + box.height * 0.1,
				width: box.width * 0.8,
				height: box.height * 0.78,
			},
		});
	};
	const original = await frame();
	expect(original.length).toBeGreaterThan(10000);
	const select = button("Tangerine");
	if (isMobile) await select.tap();
	else await select.click();
	await expect(select).toHaveAttribute("aria-pressed", "true");
	await expect(button("Silver")).toHaveAttribute("aria-pressed", "false");
	const changed = await frame();
	expect(changed.equals(original)).toBe(false);
	await model.focus();
	await page.keyboard.press("ArrowLeft");
	expect((await frame()).equals(changed)).toBe(false);
	await page.keyboard.press("Home");
	await model.blur();
	expect((await frame()).equals(changed)).toBe(true);
	await button("Zoom in").click();
	const close = await frame();
	expect(close.equals(changed)).toBe(false);

	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.52, {
		steps: 4,
	});
	await page.mouse.up();
	expect((await frame()).equals(close)).toBe(false);
	await button("Reset view").click();
	expect((await frame()).equals(changed)).toBe(true);
	await page.locator(".next").click();
	await expect(page.locator("h1")).toHaveText("35 mm");
	await expect(page.locator('a[aria-current="step"]')).toHaveText("Lens");
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.getByRole("link", { name: "Assembly", exact: true }).click();
	await expect(page.locator("h1")).toHaveText("Inside");
	await expect(select).toHaveAttribute("aria-pressed", "true");
	await expect
		.poll(() =>
			page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
		)
		.toBeTruthy();
	await expect(page.locator(".next")).toBeInViewport({ ratio: 0.95 });
	await page.locator(".next").click();
	await expect(page.locator("h1")).toHaveText("Kino 35");
	const guide = button("Scene guide");
	await guide.focus();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog")).toBeVisible();
	await expect(
		page.getByRole("dialog").locator('a[href="./learn/"]'),
	).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(guide).toBeFocused();
	expect(errors).toEqual([]);
});

test("no WebGL shows a real still and removes unusable controls", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, ...args) {
			return type === "webgl2" ? null : get.call(this, type, ...args);
		};
	});
	await page.goto("./");
	await expect(page.getByRole("status")).toContainText("3D unavailable");
	const poster = page.locator(".poster");
	await expect(poster).toBeVisible();
	expect(await poster.evaluate((img) => img.naturalWidth)).toBeGreaterThan(500);
	await expect(page.locator(".tools")).toBeHidden();
	await expect(page.locator(".finishes")).toBeHidden();
	await expect(page.locator("canvas")).toBeHidden();
});
