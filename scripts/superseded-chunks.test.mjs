// Exercises chunk retention across rebuilds without running the bundler.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pruneSupersededChunks } from "./superseded-chunks.mjs";

const DAY = 24 * 60 * 60 * 1000;

test("a replaced build's chunks stay until 14 days after they were first left out of a build", (t) => {
	const directory = mkdtempSync(join(tmpdir(), "pi-superseded-chunks-"));
	t.after(() => rmSync(directory, { recursive: true, force: true }));
	const chunks = join(directory, "chunks");
	mkdirSync(chunks);
	const buildOnDay = (day, ...emitted) => {
		for (const name of emitted) writeFileSync(join(chunks, name), "");
		pruneSupersededChunks(chunks, new Set(emitted), join(directory, "superseded-chunks.json"), day * DAY);
		return readdirSync(chunks).sort();
	};

	// The first build ran for 30 days: its age when replaced must not count.
	assert.deepEqual(buildOnDay(0, "a.js", "shared.js"), ["a.js", "shared.js"]);
	assert.deepEqual(buildOnDay(30, "b.js", "shared.js"), ["a.js", "b.js", "shared.js"]);
	assert.deepEqual(buildOnDay(40, "c.js"), ["a.js", "b.js", "c.js", "shared.js"]);
	assert.deepEqual(buildOnDay(45, "c.js"), ["b.js", "c.js", "shared.js"]);
	// A chunk that is emitted again is current: its next replacement starts a new period.
	assert.deepEqual(buildOnDay(50, "shared.js"), ["b.js", "c.js", "shared.js"]);
	assert.deepEqual(buildOnDay(60, "d.js"), ["c.js", "d.js", "shared.js"]);
	assert.deepEqual(buildOnDay(74, "d.js"), ["d.js", "shared.js"]);
	assert.deepEqual(buildOnDay(75, "d.js"), ["d.js"]);
});
