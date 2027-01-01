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
	const response = await fetch(path, { redirect: "error" });
	if (!response.ok) throw new Error("Missing player file.");
	return response;
}

function unavailable() {
	dispose?.();
	delete document.body.dataset.ready;
	delete document.body.dataset.scroll;
	controls.disabled = true;
	canvas.inert = true;
	canvas.hidden = true;
	hint.hidden = true;
	document.querySelector("#status").textContent =
		"Could not display this model. Check WebGL 2 and serve the complete export over HTTP or HTTPS.";
	retry.hidden = false;
}

async function start() {
	const [{ createViewer }, { createHotspots }, settings, buffer] =
		await Promise.all([
			import("./engine.mjs"),
			import("./hotspots.mjs"),
			local("./settings.json").then((response) => response.json()),
			local("./model.glb").then((response) => response.arrayBuffer()),
		]);
	let viewer;
	const pins = createHotspots(canvas, {
		onOpen() {
			if (viewer.get().spin) change({ spin: false });
		},
	});
	dispose = () => {
		motion.removeEventListener("change", sync);
		pins.dispose();
		viewer?.dispose();
	};
	viewer = createViewer(canvas, {
		onChange: sync,
		onError: unavailable,
		onRender: pins.update,
	});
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
		angle.value = String(Math.round(state.azimuth));
		degrees.textContent = `${angle.value}°`;
		angle.setAttribute("aria-valuetext", degrees.textContent);
		const scroll = state.scroll && !motion.matches;
		document.body.toggleAttribute("data-scroll", scroll);
		hint.textContent = scroll ? "Scroll to orbit" : "Drag to rotate";
	}

	function change(patch) {
		if (patch.spin || patch.playing) pins.close();
		viewer.set(patch);
		sync();
	}

	pins.set(settings.hotspots);
	await viewer.load(buffer);
	const clips = viewer.clips();
	for (const [index, name] of clips.entries())
		clip.add(new Option(name, String(index)));
	panel.hidden = !clips.length;
	const initial = { ...viewer.get(), ...settings };
	function restore() {
		change(motion.matches ? { ...initial, playing: false } : initial);
	}
	restore();
	const saved = viewer.get();
	theme(saved.background);
	if (clips.length && !speed.value)
		speed.add(new Option(`${saved.speed}×`, String(saved.speed), true, true));
	clip.onchange = () => change({ clip: Number(clip.value) });
	speed.onchange = () => change({ speed: Number(speed.value) });
	play.onclick = () => change({ playing: !viewer.get().playing });
	angle.oninput = () => change({ azimuth: Number(angle.value), spin: false });
	spin.onclick = () => change({ spin: !viewer.get().spin });
	document.querySelector("#in").onclick = () =>
		change({ zoom: Math.min(2, viewer.get().zoom + 0.2) });
	document.querySelector("#out").onclick = () =>
		change({ zoom: Math.max(0.5, viewer.get().zoom - 0.2) });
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
	motion.addEventListener("change", sync);
	window.addEventListener("pagehide", (event) => {
		if (!event.persisted) dispose();
	});
	canvas.inert = false;
	hint.hidden = false;
	controls.disabled = false;
	document.body.dataset.ready = "";
}

retry.onclick = () => location.reload();
start().catch(unavailable);
