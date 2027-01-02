// Shared bounds for editor inputs, project files, and the standalone player.
export const LIGHT_LIMITS = {
	lightAngle: [-180, 180],
	lightHeight: [-8, 12],
	exposure: [0.3, 2.5],
	shadow: [0, 1],
};
export const LIGHT_DEFAULTS = {
	lightAngle: 0,
	lightHeight: 6,
	exposure: 1,
	shadow: 1,
};

export function validateLighting(settings) {
	for (const [key, [low, high]] of Object.entries(LIGHT_LIMITS)) {
		if (!Object.hasOwn(settings, key)) continue;
		const value = settings[key];
		if (!Number.isFinite(value) || value < low || value > high)
			throw new Error(
				"Invalid lighting settings. Check the light direction, exposure and shadow.",
			);
	}
}
