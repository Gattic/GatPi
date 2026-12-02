/**
 * Symlink helpers for tests that must also run on Windows.
 *
 * A file symlink on Windows needs Developer Mode or an elevated process, so tests that need one are gated on a
 * capability probe instead of on the platform: they still run on Windows hosts that allow it (CI runners do).
 * A directory link can always be a junction, which needs no privilege and which realpath and readdir treat like a
 * directory symlink.
 */
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Link type for directory links; pass as the third argument of `symlinkSync`. */
export const DIR_LINK_TYPE: "dir" | "junction" = process.platform === "win32" ? "junction" : "dir";

function probeFileSymlinks(): boolean {
	const root = mkdtempSync(join(tmpdir(), "pi-symlink-probe-"));
	try {
		const target = join(root, "target.txt");
		writeFileSync(target, "probe");
		symlinkSync(target, join(root, "link.txt"));
		return true;
	} catch {
		return false;
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

/** Whether this host lets the test process create file symlinks. Always true off Windows. */
export const fileSymlinksAvailable: boolean = probeFileSymlinks();
