import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfig, normalizeConfig } from "../src/config.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-config-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const DEFAULTS = {
	sources: {
		skills: { enabled: true, priority: 1 },
		subagents: { enabled: true, priority: 1 },
		models: { enabled: true, priority: 1 },
		snippets: { enabled: true, priority: 2 },
		templates: { enabled: true, priority: 1 },
	},
	maxItemsPerSource: 8,
	maxTotalItems: 8,
};

describe("normalizeConfig", () => {
	it("returns defaults for undefined input", () => {
		expect(normalizeConfig(undefined)).toEqual(DEFAULTS);
		expect(normalizeConfig(null)).toEqual(DEFAULTS);
	});

	it("returns defaults for non-object input", () => {
		expect(normalizeConfig("x")).toEqual(DEFAULTS);
		expect(normalizeConfig(42)).toEqual(DEFAULTS);
	});

	it("applies valid overrides only", () => {
		const config = normalizeConfig({
			sources: {
				skills: { enabled: false, priority: 3 },
				snippets: { enabled: false },
			},
			maxItemsPerSource: 5,
			maxTotalItems: 6,
		});
		expect(config.sources.skills).toEqual({ enabled: false, priority: 3 });
		expect(config.sources.snippets).toEqual({ enabled: false, priority: 2 });
		expect(config.sources.models).toEqual({ enabled: true, priority: 1 });
		expect(config.maxItemsPerSource).toBe(5);
		expect(config.maxTotalItems).toBe(6);
	});

	it("falls back per-field on malformed entries", () => {
		const config = normalizeConfig({
			sources: {
				skills: { enabled: "yes", priority: 0 },
				models: { priority: -2 },
				bogus: { enabled: false },
			},
			maxItemsPerSource: 0,
			maxTotalItems: "8",
		});
		expect(config.sources.skills).toEqual({ enabled: true, priority: 1 });
		expect(config.sources.models).toEqual({ enabled: true, priority: 1 });
		expect(config.maxItemsPerSource).toBe(8);
		expect(config.maxTotalItems).toBe(8);
	});

	it("does not leak overrides into later defaults", () => {
		const first = normalizeConfig({ sources: { skills: { enabled: false } } });
		expect(first.sources.skills!.enabled).toBe(false);
		const second = normalizeConfig(undefined);
		expect(second.sources.skills!.enabled).toBe(true);
	});
});

describe("loadConfig", () => {
	it("returns defaults when the file is missing", () => {
		expect(loadConfig(join(root, "absent.json"))).toEqual(DEFAULTS);
	});

	it("returns defaults on malformed JSON", () => {
		const filePath = join(root, "broken.json");
		writeFileSync(filePath, "{ not json");
		expect(loadConfig(filePath)).toEqual(DEFAULTS);
	});

	it("loads valid overrides", () => {
		const filePath = join(root, "valid.json");
		writeFileSync(
			filePath,
			JSON.stringify({ sources: { subagents: { enabled: false } }, maxItemsPerSource: 4 }),
		);
		const config = loadConfig(filePath);
		expect(config.sources.subagents!.enabled).toBe(false);
		expect(config.maxItemsPerSource).toBe(4);
		expect(config.sources.skills!.enabled).toBe(true);
	});
});
