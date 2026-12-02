#!/usr/bin/env node
// Point this checkout's workspace links at its own packages.
//
// A Git worktree can share another tree's node_modules (a directory of per-entry
// links to it, or a symlinked scope directory). Every @earendil-works/* package
// and @todo/app then resolves from that other tree, so the same package loads
// twice: chord once from packages/chord/src by the example's relative imports,
// once from the other tree by package name. Chord's contract registry is a
// module-level WeakMap, so a handle declared through one copy is refused by the
// other ("todo.todos: not a declared contract"), and tsc reports the two copies
// as incompatible types (TuiScope). packages/tui fails the same way on its
// native module's identity.
//
// This script makes the workspace packages resolve to ./packages/*, keeps every
// third-party entry of @earendil-works, points @todo/app at the tutorial package,
// and verifies that each package has one instance inside the checkout. It
// changes node_modules only, never a tracked file, and is idempotent.
//
// Directory links are junctions on Windows, which need no privilege; elsewhere
// they are relative directory symlinks, so the checkout stays relocatable.
import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WINDOWS = process.platform === "win32";
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const modules = join(root, "node_modules");

/** npm package name -> directory under packages/ (root package.json workspaces). */
const WORKSPACE_PACKAGES = [
	["chord", "chord"],
	["pi-agent-core", "agent"],
	["pi-ai", "ai"],
	["pi-codemode", "codemode"],
	["pi-coding-agent", "coding-agent"],
	["pi-durable", "durable"],
	["pi-env", "env"],
	["pi-evals", "evals"],
	["pi-mcp", "mcp"],
	["pi-schema", "schema"],
	["pi-telemetry", "telemetry"],
	["pi-tui", "tui"],
];

/** The tutorial package is a workspace of its own, outside packages/*. */
const TODO_APP = "packages/chord/test/examples/61-tutorial";

function fail(message) {
	console.error(`fix-module-links: ${message}`);
	process.exit(1);
}

/**
 * One link from `linkPath` to `target`: a junction on Windows (absolute, no privilege needed),
 * a relative symlink elsewhere. An existing entry is replaced only when it is a link; a real
 * directory there is a package this script must not delete.
 */
function link(linkPath, target) {
	const existing = lstatSync(linkPath, { throwIfNoEntry: false });
	if (existing && !existing.isSymbolicLink()) fail(`${linkPath} is not a link; refusing to replace it`);
	if (existing) rmSync(linkPath, { force: true });
	const directory = statSync(target).isDirectory();
	if (WINDOWS && directory) symlinkSync(target, linkPath, "junction");
	else symlinkSync(relative(dirname(linkPath), target), linkPath, directory ? "dir" : "file");
}

/**
 * A scope directory another tree owns arrives as a link. Replace it with a real directory,
 * keeping each entry as a link to what it already resolved to, so third-party packages keep
 * coming from the install that provides them.
 */
function materializeScope(scope) {
	const existing = lstatSync(scope, { throwIfNoEntry: false });
	if (!existing || !existing.isSymbolicLink()) {
		mkdirSync(scope, { recursive: true });
		return;
	}
	const target = realpathSync(scope);
	rmSync(scope, { force: true });
	mkdirSync(scope, { recursive: true });
	for (const entry of readdirSync(target)) link(join(scope, entry), realpathSync(join(target, entry)));
}

function linkWorkspaces() {
	materializeScope(join(modules, "@earendil-works"));
	for (const [name, dir] of WORKSPACE_PACKAGES) link(join(modules, "@earendil-works", name), join(root, "packages", dir));
	materializeScope(join(modules, "@todo"));
	link(join(modules, "@todo", "app"), join(root, TODO_APP));
}

/** A package whose link leaves the checkout is a second instance of it. */
function expectInside(name, actual, expected) {
	if (!statSync(actual, { throwIfNoEntry: false })?.isDirectory()) fail(`${name} does not resolve to a directory (${actual})`);
	const resolved = realpathSync(actual);
	const wanted = realpathSync(expected);
	if (resolved !== wanted) fail(`${name} resolves to ${resolved}, expected ${wanted}`);
}

/** Resolve a package from `cwd` with source conditions, as the tutorial and its plugins load it. */
function resolveFrom(cwd, specifier) {
	const result = spawnSync(process.execPath, ["--conditions=source", "-e", `process.stdout.write(require.resolve(${JSON.stringify(specifier)}))`], { cwd, encoding: "utf8" });
	if (result.status !== 0) fail(`cannot resolve ${specifier} from ${cwd}: ${result.stderr.trim()}`);
	return result.stdout;
}

function verify() {
	for (const [name, dir] of WORKSPACE_PACKAGES) expectInside(`@earendil-works/${name}`, join(modules, "@earendil-works", name), join(root, "packages", dir));
	expectInside("@todo/app", join(modules, "@todo", "app"), join(root, TODO_APP));

	// Chord is imported relatively by the tutorial and by name through its plugins, so both roots
	// must reach the same module.
	const chordFromRoot = resolveFrom(root, "@earendil-works/chord");
	const chordFromExample = resolveFrom(join(root, TODO_APP), "@earendil-works/chord");
	if (chordFromRoot !== chordFromExample) fail(`@earendil-works/chord resolves to two paths: ${chordFromRoot} and ${chordFromExample}`);
	if (!chordFromRoot.startsWith(join(root, "packages", "chord") + sep)) fail(`@earendil-works/chord resolves outside this checkout: ${chordFromRoot}`);

	const todoApp = resolveFrom(join(root, TODO_APP), "@todo/app/v1");
	if (!todoApp.startsWith(join(root, TODO_APP) + sep)) fail(`@todo/app/v1 resolves outside this checkout: ${todoApp}`);

	console.log(`workspace links fixed: ${WORKSPACE_PACKAGES.length} packages, @todo/app`);
	console.log(`@earendil-works/chord -> ${chordFromRoot}`);
	console.log(`@todo/app/v1 -> ${todoApp}`);
}

linkWorkspaces();
verify();
