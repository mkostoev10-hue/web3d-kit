const { expect, test } = require("@playwright/test");

test("guide chapters, images and links work under the project path", async ({
	page,
	baseURL,
}) => {
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});
	page.on("response", (response) => {
		if (!response.ok() || !response.url().startsWith(baseURL))
			errors.push(response.url());
	});

	const chapters = [
		["Get started", "learn/"],
		["Export", "learn/export/"],
		["Integrations", "learn/integrations/"],
	];
	const titles = new Set();
	const targets = new Set();
	const links = new Set();
	await page.goto("learn/");
	for (const [name, path] of chapters) {
		const chapter = page
			.getByRole("navigation", { name: "Documentation" })
			.getByRole("link", { name });
		if (path !== "learn/") await chapter.click();
		await expect(page).toHaveURL(baseURL + path);
		await expect(chapter).toHaveAttribute("aria-current", "page");
		await expect(page).toHaveTitle(/\S.* \| Web3D Kit$/);
		titles.add(await page.title());
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await expect
			.poll(() => page.locator("main img").evaluate((img) => img.naturalWidth))
			.toBeGreaterThan(0);
		for (const id of await page
			.locator("[id]")
			.evaluateAll((nodes) => nodes.map((node) => node.id))) {
			targets.add(`${page.url()}#${id}`);
		}
		for (const href of await page
			.locator("a")
			.evaluateAll((nodes) => nodes.map((node) => node.href))) {
			if (href.startsWith("https://github.com/mkostoev10-hue/web3d-kit"))
				continue;
			expect(href.startsWith(baseURL), href).toBe(true);
			links.add(href);
		}
		for (const summary of await page.locator("summary").all())
			await summary.press("Enter");
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBe(true);
	}
	expect(titles.size).toBe(chapters.length);
	for (const href of links) {
		if (href.includes("#")) expect(targets.has(href), href).toBe(true);
		else expect((await page.request.get(href)).ok(), href).toBe(true);
	}
	expect(errors).toEqual([]);
});

test("read the guide by keyboard with reduced motion", async ({
	page,
	baseURL,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("learn/");
	await page.keyboard.press("Tab");
	const skip = page.getByRole("link", { name: "Skip to instructions" });
	await expect(skip).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("article")).toBeFocused();
	await page.getByRole("link", { name: "Import limits" }).press("Enter");
	await expect(page).toHaveURL(`${baseURL}learn/#imports`);
	const summary = page.locator("#imports summary");
	await summary.press("Enter");
	await expect(page.getByText(/32 MiB per file/)).toBeVisible();
	await summary.press("Space");
	await expect(page.getByText(/32 MiB per file/)).toBeHidden();
	await page
		.getByRole("link", { name: "Export and host your page" })
		.press("Enter");
	await expect(page).toHaveURL(`${baseURL}learn/export/`);
	await page
		.getByRole("link", { name: "Use Blender, React or Next.js" })
		.press("Enter");
	await expect(page).toHaveURL(`${baseURL}learn/integrations/`);
	await page.getByRole("link", { name: "Get started" }).press("Enter");
	await expect(page).toHaveURL(`${baseURL}learn/`);
	await page
		.getByRole("link", { name: "Edit the watch in Studio" })
		.press("Enter");
	await expect(page).toHaveURL(`${baseURL}studio/?model=watch`);
});
