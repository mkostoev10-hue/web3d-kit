const canvas = document.querySelector("canvas");
const controls = document.querySelector("fieldset");
const hint = document.querySelector("#hint");
const panel = document.querySelector("#animation-panel");
const clip = document.querySelector("#clip");
const play = document.querySelector("#play");
const speed = document.querySelector("#speed");
const spin = document.querySelector("#spin");
const angle = document.querySelector("#angle");
const degrees = document.querySelector("#degrees");
const tour = document.querySelector("#tour");
const shot = document.querySelector("#tour-step");
const preview = document.querySelector("#play-tour");
const retry = document.querySelector("#retry");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let dispose;

function theme(color) {
	if (!/^#[\da-f]{6}$/i.test(color)) return;
	const [r, g, b] = color
		.slice(1)
		.match(/../g)
		.map((hex) => {
			const value = Number.parseInt(hex, 16) / 255;
			return value <= 0.04045
				? value / 12.92
				: ((value + 0.055) / 1.055) ** 2.4;
		});
	const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	const style = document.documentElement.style;
	document.documentElement.toggleAttribute("data-dark", luminance <= 0.179);
	style.setProperty("--paper", color);
	style.setProperty("--ink", luminance > 0.179 ? "#000" : "#fff");
}

async function local(path) {
	const asset = document.getElementById(`embedded-${path.slice(2)}`);
	const response = await fetch(asset ? asset.textContent : path, {
		redirect: "error",
	});
	asset?.remove();
	if (!response.ok) throw new Error("Missing player file.");
	return response;
}

function unavailable() {
	dispose?.();
	document.querySelector("#finishes").hidden = true;
	delete document.body.dataset.ready;
	delete document.body.dataset.scroll;
	controls.disabled = true;
	canvas.inert = true;
	canvas.hidden = true;
	hint.hidden = true;
	document.querySelector("#status").textContent = document.getElementById(
		"web3d-notices",
	)
		? "Could not display this model. Open this file in a browser with WebGL 2 enabled."
		: "Could not display this model. Check WebGL 2 and serve the complete export over HTTP or HTTPS.";
	retry.hidden = false;
}

async function start() {
	document.querySelector("#status").textContent = "Loading model…";
	const [
		{ createViewer },
		{ createHotspots },
		{ playTour, shotPosition },
		settings,
		buffer,
	] = await Promise.all([
		import("./engine.mjs"),
		import("./hotspots.mjs"),
		import("./tour.mjs"),
		local("./settings.json").then((response) => response.json()),
		local("./model.glb").then((response) => response.arrayBuffer()),
	]);
	const shots = settings.tour === undefined ? [] : settings.tour;
	theme(settings.background);
	let viewer, cancel;
	function stopTour() {
		cancel?.();
		cancel = null;
		preview.textContent = "Play tour";
		preview.setAttribute("aria-pressed", "false");
	}
	function manual() {
		stopTour();
		shot.value = "";
		sync();
	}
	const pins = createHotspots(canvas, {
		onOpen() {
			stopTour();
			if (viewer.get().spin) change({ spin: false });
		},
	});
	dispose = () => {
		stopTour();
		motion.removeEventListener("change", manual);
		pins.dispose();
		viewer?.dispose();
	};
	viewer = createViewer(canvas, {
		onChange: manual,
		onError: unavailable,
		onRender: pins.update,
		onCamera(current, progress) {
			syncAngle(current);
			shot.value = String(Math.round(shotPosition(shots, progress)));
		},
	});
	function syncAngle({ azimuth }) {
		angle.value = String(Math.round(azimuth));
		degrees.textContent = `${angle.value}°`;
		angle.setAttribute("aria-valuetext", degrees.textContent);
	}
	function sync() {
		const state = viewer.get();
		if (!panel.hidden) {
			clip.value = String(state.clip);
			speed.value = String(state.speed);
			play.textContent = state.playing ? "Pause" : "Play";
		}
		const spinning = state.spin && !motion.matches;
		spin.classList.toggle("playing", spinning);
		spin.title = spinning ? "Pause rotation" : "Start rotation";
		spin.setAttribute("aria-label", spin.title);
		spin.disabled = motion.matches;
		syncAngle(state);
		const scroll = state.scroll && !motion.matches;
		document.body.toggleAttribute("data-scroll", scroll);
		preview.hidden = shots.length < 2 || motion.matches;
		hint.textContent = !scroll
			? "Drag to rotate"
			: shots.length > 1
				? "Scroll through shots"
				: "Scroll to orbit";
	}

	function change(patch) {
		stopTour();
		if (
			shots.length > 1 &&
			viewer.get().scroll &&
			!motion.matches &&
			("azimuth" in patch || "zoom" in patch || patch.spin) &&
			!("scroll" in patch)
		) {
			patch = { ...viewer.view(), scroll: false, ...patch };
		}
		if ("azimuth" in patch || "zoom" in patch || patch.spin) shot.value = "";
		if (patch.spin || patch.playing) pins.close();
		viewer.set(patch);
		sync();
	}

	pins.set(settings.hotspots);
	if (settings.maps !== undefined) {
		const { unpackMaps } = await import("./maps.mjs");
		const response = await local("./maps.bin");
		settings.maps = unpackMaps(settings.maps, await response.arrayBuffer());
	}
	await viewer.load(buffer, settings);
	tour.hidden = !shots.length;
	shot.add(new Option("Free view", ""));
	for (const [index, item] of shots.entries())
		shot.add(
			new Option(item.label?.trim() || `Shot ${index + 1}`, String(index)),
		);
	shot.onchange = () => {
		stopTour();
		if (!shot.value) return;
		pins.close();
		viewer.set({ ...shots[Number(shot.value)], scroll: false, spin: false });
		sync();
	};
	preview.onclick = () => {
		if (cancel) return stopTour();
		if (motion.matches || shots.length < 2) return;
		pins.close();
		shot.value = "";
		preview.textContent = "Stop tour";
		preview.setAttribute("aria-pressed", "true");
		cancel = playTour(shots, {
			onFrame(view, progress) {
				shot.value = String(Math.floor(shotPosition(shots, progress)));
				viewer.set({ ...view, spin: false, scroll: false });
				sync();
			},
			onEnd() {
				shot.value = String(shots.length - 1);
				stopTour();
			},
		});
	};
	tour.onkeydown = (event) => {
		if (event.key === "Escape") stopTour();
	};
	const clips = viewer.clips();
	for (const [index, name] of clips.entries())
		clip.add(new Option(name, String(index)));
	panel.hidden = !clips.length;
	const initial = { ...viewer.get(), rimColor: null, ...settings };
	let resetFinish;
	function restore() {
		change(motion.matches ? { ...initial, playing: false } : initial);
		resetFinish?.();
	}
	restore();
	const saved = viewer.get();
	if (settings.finishes !== undefined) {
		const { validateFinishes, captureFinish, matchingFinish } = await import(
			"./finishes.mjs"
		);
		const choices = validateFinishes(settings.finishes);
		if (choices.length) {
			let start = matchingFinish(choices, saved);
			if (start === -1) {
				start = 0;
				let label = "As exported";
				let suffix = 2;
				while (
					choices.some(
						(item) => item.label.toLowerCase() === label.toLowerCase(),
					)
				)
					label = `As exported ${suffix++}`;
				choices.unshift(captureFinish(saved, label));
			}
			resetFinish = finishPicker(choices, start, (patch) => viewer.set(patch));
			resetFinish();
		}
	}
	if (clips.length && !speed.value)
		speed.add(new Option(`${saved.speed}×`, String(saved.speed), true, true));
	clip.onchange = () => change({ clip: Number(clip.value) });
	speed.onchange = () => change({ speed: Number(speed.value) });
	play.onclick = () => change({ playing: !viewer.get().playing });
	angle.oninput = () => change({ azimuth: Number(angle.value), spin: false });
	spin.onclick = () => change({ spin: !viewer.get().spin });
	document.querySelector("#in").onclick = () =>
		change({ zoom: Math.min(2, viewer.view().zoom + 0.2) });
	document.querySelector("#out").onclick = () =>
		change({ zoom: Math.max(0.5, viewer.view().zoom - 0.2) });
	function reset() {
		window.scrollTo(0, 0);
		pins.close();
		restore();
		viewer.rewind();
	}
	document.querySelector("#reset").onclick = reset;
	// Restore the exported view instead of the engine's general Home preset.
	canvas.addEventListener("keydown", (event) => {
		if (event.key === "Home") reset();
	});
	motion.addEventListener("change", manual);
	window.addEventListener("pagehide", (event) => {
		stopTour();
		if (!event.persisted) dispose();
	});
	canvas.inert = false;
	hint.hidden = Boolean(resetFinish);
	controls.disabled = false;
	document.body.dataset.ready = "";
}

function finishPicker(choices, start, apply) {
	const panel = document.querySelector("#finishes");
	const list = document.querySelector("#finish-options");
	const label = document.querySelector("#finish-label");
	function show(index) {
		label.textContent = choices[index].label;
		for (const [i, button] of Array.from(list.children).entries())
			button.setAttribute("aria-pressed", String(i === index));
	}
	for (const [index, item] of choices.entries()) {
		const button = document.createElement("button");
		button.type = "button";
		button.title = item.label;
		button.setAttribute("aria-label", item.label);
		if (item.tint) button.style.setProperty("--swatch", item.color);
		button.onclick = () => {
			apply(item);
			show(index);
		};
		list.append(button);
	}
	panel.hidden = false;
	return () => show(start);
}

retry.onclick = () => location.reload();
start().catch(unavailable);
