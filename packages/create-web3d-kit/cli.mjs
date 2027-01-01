#!/usr/bin/env node
import {
	existsSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sources } from "./template.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const usage = "Usage: create-web3d-kit [new-folder] (default: my-web3d-site)";

function loadTemplate() {
	// pack.mjs only exists in a source checkout or downloaded source archive.
	const local = existsSync(join(here, "pack.mjs"));
	const root = resolve(here, "../..");
	const snapshot = local
		? null
		: JSON.parse(readFileSync(join(here, "dist/snapshot.json"), "utf8"));
	const files = new Map();
	for (const name of sources) {
		if (local) {
			let path = root;
			for (const part of name.split("/")) {
				path = join(path, part);
				if (lstatSync(path).isSymbolicLink())
					throw new Error(`Refusing linked template path: ${name}`);
			}
			if (!lstatSync(path).isFile())
				throw new Error(`Expected a regular file: ${name}`);
			files.set(name, readFileSync(path));
		} else {
			files.set(name, Buffer.from(snapshot[name], "base64"));
		}
	}
	return files;
}

function create(folder) {
	const target = resolve(folder);
	const name = basename(target);
	if (
		!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(name) ||
		/^(con|prn|aux|nul|com\d|lpt\d|node_modules)$/i.test(name)
	) {
		throw new Error(
			"Use a new folder name like my-scene (lowercase letters, numbers, - or _).",
		);
	}
	const files = loadTemplate();
	const pkg = JSON.parse(files.get("package.json"));
	const lock = JSON.parse(files.get("package-lock.json"));
	pkg.name = lock.name = lock.packages[""].name = name;
	pkg.private = true;
	const { model, build, dev, preview, glb, test, lint, check } = pkg.scripts;
	pkg.scripts = { model, build, dev, preview, glb, test, lint, check };
	files.set("package.json", `${JSON.stringify(pkg, null, "\t")}\n`);
	files.set("package-lock.json", `${JSON.stringify(lock, null, 2)}\n`);
	files.set("README.md", readFileSync(join(here, "STARTER.md")));
	files.set(
		".gitignore",
		"node_modules/\ndist/\ntest-results/\nplaywright-report/\n.env*\n*.log\n*.pem\n*.key\n.DS_Store\n",
	);

	// Reserve a fresh folder, including when another process races this one.
	mkdirSync(target);
	for (const [path, data] of files) {
		const destination = join(target, path);
		mkdirSync(dirname(destination), { recursive: true });
		writeFileSync(destination, data, { flag: "wx" });
	}
	console.log(
		`Created ${name}. From the new folder, run\n\n  npm ci --ignore-scripts\n  npm run dev\n`,
	);
}

const args = process.argv.slice(2);
try {
	if (args.length > 1) throw new Error(usage);
	if (args[0] === "--help" || args[0] === "-h") console.log(usage);
	else if (args[0] === "--version" || args[0] === "-v")
		console.log(JSON.parse(readFileSync(join(here, "package.json"))).version);
	else if (args[0]?.startsWith("-")) throw new Error(usage);
	else create(args[0] ?? "my-web3d-site");
} catch (error) {
	console.error(
		error.code === "EEXIST"
			? "Destination already exists. Choose a new folder."
			: error.message,
	);
	process.exitCode = 1;
}
