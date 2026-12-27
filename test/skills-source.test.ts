import { describe, expect, it } from "vitest";
import { createSkillsSource, toSkillInfos } from "../src/sources/skills.ts";
import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent";

function skillCommand(name: string, path: string, baseDir: string, description?: string): SlashCommandInfo {
	return {
		name: `skill:${name}`,
		...(description !== undefined && { description }),
		source: "skill",
		sourceInfo: { path, source: "local", scope: "user", origin: "top-level", baseDir },
	};
}

describe("toSkillInfos", () => {
	it("keeps skill commands and maps name, description, file path, and base dir", () => {
		const infos = toSkillInfos([
			skillCommand("deploy", "/x/deploy/SKILL.md", "/x/deploy", "Ship it"),
			skillCommand("review", "/y/review/SKILL.md", "/y/review"),
			{ name: "deploy", description: "Extension name", source: "extension", sourceInfo: { path: "/z/deploy.md", source: "local", scope: "user", origin: "top-level" } },
		]);
		expect(infos).toEqual([
			{ name: "deploy", description: "Ship it", filePath: "/x/deploy/SKILL.md", baseDir: "/x/deploy" },
			{ name: "review", description: "", filePath: "/y/review/SKILL.md", baseDir: "/y/review" },
		]);
	});

	it("falls back to the SKILL.md directory when sourceInfo has no baseDir", () => {
		const commands: SlashCommandInfo[] = [
			{ name: "skill:solo", source: "skill", sourceInfo: { path: "/s/SKILL.md", source: "local", scope: "user", origin: "top-level" } },
		];
		expect(toSkillInfos(commands)).toEqual([
			{ name: "solo", description: "", filePath: "/s/SKILL.md", baseDir: "/s" },
		]);
	});
});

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
