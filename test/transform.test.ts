import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createSkillTransform, transformSkillMarkers } from "../src/transform.ts";
import type { SkillInfo } from "../src/types.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-transform-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function writeSkill(dirName: string, name: string, body: string, frontmatter = ""): SkillInfo {
	const dir = join(root, dirName);
	mkdirSync(dir, { recursive: true });
	const filePath = join(dir, "SKILL.md");
	writeFileSync(filePath, `${frontmatter}${body}`);
	return { name, description: "", filePath, baseDir: dir };
}

const deploy = () =>
	writeSkill(
		"deploy",
		"deploy",
		"Run the deployment pipeline.\nCheck the dashboard afterwards.\n",
		'---\nname: deploy\ndescription: "Ship to production"\n---\n',
	);

const readFile = (path: string) => readFileSync(path, "utf8");
const reader = (skills: SkillInfo[]) => (path: string) => {
	const skill = skills.find((entry) => entry.filePath === path);
	if (!skill) throw new Error("not found");
	return readFile(path);
};

function expectedBlock(skill: SkillInfo, body: string): string {
	return `<skill name="${skill.name}" location="${skill.filePath}">\nReferences are relative to ${skill.baseDir}.\n\n${body}\n</skill>`;
}

describe("transformSkillMarkers", () => {
	it("hoists the block to the front and keeps the prose as a backticked reference", () => {
		const skill = deploy();
		const result = transformSkillMarkers(`please $skill:deploy now`, [skill], reader([skill]));
		expect(result).toEqual({
			action: "transform",
			text: `${expectedBlock(skill, "Run the deployment pipeline.\nCheck the dashboard afterwards.")}\n\nplease \`deploy\` now`,
		});
	});

	it("strips frontmatter and trims the body", () => {
		const skill = deploy();
		const result = transformSkillMarkers("$skill:deploy", [skill], reader([skill]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text).toContain("\n\nRun the deployment pipeline.\nCheck the dashboard afterwards.\n</skill>");
		expect(result.text).not.toContain("name: deploy");
		expect(result.text).not.toContain("---");
	});

	it("matches the built-in block format exactly", () => {
		const skill = deploy();
		const result = transformSkillMarkers("$skill:deploy", [skill], reader([skill]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text).toBe(expectedBlock(skill, "Run the deployment pipeline.\nCheck the dashboard afterwards."));
	});

	it("expands multiple distinct skills, blocks first in order, prose last", () => {
		const first = deploy();
		const second = writeSkill("audit", "audit", "Audit the diff.\n");
		const result = transformSkillMarkers("$skill:deploy and $skill:audit", [first, second], reader([first, second]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text).toBe(
			[
				expectedBlock(first, "Run the deployment pipeline.\nCheck the dashboard afterwards."),
				expectedBlock(second, "Audit the diff."),
				"`deploy` and `audit`",
			].join("\n\n"),
		);
	});

	it("separates every block and the prose with blank lines (pi parseSkillBlock shape)", () => {
		const first = deploy();
		const second = writeSkill("audit", "audit", "Audit the diff.\n");
		const result = transformSkillMarkers("do $skill:deploy plus $skill:audit now", [first, second], reader([first, second]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text.startsWith("<skill name=")).toBe(true);
		expect(result.text).toContain("\n</skill>\n\n<skill name=");
		expect(result.text.endsWith("now")).toBe(true);
		expect(result.text.match(/<skill name="/g)).toHaveLength(2);
	});

	it("dedupes repeats: one block, every mention becomes the backticked name", () => {
		const skill = deploy();
		const result = transformSkillMarkers(
			"one $skill:deploy two $skill:deploy",
			[skill],
			reader([skill]),
		);
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text.match(/<skill name="deploy"/g)).toHaveLength(1);
		expect(result.text.endsWith("one `deploy` two `deploy`")).toBe(true);
	});

	it("expands backticked markers into the block plus a backticked reference", () => {
		const skill = deploy();
		const result = transformSkillMarkers("please `$skill:deploy` now", [skill], reader([skill]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text).toBe(
			`${expectedBlock(skill, "Run the deployment pipeline.\nCheck the dashboard afterwards.")}\n\nplease \`deploy\` now`,
		);
	});

	it("dedupes backticked repeats leaving one block and backticked names", () => {
		const skill = deploy();
		const result = transformSkillMarkers("`$skill:deploy` then `$skill:deploy`", [skill], reader([skill]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text.match(/<skill name="deploy"/g)).toHaveLength(1);
		expect(result.text.endsWith("`deploy` then `deploy`")).toBe(true);
	});

	it("leaves unknown markers untouched and continues", () => {
		const skill = deploy();
		expect(transformSkillMarkers("run $skill:ghost now", [skill], reader([skill]))).toEqual({ action: "continue" });
	});

	it("returns continue when there are no markers", () => {
		const skill = deploy();
		expect(transformSkillMarkers("plain prose", [skill], reader([skill]))).toEqual({ action: "continue" });
		expect(transformSkillMarkers("", [], reader([]))).toEqual({ action: "continue" });
	});

	it("leaves the marker untouched when the skill file became unreadable", () => {
		const ghost: SkillInfo = { name: "ghost", description: "", filePath: join(root, "gone", "SKILL.md"), baseDir: root };
		const result = transformSkillMarkers("run $skill:ghost", [ghost], reader([ghost]));
		expect(result).toEqual({ action: "continue" });
	});

	it("keeps only the marker name portion (stops at whitespace)", () => {
		const skill = deploy();
		const result = transformSkillMarkers("$skill:deploy extra", [skill], reader([skill]));
		if (result.action !== "transform") throw new Error("expected transform");
		expect(result.text).toBe(
			`${expectedBlock(skill, "Run the deployment pipeline.\nCheck the dashboard afterwards.")}\n\n\`deploy\` extra`,
		);
	});
});

describe("createSkillTransform", () => {
	it("wires the input event to the marker transform", () => {
		const skill = deploy();
		const handler = createSkillTransform(() => [skill], readFile);
		const result = handler({ type: "input", text: "$skill:deploy", source: "interactive" });
		expect(result.action).toBe("transform");
		if (result.action === "transform") {
			expect(result.text).toBe(expectedBlock(skill, "Run the deployment pipeline.\nCheck the dashboard afterwards."));
		}
	});
});
