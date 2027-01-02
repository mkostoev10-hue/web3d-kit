import { validateFinishes } from "./finishes.mjs";
import { validateHotspots } from "./hotspots.mjs";
import { validateLighting } from "./lighting.mjs";
import { describeMaps, packMaps } from "./maps.mjs";
import { validateLayout, validateParts } from "./parts.mjs";
import { validateTour } from "./tour.mjs";
import { validateGLB } from "./validate.mjs";

// Only ship the files that the player needs. No code from the editor goes in the ZIP.
export const PLAYER_FILES = Object.freeze({
	"index.html": "studio/player/template.txt",
	"player.css": "studio/player/player.css",
	"player.mjs": "studio/player/player.mjs",
	"hotspots.css": "studio/hotspots.css",
	"hotspots.mjs": "studio/hotspots.mjs",
	"README.md": "studio/player/README.md",
	"engine.mjs": "studio/engine.mjs",
	"finishes.mjs": "studio/finishes.mjs",
	"lighting.mjs": "studio/lighting.mjs",
	"maps.mjs": "studio/maps.mjs",
	"parts.mjs": "studio/parts.mjs",
	"tour.mjs": "studio/tour.mjs",
	"validate.mjs": "studio/validate.mjs",
	LICENSE: "LICENSE",
	"THIRD_PARTY.md": "THIRD_PARTY.md",
	"vendor/three.module.js": "vendor/three.module.js",
	"vendor/three.core.js": "vendor/three.core.js",
	"vendor/loaders/GLTFLoader.js": "vendor/loaders/GLTFLoader.js",
	"vendor/utils/BufferGeometryUtils.js": "vendor/utils/BufferGeometryUtils.js",
	"vendor/utils/SkeletonUtils.js": "vendor/utils/SkeletonUtils.js",
	"vendor/environments/RoomEnvironment.js":
		"vendor/environments/RoomEnvironment.js",
});

function serializeSettings(
	settings,
	defaults,
	hotspots,
	{ parts, layout, tour, finishes },
	descriptors,
) {
	const clean = {};
	for (const [key, fallback] of Object.entries(defaults)) {
		const input = settings[key];
		if (
			(key === "clearcoat" || key === "clearcoatRoughness") &&
			input !== undefined &&
			(!Number.isFinite(input) || input < 0 || input > 1)
		)
			throw new Error(
				"Invalid clearcoat settings. Reset the view and try again.",
			);
		const value = input ?? fallback;
		if (
			typeof value !== typeof fallback ||
			(typeof value === "number" && !Number.isFinite(value)) ||
			(typeof value === "string" && !/^#[0-9a-f]{6}$/i.test(value))
		) {
			throw new Error("Invalid viewer settings. Reset the view and try again.");
		}
		clean[key] = value;
	}
	if (settings.rimColor !== undefined) {
		if (
			typeof settings.rimColor !== "string" ||
			!/^#[0-9a-f]{6}$/i.test(settings.rimColor)
		)
			throw new Error("Invalid rim color. Reset the view and try again.");
		clean.rimColor = settings.rimColor;
	}
	clean.hotspots = validateHotspots(hotspots);
	if (descriptors.length) clean.maps = descriptors;
	if (parts !== undefined) clean.parts = validateParts(parts);
	if (layout !== undefined) clean.layout = validateLayout(layout);
	if (tour !== undefined) clean.tour = validateTour(tour);
	if (finishes !== undefined) clean.finishes = validateFinishes(finishes);
	return JSON.stringify(clean, null, 2);
}

function escapeTitle(title) {
	// Only substitute text nodes, never file paths, attributes or JavaScript.
	const text = String(title ?? "").trim() || "3D model";
	return Array.from(text)
		.slice(0, 96)
		.join("")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

async function readFile(path) {
	const url = new URL(`../${path}`, import.meta.url);
	const response = await fetch(url, { redirect: "error" });
	if (!response.ok) throw new Error(`Could not load ${path} for export.`);
	const text = await response.text();
	// Static hosts can return their home page for missing assets with HTTP 200.
	const valid =
		path === PLAYER_FILES["index.html"]
			? text.includes("<title>Web3D model · Interactive 3D</title>")
			: text.trim() && !/^\s*<(?:!doctype|html)/i.test(text);
	if (!valid) throw new Error(`Invalid export file: ${path}`);
	return text;
}

export async function downloadSite(
	buffer,
	settings,
	title,
	hotspots = [],
	edits = {},
	poster,
	format = "zip",
) {
	const { animations } = validateGLB(buffer, { playableOnly: true });
	validateLighting(settings);
	const { DEFAULTS, isLightPreset, isClip, SPEED_RANGE } = await import(
		"./engine.mjs"
	);
	if (
		settings.lightPreset !== undefined &&
		!isLightPreset(settings.lightPreset)
	)
		throw new Error("Invalid lighting preset. Reset the view and try again.");
	const {
		clip = DEFAULTS.clip,
		playing = DEFAULTS.playing,
		speed = DEFAULTS.speed,
	} = settings;
	if (
		!isClip(clip, animations) ||
		typeof playing !== "boolean" ||
		(playing && !animations) ||
		!Number.isFinite(speed) ||
		speed < SPEED_RANGE[0] ||
		speed > SPEED_RANGE[1]
	)
		throw new Error(
			"Invalid animation settings. Reset the view and try again.",
		);
	const descriptors = describeMaps(edits.maps ?? [], buffer.byteLength);
	const json = serializeSettings(
		settings,
		DEFAULTS,
		hotspots,
		edits,
		descriptors,
	);
	const encoder = new TextEncoder();
	const files = {
		"model.glb": new Uint8Array(buffer),
		"settings.json": encoder.encode(json),
	};
	if (descriptors.length) files["maps.bin"] = packMaps(edits.maps);
	if (poster) {
		if (
			poster.type !== "image/jpeg" ||
			!poster.size ||
			poster.size > 8 * 1024 * 1024
		)
			throw new Error("Invalid preview image.");
		files["poster.jpg"] = new Uint8Array(await poster.arrayBuffer());
	}
	await Promise.all(
		Object.entries(PLAYER_FILES).map(async ([key, path]) => {
			const text = await readFile(path);
			files[key] = encoder.encode(
				key === "index.html"
					? text
							.replace(
								"<!-- poster -->",
								poster
									? '<img id="poster" src="./poster.jpg" alt="Still preview of the 3D scene">'
									: "",
							)
							.replaceAll("Web3D model", () => escapeTitle(title))
					: text,
			);
		}),
	);
	if (format === "html") {
		const { offlinePage } = await import("./offline.mjs");
		downloadBlob(await offlinePage(files), "Web3D-preview.html");
		return;
	}
	const { zipSync } = await import("three/addons/libs/fflate.module.js");
	for (const file of ["model.glb", "poster.jpg"])
		if (files[file]) files[file] = [files[file], { level: 0 }];
	const archive = new Blob([zipSync(files, { level: 1 })], {
		type: "application/zip",
	});
	downloadBlob(archive, "Web3D-site.zip");
}

export function downloadBlob(blob, filename) {
	const link = document.createElement("a");
	const url = URL.createObjectURL(blob);
	link.href = url;
	link.download = filename;
	document.body.append(link);
	try {
		link.click();
	} finally {
		link.remove();
		// WebKit starts reading the Blob after click returns.
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
	}
}
