import { readFile, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = await realpath(
	fileURLToPath(new URL("../dist/", import.meta.url)),
);
const types = {
	".html": "text/html; charset=utf-8",
	".css": "text/css",
	".js": "text/javascript",
	".mjs": "text/javascript",
	".json": "application/json",
	".glb": "model/gltf-binary",
	".svg": "image/svg+xml",
	".webp": "image/webp",
	".jpg": "image/jpeg",
	".md": "text/plain; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
};
const base = "/web3d-starter/";
const port = Number(process.env.PORT || 4173);
createServer(async (request, response) => {
	try {
		const { pathname } = new URL(request.url, "http://127.0.0.1");
		if (pathname === "/")
			return response.writeHead(302, { Location: base }).end();
		if (!pathname.startsWith(base)) return response.writeHead(404).end();
		const relative = decodeURIComponent(pathname.slice(base.length));
		if (
			relative.includes("\\") ||
			relative.includes(":") ||
			relative.split("/").includes("..") ||
			relative.startsWith("/")
		)
			return response.writeHead(404).end();
		const file = await realpath(
			resolve(
				root,
				!relative || relative.endsWith("/")
					? `${relative}index.html`
					: relative,
			),
		);
		if (!file.startsWith(root + sep)) return response.writeHead(404).end();
		const data = await readFile(file);
		response
			.writeHead(200, {
				"Content-Type": types[extname(file)] || "text/plain; charset=utf-8",
				"X-Content-Type-Options": "nosniff",
				"Cache-Control": "no-store",
			})
			.end(data);
	} catch {
		response.writeHead(404).end();
	}
}).listen(port, "127.0.0.1", () =>
	console.log(`http://127.0.0.1:${port}${base}`),
);
