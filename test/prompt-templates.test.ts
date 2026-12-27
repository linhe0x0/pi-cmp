import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { expandTemplate, substituteArgs } from "../src/prompt-templates.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-prompt-templates-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const readFile = (path: string) => readFileSync(path, "utf8");

describe("substituteArgs", () => {
	it("replaces positional placeholders with the matching argument", () => {
		expect(substituteArgs("Check $1 and $2", ["a", "b"])).toBe("Check a and b");
	});

	it("keeps multi-line content and substitutes across lines", () => {
		expect(substituteArgs("first $1\nsecond $2", ["a", "b"])).toBe("first a\nsecond b");
	});

	it("replaces out-of-range positionals with empty text", () => {
		expect(substituteArgs("$1-$3", ["a"])).toBe("a-");
		expect(substituteArgs("[$10]", [])).toBe("[]");
		expect(substituteArgs("$0", ["a"])).toBe("");
	});

	it("joins all arguments for $@ and $ARGUMENTS", () => {
		expect(substituteArgs("$@", ["a", "b", "c"])).toBe("a b c");
		expect(substituteArgs("$ARGUMENTS", ["a", "b"])).toBe("a b");
		expect(substituteArgs("[$@]", [])).toBe("[]");
	});

	it("uses the default when a positional argument is missing or empty", () => {
		expect(substituteArgs("${1:-everything}", [])).toBe("everything");
		expect(substituteArgs("${1:-fallback}", [""])).toBe("fallback");
		expect(substituteArgs("${2:-later}", ["now"])).toBe("later");
	});

	it("prefers the positional argument over its default", () => {
		expect(substituteArgs("${1:-fallback}", ["x"])).toBe("x");
	});

	it("uses the default for $@ and $ARGUMENTS only when no arguments are given", () => {
		expect(substituteArgs("${@:-all}", [])).toBe("all");
		expect(substituteArgs("${ARGUMENTS:-all}", [])).toBe("all");
		expect(substituteArgs("${@:-all}", ["a", "b"])).toBe("a b");
		expect(substituteArgs("${ARGUMENTS:-all}", [""])).toBe("all");
	});

	it("supports empty defaults", () => {
		expect(substituteArgs("a${1:-}b", [])).toBe("ab");
	});

	it("keeps default text with spaces and braces-free punctuation", () => {
		expect(substituteArgs("Focus on ${1:-correctness, security, and error handling}.", [])).toBe(
			"Focus on correctness, security, and error handling.",
		);
	});

	it("slices arguments from the nth onwards with ${@:N}", () => {
		expect(substituteArgs("${@:1}", ["a", "b", "c"])).toBe("a b c");
		expect(substituteArgs("${@:2}", ["a", "b", "c"])).toBe("b c");
		expect(substituteArgs("${@:4}", ["a", "b", "c"])).toBe("");
		expect(substituteArgs("${@:0}", ["a", "b"])).toBe("a b");
	});

	it("slices a bounded window with ${@:N:L}", () => {
		expect(substituteArgs("${@:2:1}", ["a", "b", "c"])).toBe("b");
		expect(substituteArgs("${@:1:2}", ["a", "b", "c"])).toBe("a b");
		expect(substituteArgs("${@:2:0}", ["a", "b"])).toBe("");
	});

	it("leaves text without supported placeholders untouched", () => {
		expect(substituteArgs("plain text stays", [])).toBe("plain text stays");
		expect(substituteArgs("cost is $5 total", [])).toBe("cost is  total");
		expect(substituteArgs("${1}", ["a"])).toBe("${1}");
		expect(substituteArgs("$arguments", ["a"])).toBe("$arguments");
	});

	it("does not recursively substitute placeholders inside argument values", () => {
		expect(substituteArgs("$1", ["$@"])).toBe("$@");
		expect(substituteArgs("$1", ["$ARGUMENTS"])).toBe("$ARGUMENTS");
	});

	it("mixes positional, default, and all-arguments placeholders", () => {
		expect(substituteArgs("Review ${1:-stuff} for $@ now", ["perf"])).toBe("Review perf for perf now");
		expect(substituteArgs("$1: $ARGUMENTS", ["a", "b"])).toBe("a: a b");
	});

	describe("expandTemplate", () => {
		it("reads the file, strips frontmatter, and substitutes with no arguments", () => {
			mkdirSync(root, { recursive: true });
			const filePath = join(root, "review.md");
			writeFileSync(filePath, "---\ndescription: Review staged git changes\n---\nReview ${1:-everything}.\nLine two.\n");
			expect(expandTemplate(filePath, readFile)).toBe("Review everything.\nLine two.");
		});

		it("returns undefined for missing files and missing paths", () => {
			expect(expandTemplate(join(root, "gone.md"), readFile)).toBeUndefined();
			expect(expandTemplate(undefined, readFile)).toBeUndefined();
		});
	});
});
