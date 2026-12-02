import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createSnippetsSource, loadSnippets, parseSnippets } from "../src/sources/snippets.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-snippets-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const readFile = (path: string) => readFileSync(path, "utf8");

describe("parseSnippets", () => {
	it("accepts valid entries", () => {
		const snippets = parseSnippets([
			{ name: "review-checklist", description: "Checklist", body: "line one\nline two" },
			{ name: "bare", body: "just body" },
		]);
		expect(snippets).toEqual([
			{ name: "review-checklist", description: "Checklist", body: "line one\nline two" },
			{ name: "bare", description: undefined, body: "just body" },
		]);
	});

	it("skips invalid entries silently", () => {
		const snippets = parseSnippets([
			null,
			42,
			{ name: "", body: "x" },
			{ name: "no-body" },
			{ name: "num-body", body: 3 },
			{ name: "ok", body: "fine" },
		]);
		expect(snippets).toEqual([{ name: "ok", description: undefined, body: "fine" }]);
	});

	it("returns empty for non-arrays", () => {
		expect(parseSnippets({ name: "x" })).toEqual([]);
		expect(parseSnippets(undefined)).toEqual([]);
	});
});

describe("loadSnippets", () => {
	it("loads bodies verbatim from the JSON file", () => {
		const filePath = join(root, "snippets.json");
		writeFileSync(
			filePath,
			JSON.stringify([{ name: "checklist", description: "Multi-line", body: "step a\nstep b" }]),
		);
		expect(loadSnippets(filePath, readFile)).toEqual([
			{ name: "checklist", description: "Multi-line", body: "step a\nstep b" },
		]);
	});

	it("returns empty on missing or malformed files", () => {
		expect(loadSnippets(join(root, "absent.json"), readFile)).toEqual([]);
		const bad = join(root, "bad.json");
		writeFileSync(bad, "][");
		expect(loadSnippets(bad, readFile)).toEqual([]);
	});
});

describe("createSnippetsSource", () => {
	const source = createSnippetsSource(() => [
		{ name: "checklist", description: "Multi-line", body: "step a\nstep b" },
		{ name: "greeting", body: "hello" },
	]);
	const options = (query: string) => ({ signal: new AbortController().signal, limit: 8 });

	it("matches on name and returns the body verbatim", async () => {
		const items = await source.search("", options(""));
		expect(items.map((item) => item.value)).toEqual(["step a\nstep b", "hello"]);
		const filtered = await source.search("greeting", options("greeting"));
		expect(filtered.map((item) => item.value)).toEqual(["hello"]);
	});

	it("keeps newlines inside the inserted value", async () => {
		const items = await source.search("checklist", options("checklist"));
		expect(items[0]?.value).toBe("step a\nstep b");
		expect(items[0]?.label).toBe("checklist");
	});
});
