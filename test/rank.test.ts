import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { normalizeConfig } from "../src/config.ts";
import { FrecencyStore } from "../src/frecency.ts";
import { rankSources, searchCatalog, scoreItem } from "../src/rank.ts";
import type { CompletionItem, CmpConfig, SearchOptions, Source } from "../src/types.ts";
import { makeSkill } from "./helpers.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-rank-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function item(partial: Partial<CompletionItem> & { value: string }): CompletionItem {
	return {
		label: partial.label ?? partial.value,
		description: partial.description,
		source: partial.source ?? "skills",
		searchText: partial.searchText ?? partial.label ?? partial.value,
		value: partial.value,
	};
}

function staticSource(id: Source["id"], items: CompletionItem[]): Source {
	return {
		id,
		search: vi.fn(async (query: string, options: SearchOptions) => {
			const filtered = query === "" ? items : items.filter((entry) => entry.searchText.includes(query));
			return filtered.slice(0, options.limit);
		}),
	};
}

function makeRankOptions(config?: CmpConfig, frecency = new FrecencyStore(join(root, "rank.json"), { now: () => 0 })) {
	return {
		signal: new AbortController().signal,
		config: config ?? normalizeConfig(undefined),
		frecency,
	};
}

describe("searchCatalog", () => {
	const options = (query: string, limit = 8): SearchOptions => ({ signal: new AbortController().signal, limit });

	it("returns catalog order for empty query, capped at limit", () => {
		const items = [item({ value: "a" }), item({ value: "b" }), item({ value: "c" })];
		expect(searchCatalog(items, "", options("", 2))).toEqual([items[0], items[1]]);
	});

	it("returns empty on aborted signal", () => {
		const controller = new AbortController();
		controller.abort();
		expect(searchCatalog([item({ value: "a" })], "", { signal: controller.signal, limit: 8 })).toEqual([]);
	});

	it("keeps only fuzzy matches, best first", () => {
		const items = [
			item({ value: "alpha-beta", searchText: "alpha-beta" }),
			item({ value: "alpha", searchText: "alpha" }),
			item({ value: "other", searchText: "other" }),
		];
		const result = searchCatalog(items, "alpha", options("alpha"));
		expect(result.map((entry) => entry.value)).toEqual(["alpha", "alpha-beta"]);
	});
});

describe("scoreItem", () => {
	const frecency = new FrecencyStore(join(root, "score.json"), { now: () => 0 });

	it("drops non-matching items on non-empty query", () => {
		const config = normalizeConfig(undefined);
		expect(scoreItem(item({ value: "x", searchText: "other" }), "deploy", frecency, config)).toBeUndefined();
	});

	it("prefers exact matches over partial matches", () => {
		const config = normalizeConfig(undefined);
		const exact = scoreItem(item({ value: "deploy", searchText: "deploy" }), "deploy", frecency, config)!;
		const partial = scoreItem(item({ value: "deploy-now", searchText: "deploy-now" }), "deploy", frecency, config)!;
		expect(exact).toBeGreaterThan(partial);
	});

	it("breaks fuzzy ties by priority (lower wins)", () => {
		const config = normalizeConfig(undefined);
		const first = scoreItem(item({ value: "a", searchText: "same" }), "", frecency, config)!;
		const second = scoreItem(item({ value: "b", source: "snippets", searchText: "same" }), "", frecency, config)!;
		expect(first).toBeGreaterThan(second);
	});

	it("adds a frecency boost", () => {
		const config = normalizeConfig(undefined);
		frecency.record("used");
		const boosted = scoreItem(item({ value: "used", searchText: "same" }), "", frecency, config)!;
		const plain = scoreItem(item({ value: "unused", searchText: "same" }), "", frecency, config)!;
		expect(boosted).toBeGreaterThan(plain);
	});
});

describe("rankSources", () => {
	it("merges all enabled sources", async () => {
		const sources = [
			staticSource("skills", [item({ value: "$skill:deploy ", searchText: "deploy" })]),
			staticSource("models", [item({ value: "anthropic/claude", searchText: "anthropic/claude claude" })]),
		];
		const result = await rankSources(sources, "", makeRankOptions());
		expect(result.map((entry) => entry.value)).toEqual(["$skill:deploy ", "anthropic/claude"]);
	});

	it("skips disabled sources", async () => {
		const skills = staticSource("skills", [item({ value: "$skill:deploy " })]);
		const spy = vi.spyOn(skills, "search");
		const config = normalizeConfig({ sources: { skills: { enabled: false } } });
		const result = await rankSources([skills], "", makeRankOptions(config));
		expect(result).toEqual([]);
		expect(spy).not.toHaveBeenCalled();
	});

	it("dedupes by value keeping the highest score", async () => {
		const sources = [
			staticSource("skills", [item({ value: "dup", searchText: "dup" })]),
			staticSource("snippets", [item({ value: "dup", source: "snippets", searchText: "dup" })]),
		];
		const result = await rankSources(sources, "", makeRankOptions());
		expect(result).toHaveLength(1);
		expect(result[0]?.source).toBe("skills");
	});

	it("caps total items at maxTotalItems", async () => {
		const items = Array.from({ length: 12 }, (_, i) => item({ value: `v${i}`, searchText: `v${i}` }));
		const config = normalizeConfig({ maxTotalItems: 3 });
		const result = await rankSources([staticSource("skills", items)], "", makeRankOptions(config));
		expect(result).toHaveLength(3);
	});

	it("enforces per-source cap even when a source ignores the limit", async () => {
		const items = Array.from({ length: 10 }, (_, i) => item({ value: `s${i}`, searchText: `s${i}` }));
		const source: Source = { id: "skills", search: async () => items };
		const config = normalizeConfig({ maxItemsPerSource: 4, maxTotalItems: 10 });
		const result = await rankSources([source], "", makeRankOptions(config));
		expect(result).toHaveLength(4);
	});

	it("orders by frecency on empty query across sources", async () => {
		const frecency = new FrecencyStore(join(root, "order.json"), { now: () => 0 });
		frecency.record("popular");
		frecency.record("popular");
		frecency.record("popular");
		frecency.record("rare");
		const sources = [
			staticSource("snippets", [item({ value: "popular", source: "snippets", searchText: "popular" })]),
			staticSource("skills", [
				item({ value: "never", searchText: "never" }),
				item({ value: "rare", searchText: "rare" }),
			]),
		];
		const result = await rankSources(sources, "", makeRankOptions(normalizeConfig(undefined), frecency));		expect(result.map((entry) => entry.value)).toEqual(["popular", "rare", "never"]);
	});

	it("ignores failing sources instead of throwing", async () => {
		const failing: Source = { id: "skills", search: async () => Promise.reject(new Error("boom")) };
		const healthy = staticSource("models", [item({ value: "m1", source: "models", searchText: "m1" })]);
		const result = await rankSources([failing, healthy], "", makeRankOptions());
		expect(result.map((entry) => entry.value)).toEqual(["m1"]);
	});

	it("ranks skill items by fuzzy score with the source value format", async () => {
		const baseDir = join(root, "skills-src");
		const skills = [makeSkill("deploy", baseDir, "ship it"), makeSkill("database", baseDir, "db tools")];
		const source = staticSource("skills", skills.map((skill) => item({
			value: `$skill:${skill.name} `,
			searchText: `${skill.name} ${skill.description}`,
		})));
		const result = await rankSources([source], "deploy", makeRankOptions());
		expect(result[0]?.value).toBe("$skill:deploy ");
	});
});
