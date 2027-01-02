import { validateFinishes } from "./finishes.mjs";
import { validateHotspots } from "./hotspots.mjs";
import { LIGHT_DEFAULTS, validateLighting } from "./lighting.mjs";
import { describeMaps, mapBytes, packMaps, unpackMaps } from "./maps.mjs";
import { validateLayout, validateParts } from "./parts.mjs";
import { validateTour } from "./tour.mjs";
import { validateGLB } from "./validate.mjs";

export const MAX_PROJECT_BYTES = 33 * 1024 * 1024;
const maxMetadata = (version) => (version === 1 ? 64 : 256) * 1024;
const header = 12;
const encoder = new TextEncoder();
const magic = encoder.encode("WEB3D\0\0");

const color = (v) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v);
const boolean = (v) => typeof v === "boolean";
const range = (min, max) => (v) => Number.isFinite(v) && v >= min && v <= max;
const unit = range(0, 1);

// Version 1 stores a complete view, independent of future engine defaults.
const schema = {
	background: color,
	color,
	rimColor: color,
	tint: boolean,
	metalness: unit,
	roughness: unit,
	clearcoat: unit,
	clearcoatRoughness: unit,
	light: range(0, 3),
	lightPreset: (v) => Number.isInteger(v) && v >= 0 && v <= 2,
	azimuth: range(-180, 180),
	elevation: range(-80, 80),
	zoom: range(0.5, 2),
	explode: unit,
	scroll: boolean,
	spin: boolean,
	clip: (v, count) => Number.isInteger(v) && v >= 0 && v < Math.max(1, count),
	playing: (v, count) => boolean(v) && (!v || count > 0),
	speed: range(0.25, 2),
};

function check(ok) {
	if (!ok)
		throw new Error("Invalid Web3D project. Choose a complete .web3d file.");
}

function metadata(buffer, data, version) {
	check(data && typeof data === "object" && !Array.isArray(data));
	const keys = ["title", "settings", "hotspots"];
	if (version === 2) keys.push("parts", "tour", "layout", "finishes");
	check(Object.keys(data).every((key) => keys.includes(key)));
	const { title, settings, hotspots } = data;
	check(typeof title === "string" && title.length <= 80 && title.trim());
	check(Array.isArray(hotspots));
	if (version === 1) check(!hotspots.some((pin) => pin?.anchor !== undefined));
	check(settings && typeof settings === "object" && !Array.isArray(settings));
	const { animations } = validateGLB(buffer, { playableOnly: true });
	validateLighting(settings);
	const clean = {};
	for (const [key, value] of Object.entries(settings)) {
		const advanced = version === 2 && Object.hasOwn(LIGHT_DEFAULTS, key);
		if (
			!advanced &&
			(!Object.hasOwn(schema, key) || !schema[key](value, animations))
		)
			throw new Error("Invalid Web3D project settings.");
		clean[key] = value;
	}
	for (const key of Object.keys(schema))
		if (key !== "rimColor" && !Object.hasOwn(clean, key))
			throw new Error("Incomplete Web3D project settings.");
	const result = {
		title,
		settings: clean,
		hotspots: validateHotspots(hotspots),
	};
	if (Object.hasOwn(data, "parts")) result.parts = validateParts(data.parts);
	if (Object.hasOwn(data, "layout"))
		result.layout = validateLayout(data.layout);
	if (Object.hasOwn(data, "tour")) result.tour = validateTour(data.tour);
	if (Object.hasOwn(data, "finishes"))
		result.finishes = validateFinishes(data.finishes);
	return result;
}

// WEB3D + two reserved zero bytes + version + uint32 LE JSON size + UTF-8 JSON + GLB.
export function encodeProject({ buffer, maps, ...data }) {
	// Keep simple projects readable by 1.x. Older editors must reject enhanced
	// projects instead of silently dropping their objects or camera shots.
	const version =
		maps !== undefined ||
		(Array.isArray(data.hotspots) &&
			data.hotspots.some((pin) => pin?.anchor !== undefined)) ||
		"parts" in data ||
		"finishes" in data ||
		"tour" in data ||
		"layout" in data ||
		Object.keys(LIGHT_DEFAULTS).some((key) =>
			Object.hasOwn(data.settings ?? {}, key),
		)
			? 2
			: 1;
	const meta = metadata(buffer, data, version);
	if (maps !== undefined) meta.maps = describeMaps(maps, buffer.byteLength);
	const json = encoder.encode(JSON.stringify(meta));
	const size = header + json.length + mapBytes(maps ?? []) + buffer.byteLength;
	check(json.length <= maxMetadata(version) && size <= MAX_PROJECT_BYTES);
	const file = new Uint8Array(size);
	file.set(magic);
	file[7] = version;
	new DataView(file.buffer).setUint32(8, json.length, true);
	file.set(json, header);
	if (maps) file.set(packMaps(maps), header + json.length);
	file.set(new Uint8Array(buffer), size - buffer.byteLength);
	return file.buffer;
}

export function decodeProject(file) {
	check(file instanceof ArrayBuffer && file.byteLength >= header);
	if (file.byteLength > MAX_PROJECT_BYTES)
		throw new Error("Choose a Web3D project no larger than 33 MiB.");
	const bytes = new Uint8Array(file);
	check(magic.every((byte, i) => bytes[i] === byte));
	if (bytes[7] !== 1 && bytes[7] !== 2)
		throw new Error("Unsupported Web3D project version.");
	const length = new DataView(file).getUint32(8, true);
	const end = header + length;
	check(length <= maxMetadata(bytes[7]) && end < bytes.length);
	let data;
	try {
		const decoder = new TextDecoder("utf-8", { fatal: true });
		data = JSON.parse(decoder.decode(bytes.subarray(header, end)));
	} catch {
		throw new Error("Invalid Web3D project metadata.");
	}
	const extras = {};
	if (bytes[7] === 2 && data && Object.hasOwn(data, "maps")) {
		extras.maps = unpackMaps(data.maps, file, end, true);
		delete data.maps;
	}
	const buffer = file.slice(end + mapBytes(extras.maps ?? []));
	return { buffer, ...metadata(buffer, data, bytes[7]), ...extras };
}
