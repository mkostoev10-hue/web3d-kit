// Package only the trusted, allowlisted player modules. These modules normally
// import siblings by URL. A data URL has no directory, so give them map keys.
const decoder = new TextDecoder();
function moduleName(path) {
	if (path === "vendor/three.module.js") return "three";
	return path.startsWith("vendor/")
		? `three/addons/${path.slice(7)}`
		: `web3d/${path}`;
}
function moduleSource(path, bytes, files) {
	return decoder
		.decode(bytes)
		.replace(
			/(\bfrom\s+|\bimport\(\s*)(["'])(\.\.?\/[^"']+)\2/g,
			(_, prefix, quote, request) => {
				const target = new URL(request, `file:///${path}`).pathname.slice(1);
				if (!Object.hasOwn(files, target))
					throw new Error("Missing offline module.");
				return prefix + quote + moduleName(target) + quote;
			},
		);
}

function inline(type, contents) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(new Error("Could not encode offline page."));
		reader.onload = () => resolve(reader.result);
		reader.readAsDataURL(new Blob([contents], { type }));
	});
}

export async function offlinePage(files) {
	const imports = {};
	const assets = [];
	let html = decoder.decode(files["index.html"]);
	for (const [path, bytes] of Object.entries(files)) {
		if (path.endsWith(".js") || path.endsWith(".mjs")) {
			const source = moduleSource(path, bytes, files);
			imports[moduleName(path)] = await inline("text/javascript", source);
		} else if (path.endsWith(".css") || path === "poster.jpg") {
			const url = await inline(
				path.endsWith(".css") ? "text/css" : "image/jpeg",
				bytes,
			);
			const attr =
				path === "poster.jpg"
					? '<img id="poster" src='
					: '<link rel="stylesheet" href=';
			const tag = `${attr}"./${path}"`;
			if (!html.includes(tag)) throw new Error("Offline resource missing.");
			html = html.replace(tag, () => attr + JSON.stringify(url));
		} else if (["settings.json", "maps.bin", "model.glb"].includes(path)) {
			// No user text, model or image bytes enter executable JavaScript.
			const data = await inline("application/octet-stream", bytes);
			assets.push(
				`<script type="application/octet-stream" id="embedded-${path}">${data}</script>`,
			);
		}
	}

	const entry = imports["web3d/player.mjs"];
	delete imports["web3d/player.mjs"];
	const nonce = btoa(
		String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))),
	);
	const csp = `default-src 'none'; base-uri 'none'; form-action 'none'; img-src data: blob:; connect-src data: blob:; style-src data:; script-src data: 'nonce-${nonce}'`;
	const head = `<meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="robots" content="noindex">`;
	const scripts = `<script type="importmap" nonce="${nonce}">${JSON.stringify({ imports })}</script>\n  <script type="module" src="${entry}"></script>`;
	const notices = ["LICENSE", "THIRD_PARTY.md"]
		.map((key) => decoder.decode(files[key]))
		.join("\n\n")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;");
	const marker =
		/<script type="importmap">[^<]*<\/script>\s*<script type="module" src="\.\/player\.mjs"><\/script>/;
	if (
		!entry ||
		!marker.test(html) ||
		!html.includes('<meta charset="utf-8">') ||
		!html.includes("</body>")
	)
		throw new Error("Offline template incomplete.");
	html = html
		.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  ${head}`)
		.replace(marker, () => scripts)
		.replace(
			"</body>",
			() =>
				`${assets.join("\n")}\n<template id="web3d-notices"><pre>${notices}</pre></template>\n</body>`,
		);
	return new Blob([html], { type: "text/html;charset=utf-8" });
}
