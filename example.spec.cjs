const { test, expect } = require("@playwright/test");
test("minimal Blender example renders and responds to a keyboard", async ({
	page,
}) => {
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (msg) => {
		if (msg.type() === "error") errors.push(msg.text());
	});
	await page.goto("example/");
	await expect(page).toHaveTitle("Minimal GLB viewer · Web3D Kit");
	const input = page.getByRole("slider");
	await expect(input).toBeEnabled({ timeout: 15000 });
	const model = page.locator("canvas");
	const before = await model.screenshot();
	await input.press("End");
	await expect(page.locator("output")).toHaveText("360°");
	expect((await model.screenshot()).equals(before)).toBe(false);
	expect(errors).toEqual([]);
});

test("Rotor plays the GLB clips with a fixed camera and stops drawing on pause", async ({
	page,
}) => {
	test.setTimeout(60000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (msg) => {
		if (msg.type() === "error") errors.push(msg.text());
	});
	// Observe actual renders and node transforms through Three's devtools hook.
	await page.addInitScript(() => {
		window.__THREE_DEVTOOLS__ = new EventTarget();
		window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
			if (!detail.isScene || window.scene) return;
			window.scene = detail;
			window.draws = 0;
			detail.onBeforeRender = (_, _scene, camera) => {
				window.draws++;
				window.view = camera.matrixWorld.toArray();
			};
		});
	});
	const pose = () =>
		page.evaluate(() => ({
			angle: window.scene.getObjectByName("Impeller").rotation.z,
			extension: window.scene.getObjectByName("Hub").position.z,
			view: window.view,
			draws: window.draws,
		}));

	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
	await page.goto("example/?animated=1");
	await expect(page).toHaveTitle("Rotor · Animated GLB viewer · Web3D Kit");
	const play = page.getByRole("button", { name: "Play" });
	const pause = page.getByRole("button", { name: "Pause" });
	const clip = page.getByRole("combobox", { name: "Clip" });
	const speed = page.getByRole("combobox", { name: "Speed" });
	await expect(play).toBeEnabled({ timeout: 15000 });
	await expect(clip).toHaveValue("Orbit");
	await expect(speed).toHaveValue("1");
	await expect(
		page.getByRole("link", { name: "Open in Studio" }),
	).toHaveAttribute("href", "../studio/?model=rotor");
	const initial = await pose();
	await page.clock.runFor(128);
	expect(await pose()).toEqual(initial);

	await play.press("Space");
	await page.clock.runFor(64);
	await pause.press("Enter");
	const frozen = await pose();
	expect(frozen.angle).not.toEqual(initial.angle);
	expect(frozen.view).toEqual(initial.view);
	expect(frozen.draws).toBeGreaterThan(initial.draws);
	await page.clock.runFor(128);
	expect(await pose()).toEqual(frozen);

	await clip.selectOption("Pulse");
	await clip.selectOption("Orbit");
	await speed.selectOption("2");
	// Firefox may coalesce two preference changes within a single browser
	// refresh. The paused animation clock does not advance native media events.
	await page.evaluate(() => {
		const motion = matchMedia("(prefers-reduced-motion: reduce)");
		window.motionEnabled = new Promise((resolve) => {
			motion.addEventListener("change", (event) => resolve(!event.matches), {
				once: true,
			});
		});
	});
	await page.emulateMedia({ reducedMotion: "no-preference" });
	expect(await page.evaluate(() => window.motionEnabled)).toBe(true);
	await play.press("Enter");
	await page.clock.runFor(64);
	expect((await pose()).angle).toBeCloseTo(2 * frozen.angle, 2);
	await clip.selectOption("Pulse");
	await page.clock.runFor(64);
	expect((await pose()).extension).toBeGreaterThan(initial.extension);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(play).toBeEnabled();
	const reduced = await pose();
	await page.clock.runFor(128);
	expect(await pose()).toEqual(reduced);

	await play.press("Space");
	const canvas = page.locator("canvas");
	await canvas.evaluate((el) =>
		el.dispatchEvent(new Event("webglcontextlost", { cancelable: true })),
	);
	await expect(play).toBeDisabled();
	await expect(clip).toBeDisabled();
	await expect(page.locator("#status")).toContainText("paused");
	await canvas.evaluate((el) =>
		el.dispatchEvent(new Event("webglcontextrestored")),
	);
	await expect(play).toBeEnabled();
	await expect(page.locator("#status")).toBeEmpty();
	const restored = await pose();
	expect(restored.extension).toBe(reduced.extension);
	expect(restored.draws).toBeGreaterThan(reduced.draws);
	await page.clock.runFor(128);
	expect(await pose()).toEqual(restored);
	expect(errors).toEqual([]);
});

test("Rotor keeps navigation available without WebGL", async ({ page }) => {
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, ...args) {
			return type === "webgl2" ? null : get.call(this, type, ...args);
		};
	});
	await page.goto("example/?animated=1");
	await expect(page.locator("#status")).toContainText("needs WebGL");
	await expect(page.getByRole("button", { name: "Play" })).toBeDisabled();
	await page.getByRole("link", { name: "Back to cube" }).press("Enter");
	await expect(
		page.getByRole("link", { name: "Animated example" }),
	).toHaveAttribute("href", "./?animated=1");
});
