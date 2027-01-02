// One explicitly enabled recovery slot per Studio installation. Read the
// small header separately so opening Studio never pulls a large GLB into RAM.
function open() {
	return new Promise((resolve, reject) => {
		const path = new URL(".", import.meta.url).pathname;
		const request = indexedDB.open(`web3d-kit:${path}`, 1);
		request.onupgradeneeded = () => request.result.createObjectStore("draft");
		request.onerror = request.onblocked = () =>
			reject(new Error("Storage unavailable"));
		request.onsuccess = () => resolve(request.result);
	});
}

// Check the previous revision and write both records in the same transaction.
// A stale tab cannot silently replace a newer draft or recreate a deleted one.
function record(db, action, expected, update) {
	return new Promise((resolve, reject) => {
		const write = action === "save" || action === "delete";
		const tx = db.transaction("draft", write ? "readwrite" : "readonly");
		const store = tx.objectStore("draft");
		const info = store.get("info");
		let result, error;
		info.onsuccess = () => {
			if (action !== "inspect" && expected !== info.result?.revision) {
				error = new Error(
					"Another tab changed this draft. Reload to see its latest version.",
				);
				tx.abort();
				return;
			}
			if (action === "inspect") result = info.result;
			if (action === "load") {
				const file = store.get("file");
				file.onsuccess = () => {
					result = file.result;
				};
			}
			if (action === "delete") store.clear();
			if (action === "save") {
				result = {
					title: update.title,
					revision: Math.max(Date.now(), (expected ?? 0) + 1),
				};
				store.put(result, "info");
				store.put(update.file, "file");
			}
		};
		tx.oncomplete = () => resolve(result);
		tx.onabort = () =>
			reject(error ?? new Error("Browser storage is unavailable or full."));
	});
}

export function mountDraft({ current, serialize, restore }) {
	const find = (name) => document.getElementById(`draft-${name}`);
	const toggle = find("toggle");
	const load = find("load");
	const remove = find("delete");
	const info = find("info");
	let db,
		saved,
		timer,
		pending,
		writing = false;
	// A document can be discarded before IndexedDB's first callback. Only
	// request a navigation warning while an opted-in edit is still at risk.
	function warn(event) {
		flush();
		event.preventDefault();
		event.returnValue = true;
	}
	function render() {
		const active = toggle.checked;
		const saving = writing || Boolean(pending);
		if (saving) window.addEventListener("beforeunload", warn);
		else window.removeEventListener("beforeunload", warn);
		toggle.setAttribute("aria-checked", String(active));
		toggle.disabled = !db || (!active && (saving || Boolean(saved)));
		find("state").textContent = saving
			? "Saving…"
			: active
				? "On"
				: saved
					? "Available"
					: "Off";
		load.hidden = active || !saved;
		find("actions").hidden = !saved;
		remove.hidden = !saved;
		load.disabled = remove.disabled = saving;
		info.textContent = saving
			? "Saving the draft. Keep this tab open until saving finishes."
			: saved
				? `${saved.title} · ${new Date(saved.revision).toLocaleString()}`
				: "One draft in this browser. Opening another file pauses autosave. Save a project for a permanent copy.";
	}
	function fail(error) {
		toggle.checked = false;
		pending = null;
		writing = false;
		render();
		info.textContent = `${error.message} Use Save project to keep a copy.`;
		find("state").textContent = "Paused";
	}
	async function flush() {
		clearTimeout(timer);
		if (writing || !pending) return;
		const step = pending;
		pending = null;
		writing = true;
		try {
			const data = JSON.parse(step.data);
			const file = serialize(data, step.source, step.maps);
			saved = await record(db, "save", saved?.revision, {
				title: data.title.trim() || "Untitled scene",
				file,
			});
			writing = false;
			render();
			if (pending) flush();
		} catch (error) {
			fail(error);
		}
	}
	function changed() {
		if (!toggle.checked) return;
		pending = current();
		clearTimeout(timer);
		timer = setTimeout(flush, 900);
		render();
	}
	function pause() {
		if (!toggle.checked) return;
		toggle.checked = false;
		flush();
		render();
	}
	toggle.onchange = () => {
		if (toggle.checked) changed();
		flush();
		render();
	};
	load.onclick = async () => {
		load.disabled = remove.disabled = true;
		try {
			const buffer = await record(db, "load", saved.revision);
			if (!(buffer instanceof ArrayBuffer))
				throw new Error("Cannot read the draft.");
			toggle.checked = await restore(new File([buffer], "draft.web3d"));
			render();
		} catch (error) {
			fail(error);
		}
	};
	remove.onclick = async () => {
		if (
			!confirm(
				"Delete the local draft and turn off autosave? The current scene will stay open.",
			)
		)
			return;
		toggle.checked = false;
		load.disabled = remove.disabled = toggle.disabled = true;
		try {
			await record(db, "delete", saved.revision);
			saved = undefined;
			render();
			toggle.focus();
		} catch (error) {
			fail(error);
		}
	};
	open()
		.then(async (database) => {
			db = database;
			db.onversionchange = () => db.close();
			saved = await record(db, "inspect");
			render();
		})
		.catch(() => {
			db = null;
			fail(new Error("Storage is unavailable in this browser."));
		});
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) flush();
	});
	window.addEventListener("pagehide", flush);
	return { changed, pause };
}
