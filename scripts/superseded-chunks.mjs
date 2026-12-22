// Keeps the chunks a rebuild replaces importable by Pi sessions that still run the replaced build.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Longer than sessions are known to run.
const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Delete the files in `chunksDir` that were first left out of a build over 14 days ago. The directory holds this
 * build's `emitted` files beside those of earlier builds; `recordPath` stores when each of the latter was left out.
 */
export function pruneSupersededChunks(chunksDir, emitted, recordPath, now = Date.now()) {
	const previous = existsSync(recordPath) ? JSON.parse(readFileSync(recordPath, "utf8")) : {};
	const superseded = {};
	for (const name of readdirSync(chunksDir)) {
		if (emitted.has(name)) continue;
		const since = previous[name] ?? now;
		if (now - since > RETENTION_MS) rmSync(join(chunksDir, name));
		else superseded[name] = since;
	}
	writeFileSync(recordPath, `${JSON.stringify(superseded, null, "\t")}\n`);
}
