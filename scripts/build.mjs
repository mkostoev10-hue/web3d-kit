import {
	copyFileSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { templates } from "../studio/catalog.mjs";
import { examples } from "../studio/examples.mjs";

import { pageHTML, pagePaths, siteRoot } from "./pages.mjs";

const url = siteRoot(process.env.SITE_URL);
const root = fileURLToPath(new URL("../", import.meta.url));
const site = resolve(root, "dist");
rmSync(site, { recursive: true, force: true });

function copy(source, target = source) {
	const destination = resolve(site, target);
	mkdirSync(dirname(destination), { recursive: true });
	copyFileSync(resolve(root, source), destination);
}

// Only these files go to Pages. Never copy the repository or node_modules wholesale.
for (const file of [
	"LICENSE",
	"THIRD_PARTY.md",
	"app.js",
	"studio.js",
	"style.css",
	"mark.svg",
	"models/kino.glb",
	"models/poster.webp",
	"fixtures/cube.glb",
	"fixtures/rotor.glb",
	"example/viewer.css",
	"example/viewer.js",
	"studio/catalog.mjs",
	"studio/examples.mjs",
	"studio/validate.mjs",
	"studio/engine.mjs",
	"studio/finishes.mjs",
	"studio/finishes-ui.mjs",
	"studio/lighting.mjs",
	"studio/maps.mjs",
	"studio/read-image.mjs",
	"studio/merge.mjs",
	"studio/parts.mjs",
	"studio/parts-ui.mjs",
	"studio/parts.css",
	"studio/tour.mjs",
	"studio/tour-ui.mjs",
	"studio/tour.css",
	"studio/project.mjs",
	"studio/hotspots.mjs",
	"studio/hotspots.css",
	"studio/editor.mjs",
	"studio/draft.mjs",
	"studio/editor.css",
	"studio/export.mjs",
	"studio/offline.mjs",
	"studio/player/player.css",
	"studio/player/player.mjs",
	"studio/player/README.md",
	"gallery/gallery.css",
	"gallery/gallery.mjs",
	"learn/guide.css",
])
	copy(file);
for (const file of ["three.core.js", "three.module.js"])
	copy(`node_modules/three/build/${file}`, `vendor/${file}`);
for (const file of [
	"loaders/GLTFLoader.js",
	"loaders/HDRLoader.js",
	"utils/BufferGeometryUtils.js",
	"utils/SkeletonUtils.js",
	"environments/RoomEnvironment.js",
	"libs/fflate.module.js",
])
	copy(`node_modules/three/examples/jsm/${file}`, `vendor/${file}`);
copy("node_modules/gsap/dist/gsap.min.js", "vendor/gsap.min.js");
copy("studio/player/index.html", "studio/player/template.txt");

for (const { id } of examples) copy(`studio/previews/${id}.jpg`);
for (const { id } of templates) {
	copy(`models/templates/${id}.glb`);
	copy(`models/templates/${id}.webp`);
}
for (const path of pagePaths) {
	const file = `${path}index.html`;
	const html = readFileSync(resolve(root, file), "utf8");
	mkdirSync(dirname(resolve(site, file)), { recursive: true });
	writeFileSync(resolve(site, file), pageHTML(html, url, path));
}
writeFileSync(resolve(site, ".nojekyll"), "");
console.log("Built dist/");
