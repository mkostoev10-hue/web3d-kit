export const MAX_SHOTS = 8;
export const SHOT_MS = 1800;

export function validateTour(value) {
	if (!Array.isArray(value) || value.length > MAX_SHOTS)
		throw new Error(`Expected a camera tour with up to ${MAX_SHOTS} shots.`);
	return Array.from(value, (shot, index) => {
		const { azimuth, elevation, zoom } = shot ?? {};
		if (
			!shot ||
			typeof shot !== "object" ||
			Array.isArray(shot) ||
			Object.keys(shot).length !== 3 ||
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
		return { azimuth, elevation, zoom };
	});
}

// The scroll controller samples an already validated tour on each frame.
export function sampleTour(shots, progress) {
	if (!shots.length) return null;
	if (!Number.isFinite(progress))
		throw new RangeError("Invalid camera tour progress.");
	const position = Math.min(1, Math.max(0, progress)) * (shots.length - 1);
	const index = Math.floor(position);
	const from = shots[index];
	const t = position - index;
	if (!t) return { ...from };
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

	const duration = (views.length - 1) * SHOT_MS;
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
