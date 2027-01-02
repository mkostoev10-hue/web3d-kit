// Store decoded pixels, never local file names, EXIF data, image URLs or HTML.
// The same descriptors precede the pixel block in a project and in the player.
const maxBytes = 16 * 1024 * 1024;
const maxTextures = 8;

function check(valid) {
	if (!valid)
		throw new Error("Invalid texture data. Check the image size and format.");
}

function inspect(descriptors) {
	check(Array.isArray(descriptors) && descriptors.length <= maxTextures + 1);
	const slots = new Set();
	let length = 0;
	const spans = Array.from(descriptors, (entry) => {
		check(entry && typeof entry === "object" && !Array.isArray(entry));
		const { slot, width, height, format } = entry;
		check(Object.keys(entry).length === 4 && !slots.has(slot));
		slots.add(slot);
		const environment = slot === "environment";
		check(environment || (Number.isInteger(slot) && slot >= 0 && slot < 4096));
		for (const n of [width, height])
			check(Number.isInteger(n) && n >= 1 && n <= 2048);
		check(!environment || width === height * 2);
		check(format === "rgba8" || (environment && format === "rgba16f"));
		const bytes = width * height * (format === "rgba8" ? 4 : 8);
		length += bytes;
		return bytes;
	});
	if (
		length > maxBytes ||
		slots.size - Number(slots.has("environment")) > maxTextures
	)
		throw new Error(
			"Use up to 8 textures and one environment, within 16 MiB of decoded pixels.",
		);
	return { spans, length };
}

export function describeMaps(maps, modelSize = 0) {
	check(Array.isArray(maps) && maps.length <= maxTextures + 1);
	const descriptors = Array.from(maps, (map) => {
		check(map && typeof map === "object");
		const { slot, width, height, format } = map;
		return { slot, width, height, format };
	});
	const { spans, length } = inspect(descriptors);
	if (length && modelSize + length > 32 * 1024 * 1024)
		throw new Error(
			"Keep the model and decoded textures together below 32 MiB.",
		);
	for (const [i, size] of spans.entries()) {
		const { pixels, format } = maps[i];
		check(pixels instanceof ArrayBuffer && pixels.byteLength === size);
		// Radiance RGB data must be nonnegative, finite half floats.
		if (format === "rgba16f") {
			const samples = new Uint16Array(pixels);
			for (const value of samples) check(value < 0x7c00);
		}
	}
	return descriptors;
}

export function mapBytes(maps) {
	let bytes = 0;
	for (const map of maps) bytes += map.pixels.byteLength;
	return bytes;
}

export function packMaps(maps) {
	const packed = new Uint8Array(mapBytes(maps));
	let offset = 0;
	for (const { pixels } of maps) {
		packed.set(new Uint8Array(pixels), offset);
		offset += pixels.byteLength;
	}
	return packed;
}

export function unpackMaps(descriptors, buffer, offset = 0, project = false) {
	const { spans, length } = inspect(descriptors);
	check(
		buffer instanceof ArrayBuffer &&
			Number.isSafeInteger(offset) &&
			offset >= 0,
	);
	const modelSize = buffer.byteLength - offset - length;
	check(project ? modelSize > 0 : modelSize === 0);
	const maps = spans.map((size, i) => {
		const pixels = buffer.slice(offset, offset + size);
		offset += size;
		return { ...descriptors[i], pixels };
	});
	describeMaps(maps, modelSize);
	return maps;
}
