import { describe, expect, it } from "vitest";
import { buildModelEntries, createModelsSource } from "../src/sources/models.ts";
import type { ModelEntry } from "../src/types.ts";

const catalog: ModelEntry[] = [
	{ provider: "anthropic", id: "claude-opus-4-5", name: "Claude Opus 4.5" },
	{ provider: "anthropic", id: "claude-haiku-4", name: "Claude Haiku 4" },
	{ provider: "openai", id: "gpt-5", name: "GPT-5" },
];

describe("buildModelEntries", () => {
	it("unions scoped models first with the available catalog, deduped by provider/id", () => {
		const entries = buildModelEntries(
			() => catalog,
			[{ model: { provider: "openai", id: "gpt-5", name: "GPT-5 scoped" } }],
		);
		expect(entries).toEqual([
			{ provider: "openai", id: "gpt-5", name: "GPT-5 scoped" },
			{ provider: "anthropic", id: "claude-opus-4-5", name: "Claude Opus 4.5" },
			{ provider: "anthropic", id: "claude-haiku-4", name: "Claude Haiku 4" },
		]);
	});

	it("passes through the catalog when nothing is scoped", () => {
		expect(buildModelEntries(() => catalog, [])).toEqual(catalog);
	});
});

describe("createModelsSource", () => {
	const source = createModelsSource(() => catalog);
	const options = (query: string) => ({ signal: new AbortController().signal, limit: 8 });

	it("always emits exact backticked provider/id values", async () => {
		const items = await source.search("", options(""));
		expect(items.map((item) => item.value)).toEqual([
			"`anthropic/claude-opus-4-5`",
			"`anthropic/claude-haiku-4`",
			"`openai/gpt-5`",
		]);
		expect(items.map((item) => item.label)).toEqual([
			"anthropic/claude-opus-4-5",
			"anthropic/claude-haiku-4",
			"openai/gpt-5",
		]);
	});

	it("describes with display name and provider", async () => {
		const items = await source.search("", options(""));
		expect(items[0]?.description).toBe("Claude Opus 4.5 (anthropic)");
	});

	it("matches on provider, id, and display name", async () => {
		const byId = await source.search("opus", options("opus"));
		expect(byId.map((item) => item.value)).toEqual(["`anthropic/claude-opus-4-5`"]);
		const byName = await source.search("gpt", options("gpt"));
		expect(byName.map((item) => item.value)).toEqual(["`openai/gpt-5`"]);
		const none = await source.search("gemini", options("gemini"));
		expect(none).toEqual([]);
	});
});
