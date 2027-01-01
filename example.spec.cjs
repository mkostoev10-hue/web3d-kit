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
