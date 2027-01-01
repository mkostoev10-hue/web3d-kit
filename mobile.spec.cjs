const { test, expect } = require("@playwright/test");

// A real touch sequence lets Chromium decide when to cancel pointer input.
test("vertical swipes preserve orbit and rotating a phone preserves the chapter", async ({
	page,
}) => {
	// Count real WebGL frames, including redraws with an unchanged camera.
	await page.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
			if (detail.isWebGLRenderer) window.kinoRenderer = detail;
		});
	});
	const frame = () =>
		page.evaluate(() => window.kinoRenderer.info.render.frame);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("./");
	await expect(page.locator("[data-ready]")).toBeVisible({ timeout: 15000 });
	const canvas = page.locator("canvas");
	const initial = await canvas.screenshot();
	const initialFrame = await frame();
	const cdp = await page.context().newCDPSession(page);
	const touch = (type, y) =>
		cdp.send("Input.dispatchTouchEvent", {
			type,
			touchPoints: type === "touchEnd" ? [] : [{ x: 170, y }],
		});
	await touch("touchStart", 400);
	for (let i = 1; i <= 5; i++) await touch("touchMove", 400 - i * 20);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
	await expect(page.locator("h1")).toHaveText("Kino 35");
	expect((await canvas.screenshot()).equals(initial)).toBe(true);
	expect(await frame()).toBe(initialFrame);
	await touch("touchEnd");
	await page.locator('nav [href="#lens"]').tap();
	await expect(page.locator("h1")).toHaveText("35 mm");
	await expect.poll(frame).toBeGreaterThan(initialFrame);
	await page.setViewportSize({ width: 568, height: 320 });
	await expect(page.locator(".tools")).toBeInViewport({ ratio: 1 });
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(320);
	await expect(page.locator("h1")).toHaveText("35 mm");
	await page.locator('nav [href="#assembly"]').tap();
	await expect(page.locator("h1")).toHaveText("Inside");
	await page.setViewportSize({ width: 390, height: 844 });
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(1688);
	await expect(page.locator("h1")).toHaveText("Inside");
});

test.describe("high-density touch screen", () => {
	test.use({ deviceScaleFactor: 3 });

	test("orbit renders fewer pixels and restores full detail at rest", async ({
		page,
	}) => {
		const now = Date.now();
		await page.clock.install({ time: now });
		await page.emulateMedia({ reducedMotion: "no-preference" });
		await page.goto("gallery/?model=headphones");
		await expect(page.locator("body[data-ready]")).toBeVisible({
			timeout: 15000,
		});
		const canvas = page.locator("canvas");
		await expect(canvas).toBeInViewport();
		const width = () => canvas.evaluate((el) => el.width);
		const full = await canvas.evaluate((el) => el.clientWidth * 2);
		await expect.poll(width).toBe(full);
		const spin = page.locator("#spin");
		// Sample the backing buffer after the requested render, not mid-transition.
		await page.clock.pauseAt(now + 60000);
		await spin.tap();
		await expect(spin).toHaveAttribute("aria-pressed", "true");
		await page.clock.runFor(64);
		await expect.poll(width).toBeLessThan(full);
		await spin.tap();
		await expect(spin).toHaveAttribute("aria-pressed", "false");
		await page.clock.runFor(64);
		await expect.poll(width).toBe(full);
		await page.clock.resume();

		const bounds = await canvas.boundingBox();
		const y = bounds.y + bounds.height / 2;
		const x = bounds.x + bounds.width / 2;
		const cdp = await page.context().newCDPSession(page);
		const touch = (type, dx = 0) =>
			cdp.send("Input.dispatchTouchEvent", {
				type,
				touchPoints: type === "touchEnd" ? [] : [{ x: x + dx, y }],
			});
		await touch("touchStart");
		await touch("touchMove", 48);
		await expect.poll(width).toBeLessThan(full);
		// Losing a second finger's implicit capture must not end the main drag.
		const angle = page.locator("#orbit");
		const dragged = await angle.inputValue();
		await canvas.dispatchEvent("lostpointercapture", {
			pointerId: 901,
			pointerType: "touch",
			isPrimary: false,
		});
		await touch("touchMove", 72);
		await expect(angle).not.toHaveValue(dragged);
		expect(await width()).toBeLessThan(full);
		await touch("touchEnd");
		await expect.poll(width).toBe(full);
	});
});
