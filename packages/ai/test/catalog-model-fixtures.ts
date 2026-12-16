import { buildCatalog } from "../catalog/build.ts";
import openai from "../catalog/providers/openai.ts";
import zai from "../catalog/providers/zai.ts";
import type { ModelsDevV2Model } from "../catalog/sources/models-dev.ts";
import { hasApi } from "../src/models.ts";
import type { Api, Model } from "../src/types.ts";

// Keep the upstream inputs stable, not the compat flags, effort mappings or prices under test.
function chat(id: string, effort?: ModelsDevV2Model["capabilities"]["reasoning"]["effort"]): ModelsDevV2Model {
	return {
		id,
		name: id,
		type: "chat",
		modalities: { input: ["text"], output: ["text"] },
		capabilities: { tools: { supported: true }, reasoning: { supported: true, effort } },
		limit: { context: 128_000, output: 8192 },
		api: {},
	};
}

const gpt5Ids = ["gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-5-pro"];
const openaiModels: Record<string, ModelsDevV2Model> = {};
for (const id of gpt5Ids) {
	openaiModels[id] = {
		...chat(id, id === "gpt-5-pro" ? ["high"] : ["minimal", "low", "medium", "high"]),
		api: { responses: { base_url: "https://api.openai.com/v1" } },
	};
}

const planModels = {
	"glm-4.7": chat("glm-4.7"),
	"glm-5-turbo": chat("glm-5-turbo"),
	"glm-5.2": chat("glm-5.2", ["high", "max"]),
	"glm-5.2-highspeed": chat("glm-5.2-highspeed", ["high", "max"]),
};
const catalog = buildCatalog(
	[openai, zai],
	{
		modelsDev: {
			openai: { models: openaiModels },
			"zai-coding-plan": { models: planModels },
			zai: {
				models: {
					"glm-5.2": {
						...planModels["glm-5.2"],
						cost: { text: { input: { price: 1.4, cache: { read: 0.26 } }, output: { price: 4.4 } } },
					},
				},
			},
		},
		modelsDevDecisions: {},
		openRouter: { chat: [], images: [], classifiers: [] },
		aiGateway: { chat: [], classifiers: [] },
		nvidiaModelIds: new Map(),
		radius: { chat: [], images: [], classifiers: [] },
	},
	true,
);

function fixture<TApi extends Api>(provider: string, id: string, api: TApi): Model<TApi> {
	const model = catalog[provider].chat.find((entry) => entry.id === id);
	if (!model || !hasApi(model, api)) throw new Error(`Expected ${provider}/${id} on ${api}`);
	return model;
}

export const gpt5Fixtures = gpt5Ids.map((id) => fixture("openai", id, "openai-responses"));

export function zaiFixture(id: keyof typeof planModels): Model<"openai-completions"> {
	return fixture("zai", id, "openai-completions");
}
