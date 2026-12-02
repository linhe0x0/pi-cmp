import { describe, expect, it } from "vitest";
import { hasNoSkillsFlag, parseCliSkillPaths } from "../src/cli-args.ts";

describe("parseCliSkillPaths", () => {
	it("collects --skill value and --skill=value forms", () => {
		expect(parseCliSkillPaths(["pi", "--skill", "/a/b.md", "--skill=/c/d.md", "--other", "x"])).toEqual([
			"/a/b.md",
			"/c/d.md",
		]);
	});

	it("ignores a dangling --skill with no value", () => {
		expect(parseCliSkillPaths(["pi", "--skill"])).toEqual([]);
	});
});

describe("hasNoSkillsFlag", () => {
	it("detects --no-skills and -ns", () => {
		expect(hasNoSkillsFlag(["pi", "--no-skills"])).toBe(true);
		expect(hasNoSkillsFlag(["pi", "-ns"])).toBe(true);
		expect(hasNoSkillsFlag(["pi"])).toBe(false);
	});
});
