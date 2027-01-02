// A finish changes the global material only. Never pass arbitrary scene
// settings from a user-supplied option to the camera or animation player.
export const MAX_FINISHES = 5;
const fields = ["roughness", "metalness", "clearcoat", "clearcoatRoughness"];
const color = (value) =>
	typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export function captureFinish(settings, label) {
	const {
		color,
		tint,
		rimColor = null,
		roughness,
		metalness,
		clearcoat,
		clearcoatRoughness,
	} = settings;
	return {
		label,
		color,
		tint,
		rimColor,
		roughness,
		metalness,
		clearcoat,
		clearcoatRoughness,
	};
}

export function matchingFinish(choices, settings) {
	return choices.findIndex(
		(entry) =>
			(entry.rimColor ?? "").toLowerCase() ===
				(settings.rimColor ?? "").toLowerCase() &&
			entry.tint === settings.tint &&
			(!entry.tint ||
				(entry.color.toLowerCase() === settings.color.toLowerCase() &&
					fields.every((key) => entry[key] === settings[key]))),
	);
}

export function validateFinishes(value) {
	if (!Array.isArray(value) || value.length > MAX_FINISHES)
		throw new Error("Use up to five finish options.");
	const result = [];
	for (const entry of value) {
		if (
			!entry ||
			typeof entry !== "object" ||
			Array.isArray(entry) ||
			typeof entry.label !== "string" ||
			entry.label.length > 32 ||
			!entry.label.trim() ||
			/[\p{Cc}\p{Zl}\p{Zp}]/u.test(entry.label) ||
			typeof entry.tint !== "boolean" ||
			!color(entry.color) ||
			(entry.rimColor !== null && !color(entry.rimColor)) ||
			fields.some(
				(key) =>
					!Number.isFinite(entry[key]) || entry[key] < 0 || entry[key] > 1,
			)
		)
			throw new Error(
				"Invalid finish. Use a name up to 32 characters and valid material values.",
			);
		const next = captureFinish(entry, entry.label.trim());
		if (Object.keys(entry).some((key) => !Object.hasOwn(next, key)))
			throw new Error("Unexpected finish property.");
		if (
			result.some(
				(item) => item.label.toLowerCase() === next.label.toLowerCase(),
			)
		)
			throw new Error("Choose a different finish name.");
		if (matchingFinish(result, next) !== -1)
			throw new Error(
				"This finish is already in the list. Change a material first.",
			);
		result.push(next);
	}
	return result;
}
