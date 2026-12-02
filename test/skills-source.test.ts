import { describe, expect, it } from "vitest";
import { createSkillsSource } from "../src/sources/skills.ts";

describe("createSkillsSource", () => {
	const source = createSkillsSource(() => [
		{ name: "deploy", description: "Ship it", filePath: "/x/SKILL.md", baseDir: "/x" },
		{ name: "review", description: "", filePath: "/y/SKILL.md", baseDir: "/y" },
	]);
	const options = (query: string) => ({ signal: new AbortController().signal, limit: 8 });

	it("inserts the $skill:<name> marker value wrapped in backticks", async () => {
		const items = await source.search("", options(""));
		expect(items.map((item) => item.value)).toEqual(["`$skill:deploy`", "`$skill:review`"]);
		expect(items[0]?.label).toBe("skill:deploy");
		expect(items[0]?.description).toBe("Ship it");
		expect(items[1]?.description).toBeUndefined();
	});

	it("fuzzy-filters by name and description", async () => {
		const items = await source.search("deploy", options("deploy"));
		expect(items.map((item) => item.value)).toEqual(["`$skill:deploy`"]);
	});

	it("caps at the requested limit", async () => {
		const items = await source.search("", { signal: new AbortController().signal, limit: 1 });
		expect(items).toHaveLength(1);
	});

	it("returns empty on aborted signal", async () => {
		const controller = new AbortController();
		controller.abort();
		const items = await source.search("", { signal: controller.signal, limit: 8 });
		expect(items).toEqual([]);
	});
});
