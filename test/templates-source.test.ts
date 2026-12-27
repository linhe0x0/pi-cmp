import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createTemplatesSource, toTemplateInfos } from "../src/sources/templates.ts";
import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-templates-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const readFile = (path: string) => readFileSync(path, "utf8");

function writeTemplate(dir: string, name: string, content: string): string {
	mkdirSync(dir, { recursive: true });
	const filePath = join(dir, `${name}.md`);
	writeFileSync(filePath, content);
	return filePath;
}

function command(name: string, source: SlashCommandInfo["source"], path: string, description?: string): SlashCommandInfo {
	return {
		name,
		...(description !== undefined && { description }),
		source,
		sourceInfo: { path, source: "auto", scope: "project", origin: "top-level" },
	};
}

describe("toTemplateInfos", () => {
	it("keeps prompt commands and maps name, description, and file path", () => {
		const filePath = writeTemplate(root, "review", "---\ndescription: Review staged git changes\n---\nBody.\n");
		const infos = toTemplateInfos(
			[
				command("review", "prompt", filePath, "Review staged git changes"),
				command("review", "skill", filePath, "Skill name"),
				command("review", "extension", filePath, "Extension name"),
			],
			readFile,
		);
		expect(infos).toEqual([{ name: "review", description: "Review staged git changes", filePath }]);
	});

	it("appends the argument hint from frontmatter, normalizing surrounding brackets", () => {
		const dir = join(root, "hints");
		const focused = writeTemplate(dir, "review", "---\ndescription: Review staged git changes\nargument-hint: focus\n---\nBody.\n");
		const bracketed = writeTemplate(dir, "refine", "---\ndescription: Refine a prompt\nargument-hint: \"[text]\"\n---\nBody.\n");
		const plain = writeTemplate(dir, "ship", "---\ndescription: Ship it\n---\nBody.\n");
		const infos = toTemplateInfos(
			[
				command("review", "prompt", focused, "Review staged git changes"),
				command("refine", "prompt", bracketed, "Refine a prompt"),
				command("ship", "prompt", plain, "Ship it"),
				command("bare", "prompt", join(dir, "missing.md"), ""),
			],
			readFile,
		);
		expect(infos).toEqual([
			{ name: "review", description: "Review staged git changes [focus]", filePath: focused },
			{ name: "refine", description: "Refine a prompt [text]", filePath: bracketed },
			{ name: "ship", description: "Ship it", filePath: plain },
			{ name: "bare", description: "", filePath: join(dir, "missing.md") },
		]);
	});

	it("falls back to the pi-provided description when the file is unreadable", () => {
		const filePath = writeTemplate(root, "broken", "---\ndescription: fine\n---\nBody.\n");
		const throwingReader = (path: string) => {
			if (path === filePath) {
				throw new Error("boom");
			}
			return readFileSync(path, "utf8");
		};
		const infos = toTemplateInfos([command("broken", "prompt", filePath, "fine")], throwingReader);
		expect(infos).toEqual([{ name: "broken", description: "fine", filePath }]);
	});
});

describe("createTemplatesSource", () => {
	const source = createTemplatesSource(() => [
		{ name: "review", description: "Review staged git changes [focus]", filePath: "/p/review.md" },
		{ name: "deploy", description: "", filePath: "/p/deep/deploy.md" },
	]);
	const options = (query: string) => ({ signal: new AbortController().signal, limit: 8 });

	it("returns the template name as value with a template: label and file path", async () => {
		const items = await source.search("", options(""));
		expect(items.map((item) => item.value)).toEqual(["review", "deploy"]);
		expect(items[0]?.label).toBe("template:review");
		expect(items[0]?.description).toBe("Review staged git changes [focus]");
		expect(items[0]?.source).toBe("templates");
		expect(items[1]?.description).toBeUndefined();
		expect(items[0]?.filePath).toBe("/p/review.md");
	});

	it("fuzzy-filters by name and description", async () => {
		const items = await source.search("review", options("review"));
		expect(items.map((item) => item.value)).toEqual(["review"]);
		const none = await source.search("zzz", options("zzz"));
		expect(none).toEqual([]);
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
