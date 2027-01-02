import {
	MAX_SHOTS,
	playTour,
	SHOT_MS,
	shotPosition,
	tourDuration,
	validateTour,
} from "./tour.mjs";

export function mountTour(container, { onChange, getView, onView, onPlaying }) {
	container.innerHTML = `
		<div class="tour-actions">
			<button type="button" id="tour-capture" title="Capture the current view">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Capture shot
			</button>
			<button type="button" id="tour-play">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span>
			</button>
			<span id="tour-count" aria-live="polite"></span>
		</div>
		<p id="tour-guide" role="status"></p>
		<fieldset id="tour-shots" aria-label="Camera shots">
			<div class="tour-track" aria-hidden="true"><span></span></div>
		</fieldset>
		<fieldset class="tour-edit" aria-label="Edit selected shot">
			<button type="button" id="tour-earlier" aria-label="Move shot earlier" title="Move shot earlier">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
			</button>
			<button type="button" id="tour-later" aria-label="Move shot later" title="Move shot later">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
			</button>
			<button type="button" id="tour-replace" title="Replace selected shot with current view">Replace shot</button>
			<button type="button" id="tour-delete" aria-label="Delete shot" title="Delete shot">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
			</button>
		</fieldset>
		<fieldset id="tour-info" aria-label="Shot details">
			<label for="tour-label">Shot name</label>
			<input id="tour-label" type="text" dir="auto" maxlength="48" autocomplete="off">
			<label class="line" for="tour-time">Travel time<input id="tour-time" type="range" min="0.4" max="8" step="0.1"><span class="value" aria-hidden="true"></span></label>
		</fieldset>
		<p class="reduced">Reduced motion is on. Select a shot to preview it.</p>`;

	const byId = (key) => container.querySelector(`#tour-${key}`);
	const capture = byId("capture");
	const play = byId("play");
	const timeline = byId("shots");
	const progress = timeline.querySelector(".tour-track span");
	const edit = container.querySelector(".tour-edit");
	const earlier = byId("earlier");
	const later = byId("later");
	const guide = byId("guide");
	const details = byId("info");
	const label = byId("label");
	const time = byId("time");
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let shots = [],
		selected = 0,
		cancel;

	function showSelection(index) {
		selected = index;
		for (const button of timeline.querySelectorAll("button"))
			button.setAttribute(
				"aria-pressed",
				String(Number(button.dataset.shot) === selected),
			);
		earlier.disabled = selected === 0;
		later.disabled = selected === shots.length - 1;
		const shot = shots[selected];
		if (shot) {
			label.placeholder = `Shot ${selected + 1}`;
			if (label.value !== (shot.label ?? "")) label.value = shot.label ?? "";
			time.closest("label").hidden = selected === 0;
			time.value = (shot.ms ?? SHOT_MS) / 1000;
			time.style.setProperty(
				"--percent",
				`${((time.valueAsNumber - 0.4) / 7.6) * 100}%`,
			);
			time.nextElementSibling.textContent = `${time.valueAsNumber.toFixed(1)} s`;
			time.setAttribute("aria-valuetext", time.nextElementSibling.textContent);
		}
		if (!shot) guide.textContent = "Capture two views to create a camera tour.";
		else if (shots.length === 1)
			guide.textContent = "Move the camera and capture a second shot.";
		else
			guide.textContent = `Shot ${selected + 1} · Az ${Math.round(shot.azimuth)}° · El ${Math.round(shot.elevation)}° · ${shot.zoom.toFixed(2)}×`;
		progress.style.transform = `scaleX(${selected / Math.max(1, shots.length - 1)})`;
	}

	function syncPlayback() {
		capture.disabled = Boolean(cancel) || shots.length >= MAX_SHOTS;
		details.disabled = edit.disabled = !shots.length || Boolean(cancel);
		const disablePlay = reduced.matches || shots.length < 2;
		if (disablePlay && document.activeElement === play) focusShot();
		play.disabled = disablePlay;
		play
			.querySelector("path")
			.setAttribute("d", cancel ? "M6 6h12v12H6z" : "M7 4v16l12-8z");
		play.querySelector("span").textContent = cancel ? "Stop tour" : "Play tour";
		play.title =
			play.disabled || cancel
				? ""
				: `Play tour · ${(tourDuration(shots) / 1000).toFixed(1)} s`;
	}

	function stop() {
		if (!cancel) return;
		cancel();
		cancel = null;
		syncPlayback();
		onPlaying(false);
	}

	function update(value) {
		const restoreFocus = timeline.contains(document.activeElement);
		stop();
		shots = validateTour(value);
		details.hidden = timeline.hidden = edit.hidden = !shots.length;
		byId("count").textContent = `${shots.length}/${MAX_SHOTS}`;
		timeline.style.setProperty("--shots", String(shots.length));
		for (const button of timeline.querySelectorAll("button")) button.remove();
		shots.forEach(({ azimuth, elevation, zoom, label }, index) => {
			const button = document.createElement("button");
			button.type = "button";
			button.dataset.shot = index;
			const number = document.createElement("span");
			number.textContent = index + 1;
			button.append(number);
			button.title = `Shot ${index + 1}${label ? ` · ${label}` : ""}, azimuth ${Math.round(azimuth)}°, elevation ${Math.round(elevation)}°, zoom ${zoom.toFixed(2)}×`;
			button.setAttribute("aria-label", button.title);
			button.onclick = () => {
				stop();
				showSelection(index);
				onView({ ...shots[index] });
			};
			timeline.append(button);
		});
		showSelection(Math.min(selected, Math.max(0, shots.length - 1)));
		syncPlayback();
		if (restoreFocus) focusShot();
	}

	function focusShot() {
		(timeline.querySelector('[aria-pressed="true"]') ?? capture).focus();
	}

	function view() {
		const { azimuth, elevation, zoom } = getView();
		return { azimuth, elevation, zoom };
	}

	capture.onclick = () => {
		selected = shots.length;
		onChange([...shots, view()], "");
		if (capture.disabled) focusShot();
	};
	byId("replace").onclick = () =>
		onChange(shots.with(selected, { ...shots[selected], ...view() }), "");
	label.oninput = () =>
		onChange(
			shots.with(selected, { ...shots[selected], label: label.value }),
			label,
		);
	time.oninput = () =>
		onChange(
			shots.with(selected, {
				...shots[selected],
				ms: Math.round(time.valueAsNumber * 1000),
			}),
			time,
		);
	byId("delete").onclick = () => {
		onChange(
			shots.filter((_, index) => index !== selected),
			"",
		);
		focusShot();
	};
	function move(offset) {
		const next = [...shots];
		const [shot] = next.splice(selected, 1);
		selected += offset;
		next.splice(selected, 0, shot);
		onChange(next, "");
		focusShot();
	}
	earlier.onclick = () => move(-1);
	later.onclick = () => move(1);

	function follow(fraction) {
		const position = shotPosition(shots, fraction);
		const index = Math.floor(position);
		if (selected !== index && !details.contains(document.activeElement))
			showSelection(index);
		progress.style.transform = `scaleX(${position / Math.max(1, shots.length - 1)})`;
	}

	play.onclick = () => {
		if (cancel) return stop();
		if (reduced.matches) return;
		onPlaying(true);
		cancel = playTour(shots, {
			onFrame(view, fraction) {
				follow(fraction);
				onView(view);
			},
			onEnd: stop,
		});
		syncPlayback();
	};

	timeline.onkeydown = (event) => {
		if (event.ctrlKey || event.altKey || event.metaKey) return;
		const index = Number(event.target.dataset.shot);
		const next = {
			ArrowLeft: index - 1,
			ArrowRight: index + 1,
			Home: 0,
			End: shots.length - 1,
		};
		if (!Object.hasOwn(next, event.key)) return;
		event.preventDefault();
		const target = timeline.querySelector(`[data-shot="${next[event.key]}"]`);
		target?.focus();
		target?.click();
	};
	container.oninput = container.onchange = (event) => event.stopPropagation();
	container.onkeydown = (event) => {
		if (event.key === "Escape") stop();
	};
	container.closest("details")?.addEventListener("toggle", ({ target }) => {
		if (!target.open) stop();
	});
	reduced.addEventListener("change", () => {
		stop();
		syncPlayback();
	});
	update([]);
	return { update, stop, follow };
}
