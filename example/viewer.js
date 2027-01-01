const slider = document.querySelector("#angle");
const statusText = document.querySelector("#status");
const canvas = document.querySelector("canvas");
const animated = new URLSearchParams(location.search).get("animated") === "1";
const controls = animated ? document.querySelector("fieldset") : slider;

if (animated) {
	document.title = "Rotor · Animated GLB viewer · Web3D Kit";
	document.querySelector("h1").textContent = "Rotor";
	document.querySelector(".intro p").textContent =
		"Play either clip embedded in this GLB. The camera stays fixed as the rings turn.";
	document.querySelector("#rotation").hidden = true;
	document.querySelector("#animation").hidden = false;
	const link = document.querySelector("#switch");
	link.href = "./";
	link.textContent = "Back to cube";
	canvas.setAttribute(
		"aria-label",
		"Rotor, a turbine inside three hinged metal rings with an orange outer rim",
	);
	canvas.width = canvas.height;
}

function playback(T, model, animations, render) {
	const mixer = new T.AnimationMixer(model);
	const button = document.querySelector("#play");
	const clip = document.querySelector("#clip");
	const speed = document.querySelector("#speed");
	for (const animation of animations)
		clip.add(new Option(animation.name, animation.name));

	function selectClip() {
		mixer.stopAllAction();
		mixer.clipAction(animations[clip.selectedIndex]).play();
		mixer.update(0);
	}
	selectClip();
	clip.onchange = () => {
		selectClip();
		render();
	};

	let request = null,
		last;
	function frame(now) {
		const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1);
		last = now;
		mixer.update(dt * Number(speed.value));
		render();
		request = requestAnimationFrame(frame);
	}
	function play(enabled) {
		cancelAnimationFrame(request);
		request = null;
		if (enabled) {
			last = performance.now();
			request = requestAnimationFrame(frame);
		}
		button.classList.toggle("playing", enabled);
		button.querySelector("span").textContent = enabled ? "Pause" : "Play";
	}
	button.onclick = () => play(request === null);
	matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
		"change",
		(event) => {
			if (event.matches) play(false);
		},
	);
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) play(false);
	});
	canvas.addEventListener("webglcontextlost", () => play(false));
}

async function start() {
	const [T, { GLTFLoader }] = await Promise.all([
		import("three"),
		import("../vendor/loaders/GLTFLoader.js"),
	]);
	const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
	if (!context) throw new Error("No WebGL 2");
	const renderer = new T.WebGLRenderer({
		canvas,
		context,
		alpha: true,
		antialias: true,
	});
	const scene = new T.Scene();
	const camera = new T.PerspectiveCamera(
		40,
		canvas.width / canvas.height,
		0.01,
		100,
	);
	const key = new T.DirectionalLight(0xfff4e6, 3.2);
	key.position.set(4, 6, 2);
	scene.add(key);
	const pivot = new T.Group();
	scene.add(pivot);
	if (animated) {
		const [{ scene: model, animations }, { RoomEnvironment }] =
			await Promise.all([
				new GLTFLoader().loadAsync("../fixtures/rotor.glb"),
				import("../vendor/environments/RoomEnvironment.js"),
			]);
		pivot.add(model);
		camera.position.z = 0.335;
		renderer.toneMapping = T.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 0.72;
		key.position.set(-4, 6, 5);
		key.intensity = 1.9;
		const rim = new T.DirectionalLight(0xe1eaff, 2.5);
		rim.position.set(3, 3, -4);
		scene.add(rim);
		let environment;
		function light() {
			if (context.isContextLost()) return;
			const room = new RoomEnvironment();
			const generator = new T.PMREMGenerator(renderer);
			environment = generator.fromScene(room, 0.035);
			scene.environment = environment.texture;
			room.dispose();
			generator.dispose();
		}
		light();
		canvas.addEventListener("webglcontextlost", () => environment?.dispose());
		canvas.addEventListener("webglcontextrestored", light);
		playback(T, model, animations, render);
		function resize() {
			const side = Math.min(
				1200,
				Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio, 2)),
			);
			if (!side || side === canvas.width || context.isContextLost()) return;
			renderer.setSize(side, side, false);
			return true;
		}
		resize();
		new ResizeObserver(() => {
			if (resize()) render();
		}).observe(canvas);
	} else {
		scene.add(new T.HemisphereLight(0xffffff, 0x585570, 1.35));
		const { scene: model } = await new GLTFLoader().loadAsync(
			"../fixtures/cube.glb",
		);
		model.traverse((obj) => {
			if (obj.isMesh) obj.material.color.set(0xff521c);
		});
		const bounds = new T.Box3().setFromObject(model);
		model.position.sub(bounds.getCenter(new T.Vector3()));
		pivot.add(model);
		const radius = bounds.getBoundingSphere(new T.Sphere()).radius;
		pivot.scale.setScalar(1 / radius);
		camera.position.set(0, 1.38, 3.05);
		camera.lookAt(0, 0, 0);
		slider.oninput = render;
	}

	function render() {
		if (!animated) {
			pivot.rotation.y = T.MathUtils.degToRad(Number(slider.value));
			document.querySelector("output").value = `${slider.value}°`;
		}
		renderer.render(scene, camera);
	}
	function ready() {
		if (context.isContextLost()) return;
		render();
		controls.disabled = false;
		statusText.textContent = "";
	}
	canvas.addEventListener("webglcontextrestored", ready);
	ready();
}
canvas.addEventListener("webglcontextlost", (event) => {
	event.preventDefault();
	controls.disabled = true;
	statusText.textContent = "3D paused. Waiting for WebGL to recover.";
});
start().catch(() => {
	canvas.hidden = true;
	statusText.textContent = "This example needs WebGL 2 and a local GLB file.";
});
