import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
	lstatSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sources } from "./template.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const git = (...args) =>
	execFileSync("git", args, { cwd: root, maxBuffer: 40 * 1024 * 1024 });
const entries = new Map();
for (const row of git("ls-files", "--stage", "-z", "--", ...sources)
	.toString()
	.split("\0")) {
	const [meta, name] = row.split("\t");
	if (!name) continue;
	const [mode, hash, stage] = meta.split(" ");
	if (stage !== "0" || !/^100(644|755)$/.test(mode))
		throw new Error(`Expected a tracked regular file: ${name}`);
	entries.set(name, hash);
}

// Use the index's immutable blobs. Modified or missing inputs require review.
git("diff", "--exit-code", "--quiet", "--", ...sources);
const hashes = sources.map((name) => {
	const hash = entries.get(name);
	if (!hash)
		throw new Error(`Review and stage this input before packing: ${name}`);
	return hash;
});
// A single Git process keeps pack time independent of process startup cost
// on Windows. Each blob has a "<hash> blob <length>\n" header and trailing LF.
const data = execFileSync("git", ["cat-file", "--batch"], {
	cwd: root,
	input: `${hashes.join("\n")}\n`,
	maxBuffer: 128 * 1024 * 1024,
});
const snapshot = {};
let cursor = 0;
for (const [i, name] of sources.entries()) {
	const end = data.indexOf(10, cursor);
	const [hash, type, size] = data.toString("ascii", cursor, end).split(" ");
	const next = end + 1 + Number(size);
	if (hash !== hashes[i] || type !== "blob" || data[next] !== 10)
		throw new Error(`Cannot pack source file: ${name}`);
	snapshot[name] = data.toString("base64", end + 1, next);
	cursor = next + 1;
}
const pkg = JSON.parse(readFileSync(join(here, "package.json")));
const starter = JSON.parse(Buffer.from(snapshot["package.json"], "base64"));
const lock = JSON.parse(Buffer.from(snapshot["package-lock.json"], "base64"));
if (
	starter.version !== pkg.version ||
	lock.version !== pkg.version ||
	lock.packages[""].version !== pkg.version
)
	throw new Error(
		"Align the CLI, starter and lockfile versions before packing.",
	);
if (
	pkg.license !== "MIT" ||
	starter.license !== pkg.license ||
	snapshot.LICENSE !== readFileSync(join(here, "LICENSE"), "base64")
)
	throw new Error("Check the CLI and starter MIT notices before packing.");

// Store exact bytes in one file so npm cannot omit the project's lockfile.
const dir = join(here, "dist");
mkdirSync(dir, { recursive: true });
if (lstatSync(dir).isSymbolicLink())
	throw new Error("Refusing a linked pack directory.");
const temp = join(dir, `${randomUUID()}.tmp`);
writeFileSync(temp, JSON.stringify(snapshot), { flag: "wx" });
renameSync(temp, join(dir, "snapshot.json"));
