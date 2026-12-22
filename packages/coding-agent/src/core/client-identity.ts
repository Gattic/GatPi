import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type ClientIdentity, PI_ATTRIBUTION } from "@earendil-works/pi-ai";
import type { GoogleAiUltraClient } from "@earendil-works/pi-ai/providers/google-ai-ultra";
import { VERSION } from "../config.ts";

/** File in the agent directory holding the Google AI Ultra plan's OAuth client: `{"clientId": …, "clientSecret": …}`. */
export const GOOGLE_AI_ULTRA_CLIENT_FILE = "google-ai-ultra-oauth.json";

/**
 * The Google `Desktop app` OAuth client for the Google AI Ultra plan sign-in, read from `agentDir`. Google approves each
 * app's client separately and upstream pi's client is approved for pi only, so this fork ships none: each machine
 * supplies one in {@link GOOGLE_AI_ULTRA_CLIENT_FILE}. Without the file there is no client and no provider.
 */
export async function readGoogleAiUltraClient(agentDir: string): Promise<GoogleAiUltraClient | undefined> {
	const path = join(agentDir, GOOGLE_AI_ULTRA_CLIENT_FILE);
	let text: string;
	try {
		text = await readFile(path, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
		throw error;
	}
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch (error) {
		throw new Error(`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
	}
	const { clientId, clientSecret } = (value ?? {}) as Partial<Record<keyof GoogleAiUltraClient, unknown>>;
	if (typeof clientId !== "string" || !clientId.trim() || typeof clientSecret !== "string" || !clientSecret.trim()) {
		throw new Error(`${path} must hold {"clientId": "<client id>", "clientSecret": "<client secret>"}`);
	}
	return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
}

/**
 * How pi's requests identify it to providers: a detailed `User-Agent` with pi's version, and attribution to pi as a
 * CLI agent.
 */
export function getClientIdentity(): ClientIdentity {
	return {
		userAgent: "detailed",
		version: VERSION,
		client: "pi-coding-agent",
		attribution: PI_ATTRIBUTION,
	};
}
