import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createSubagentsSource, scanSubagents } from "../src/sources/subagents.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-subagents-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const readFile = (path: string) => readFileSync(path, "utf8");

function writeAgent(base: string, parts: string[], name: string, description = ""): string {
	const dir = join(base, ...parts);
	mkdirSync(dir, { recursive: true });
	const filePath = join(dir, `${name}.md`);
	writeFileSync(filePath, `---\nname: ${name}\ndescription: "${description}"\n---\nPersona body.\n`);
	return filePath;
}

describe("scanSubagents", () => {
	it("scans any markdown file across builtin, user, project, and legacy roots", () => {
		const builtin = join(root, "builtin");
		const user = join(root, "user");
		const project = join(root, "project");
		const legacy = join(root, "legacy");
		writeAgent(builtin, ["core"], "builtin-agent", "Builtin persona");
		writeAgent(user, [], "user-agent", "User persona");
		writeAgent(project, ["deep", "nested"], "project-agent", "Project persona");
		writeAgent(legacy, [], "legacy-agent", "Legacy persona");
		const agents = scanSubagents({ builtin, user, project, legacyProject: legacy }, readFile);
		expect(agents.map((agent) => agent.name).sort()).toEqual([
			"builtin-agent",
			"legacy-agent",
			"project-agent",
			"user-agent",
		]);
		const projectAgent = agents.find((agent) => agent.name === "project-agent")!;
		expect(projectAgent.filePath).toBe(join(project, "deep", "nested", "project-agent.md"));
	});

	it("dedupes by name with project over user over builtin precedence", () => {
		const builtin = join(root, "dedupe-builtin");
		const user = join(root, "dedupe-user");
		const project = join(root, "dedupe-project");
		writeAgent(builtin, [], "reviewer", "builtin version");
		writeAgent(user, [], "reviewer", "user version");
		writeAgent(project, [], "reviewer", "project version");
		const agents = scanSubagents({ builtin, user, project, legacyProject: join(root, "absent") }, readFile);
		expect(agents.filter((agent) => agent.name === "reviewer")).toHaveLength(1);
		expect(agents.find((agent) => agent.name === "reviewer")?.description).toBe("project version");
	});

	it("skips markdown without a name field and non-markdown files", () => {
		const dir = join(root, "invalid");
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, "noname.md"), "---\ndescription: nameless\n---\nbody");
		writeFileSync(join(dir, "notes.txt"), "not markdown");
		const agents = scanSubagents(
			{ builtin: dir, user: join(root, "a"), project: join(root, "b"), legacyProject: join(root, "c") },
			readFile,
		);
		expect(agents).toEqual([]);
	});

	it("ignores missing directories", () => {
		const agents = scanSubagents(
			{
				builtin: join(root, "gone1"),
				user: join(root, "gone2"),
				project: join(root, "gone3"),
				legacyProject: join(root, "gone4"),
			},
			readFile,
		);
		expect(agents).toEqual([]);
	});
});

describe("createSubagentsSource", () => {
	const source = createSubagentsSource(() => [
		{ name: "code-reviewer", description: "Reviews patches", filePath: "/r.md" },
	]);
	const options = (query: string) => ({ signal: new AbortController().signal, limit: 8 });

	it("returns backticked agent names as values", async () => {
		const items = await source.search("", options(""));
		expect(items.map((item) => item.value)).toEqual(["`code-reviewer`"]);
		expect(items[0]?.label).toBe("code-reviewer");
		expect(items[0]?.description).toBe("Reviews patches");
	});

	it("fuzzy-filters by name", async () => {
		const items = await source.search("reviewer", options("reviewer"));
		expect(items.map((item) => item.value)).toEqual(["`code-reviewer`"]);
		const none = await source.search("zzz", options("zzz"));
		expect(none).toEqual([]);
	});
});
