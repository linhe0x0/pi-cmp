import { describe, expect, it } from "vitest";
import { parseFrontmatter, stripFrontmatter } from "../src/frontmatter.ts";

describe("parseFrontmatter", () => {
	it("parses fields and body", () => {
		const result = parseFrontmatter('---\nname: deploy\ndescription: "Ship it"\n---\nBody line one\nBody line two\n');
		expect(result.fields).toEqual({ name: "deploy", description: "Ship it" });
		expect(result.body).toBe("Body line one\nBody line two\n");
	});

	it("supports single quotes and hyphenated keys", () => {
		const result = parseFrontmatter("---\ndisable-model-invocation: true\nname: 'quoted name'\n---\nbody");
		expect(result.fields).toEqual({ "disable-model-invocation": "true", name: "quoted name" });
	});

	it("returns empty fields when frontmatter is absent", () => {
		const result = parseFrontmatter("just prose\n");
		expect(result.fields).toEqual({});
		expect(result.body).toBe("just prose\n");
	});

	it("treats unterminated frontmatter as plain content", () => {
		const result = parseFrontmatter("---\nname: deploy\nno closing delimiter");
		expect(result.fields).toEqual({});
		expect(result.body).toBe("---\nname: deploy\nno closing delimiter");
	});

	it("keeps prose that merely contains dashes", () => {
		const result = parseFrontmatter("---\nname: a\n---\nvalue --- inside body");
		expect(result.fields).toEqual({ name: "a" });
		expect(result.body).toBe("value --- inside body");
	});

	it("accepts non-string scalar-ish values verbatim", () => {
		const result = parseFrontmatter("---\nversion: 1.2.3\nenabled: false\n---\n");
		expect(result.fields).toEqual({ version: "1.2.3", enabled: "false" });
	});
});

describe("stripFrontmatter", () => {
	it("returns the body only", () => {
		expect(stripFrontmatter("---\nname: x\n---\n\nreal body\n")).toBe("\nreal body\n");
		expect(stripFrontmatter("no frontmatter")).toBe("no frontmatter");
	});
});
