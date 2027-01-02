export const MAX_SHOTS = 8;
export const SHOT_MS = 1800;
const fields = new Set(["azimuth", "elevation", "zoom", "label", "ms"]);

export function validateTour(value) {
	if (!Array.isArray(value) || value.length > MAX_SHOTS)
		throw new Error(`Expected a camera tour with up to ${MAX_SHOTS} shots.`);
	return Array.from(value, (shot, index) => {
		const { azimuth, elevation, zoom } = shot ?? {};
		if (
			!shot ||
			typeof shot !== "object" ||
			Array.isArray(shot) ||
			Object.keys(shot).some((key) => !fields.has(key)) ||
			(Object.hasOwn(shot, "label") &&
				(typeof shot.label !== "string" || shot.label.length > 48)) ||
			(Object.hasOwn(shot, "ms") &&
				(!Number.isInteger(shot.ms) || shot.ms < 400 || shot.ms > 8000)) ||
			!Object.hasOwn(shot, "azimuth") ||
			!Object.hasOwn(shot, "elevation") ||
			!Object.hasOwn(shot, "zoom") ||
			!Number.isFinite(azimuth) ||
			Math.abs(azimuth) > 180 ||
			!Number.isFinite(elevation) ||
			Math.abs(elevation) > 80 ||
			!Number.isFinite(zoom) ||
			zoom < 0.5 ||
			zoom > 2
		)
			throw new Error(
				`Invalid camera shot ${index + 1}. Check its angles and zoom.`,
			);
		const clean = { azimuth, elevation, zoom };
		if (Object.hasOwn(shot, "label")) clean.label = shot.label;
		if (Object.hasOwn(shot, "ms")) clean.ms = shot.ms;
		return clean;
	});
}

export function tourDuration(shots) {
	let total = 0;
	for (let i = 1; i < shots.length; i++) total += shots[i].ms ?? SHOT_MS;
	return total;
}

// Each shot owns its incoming transition. Scroll and wall-clock previews use
// identical segment boundaries even when the user reorders shots.
export function shotPosition(shots, progress) {
	if (!Number.isFinite(progress))
		throw new RangeError("Invalid camera tour progress.");
	let remaining = Math.min(1, Math.max(0, progress)) * tourDuration(shots);
	for (let i = 1; i < shots.length; i++) {
		const duration = shots[i].ms ?? SHOT_MS;
		if (remaining < duration) return i - 1 + remaining / duration;
		remaining -= duration;
	}
	return Math.max(0, shots.length - 1);
}

// The scroll controller samples an already validated tour on each frame.
export function sampleTour(shots, progress) {
	if (!shots.length) return null;
	const position = shotPosition(shots, progress);
	const index = Math.floor(position);
	const from = shots[index];
	const t = position - index;
	if (!t)
		return {
			azimuth: from.azimuth,
			elevation: from.elevation,
			zoom: from.zoom,
		};
	const to = shots[index + 1];
	// Match the showcase's quadratic ease-in-out at each stop.
	const ease = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
	let delta = to.azimuth - from.azimuth;
	if (Math.abs(delta) > 180) delta -= Math.sign(delta) * 360;
	let azimuth = from.azimuth + delta * ease;
	if (Math.abs(azimuth) > 180) azimuth -= Math.sign(azimuth) * 360;
	return {
		azimuth,
		elevation: from.elevation + (to.elevation - from.elevation) * ease,
		zoom: from.zoom + (to.zoom - from.zoom) * ease,
	};
}

export function playTour(shots, { onFrame, onEnd }) {
	const views = validateTour(shots);
	const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
	if (views.length < 2 || reduced?.matches) {
		if (views.length) onFrame(views.at(-1), 1);
		onEnd?.();
		return () => {};
	}

	const duration = tourDuration(views);
	let start, request;
	function tick(now) {
		if (request === null) return;
		start ??= now;
		const progress = reduced?.matches
			? 1
			: Math.min(1, (now - start) / duration);
		onFrame(sampleTour(views, progress), progress);
		if (request === null) return;
		if (progress < 1) request = requestAnimationFrame(tick);
		else {
			request = null;
			onEnd?.();
		}
	}
	request = requestAnimationFrame(tick);
	return () => {
		if (request !== null) cancelAnimationFrame(request);
		request = null;
	};
}
