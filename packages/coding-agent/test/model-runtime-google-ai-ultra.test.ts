import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryModelsStore } from "@earendil-works/pi-ai";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthStorage } from "../src/core/auth-storage.ts";
import { GOOGLE_AI_ULTRA_CLIENT_FILE } from "../src/core/client-identity.ts";
import { ModelRuntime } from "../src/core/model-runtime.ts";

describe("Google AI Ultra plan client", () => {
	let agentDir: string;

	beforeEach(() => {
		agentDir = mkdtempSync(join(tmpdir(), "pi-google-ai-ultra-"));
	});

	afterEach(() => {
		rmSync(agentDir, { recursive: true, force: true });
	});

	const create = () =>
		ModelRuntime.create({
			credentials: AuthStorage.inMemory(),
			modelsStore: new InMemoryModelsStore(),
			modelsPath: join(agentDir, "models.json"),
			allowModelNetwork: false,
			refreshOnCreate: false,
		});

	it("registers no provider without a client file", async () => {
		const runtime = await create();
		expect(runtime.getProvider("google-ai-ultra")).toBeUndefined();
	});

	it("registers the provider with the client from the agent directory", async () => {
		writeFileSync(
			join(agentDir, GOOGLE_AI_ULTRA_CLIENT_FILE),
			JSON.stringify({ clientId: "client.apps.googleusercontent.com", clientSecret: "secret" }),
		);
		const runtime = await create();
		const provider = runtime.getProvider("google-ai-ultra");
		expect(provider?.auth.oauth?.loginLabel).toBe("Sign in with Google (AI Ultra)");
		expect(runtime.getModel("google-ai-ultra", "gemini-4-neon")).toBeDefined();
	});

	it("reports a file without both values and leaves the provider out", async () => {
		const file = join(agentDir, GOOGLE_AI_ULTRA_CLIENT_FILE);
		writeFileSync(file, JSON.stringify({ clientId: "client.apps.googleusercontent.com" }));
		const runtime = await create();
		expect(runtime.getProvider("google-ai-ultra")).toBeUndefined();
		expect(runtime.getError()).toContain(`Google AI Ultra plan client: ${file} must hold`);
	});

	it("reports a file that is not JSON", async () => {
		const file = join(agentDir, GOOGLE_AI_ULTRA_CLIENT_FILE);
		writeFileSync(file, "{");
		const runtime = await create();
		expect(runtime.getProvider("google-ai-ultra")).toBeUndefined();
		expect(runtime.getError()).toContain(`${file} is not valid JSON`);
	});
});
