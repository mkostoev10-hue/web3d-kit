import { dimensions } from "./validate.mjs";

const maxFile = 12 * 1024 * 1024;

function invalidHDR() {
	throw new Error(
		"Choose a complete 2:1 Radiance HDR image up to 2048 × 1024.",
	);
}

// Bound dimensions before the loader allocates its float buffers. Only pass
// a normalized header and complete scanlines to the RGBE decoder.
export async function readHDR(bytes) {
	if (!(bytes instanceof Uint8Array) || bytes.length > maxFile) invalidHDR();
	const header = new TextDecoder("ascii").decode(bytes.subarray(0, 4096));
	const match = /^-Y (\d{1,4}) \+X (\d{1,4})\r?\n/m.exec(header);
	if (
		!match ||
		!/^#\?(RADIANCE|RGBE)\r?\n/.test(header) ||
		!/^FORMAT=32-bit_rle_rgbe\r?$/m.test(header.slice(0, match.index))
	)
		invalidHDR();
	const width = Number(match[2]),
		height = Number(match[1]);
	if (width !== height * 2 || width > 2048 || height < 1) invalidHDR();
	const data = bytes.subarray(match.index + match[0].length);
	if (width >= 8 && data[0] === 2 && data[1] === 2 && !(data[2] & 128)) {
		let pos = 0;
		for (let row = 0; row < height; row++) {
			if (
				data[pos] !== 2 ||
				data[pos + 1] !== 2 ||
				data[pos + 2] * 256 + data[pos + 3] !== width
			)
				invalidHDR();
			pos += 4;
			for (let channel = 0; channel < 4; channel++) {
				let left = width;
				while (left) {
					const code = data[pos++];
					const count = code > 128 ? code - 128 : code;
					if (!count || count > left) invalidHDR();
					pos += code > 128 ? 1 : count;
					left -= count;
				}
			}
		}
		if (pos !== data.length) invalidHDR();
	} else if (data.length !== width * height * 4) invalidHDR();
	const prefix = new TextEncoder().encode(
		`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`,
	);
	const file = new Uint8Array(prefix.length + data.length);
	file.set(prefix);
	file.set(data, prefix.length);
	const { HDRLoader } = await import("three/addons/loaders/HDRLoader.js");
	const { data: pixels } = new HDRLoader().parse(file.buffer);
	if (!(pixels instanceof Uint16Array) || pixels.length !== width * height * 4)
		invalidHDR();
	return {
		slot: "environment",
		width,
		height,
		format: "rgba16f",
		pixels: pixels.buffer,
	};
}

export async function readImage(file, slot) {
	if (!file.size || file.size > maxFile)
		throw new Error("Choose an image up to 12 MiB.");
	const bytes = await file.arrayBuffer();
	if (slot === "environment" && /\.hdr$/i.test(file.name))
		return readHDR(new Uint8Array(bytes));
	const mimeType = /\.png$/i.test(file.name)
		? "image/png"
		: /\.jpe?g$/i.test(file.name)
			? "image/jpeg"
			: "";
	const invalid = "Choose a valid PNG or JPEG up to 2048 × 2048.";
	let width, height;
	try {
		[width, height] = dimensions({ mimeType }, new DataView(bytes));
	} catch {
		throw new Error(invalid);
	}
	if (!width || width > 2048 || !height || height > 2048)
		throw new Error(invalid);
	const image = new Image();
	const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
	try {
		image.src = url;
		await image.decode();
		width = image.naturalWidth;
		height = image.naturalHeight;
		if (!width || width > 2048 || !height || height > 2048)
			throw new Error(invalid);
		if (slot === "environment" && width !== 2 * height)
			throw new Error("Use a panorama twice as wide as it is tall.");
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		ctx.drawImage(image, 0, 0);
		const pixels = ctx.getImageData(0, 0, width, height).data.buffer;
		return { slot, width, height, format: "rgba8", pixels };
	} finally {
		URL.revokeObjectURL(url);
	}
}
