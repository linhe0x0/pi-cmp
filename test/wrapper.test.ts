import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { AutocompleteItem, AutocompleteProvider, AutocompleteSuggestions } from "@earendil-works/pi-tui";
import { DEFAULT_CONFIG, makeState } from "./helpers.ts";
import { createCmpProvider } from "../src/wrapper.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-wrapper-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const readFile = (path: string) => readFileSync(path, "utf8");

function fakeCurrent(result: AutocompleteSuggestions | null) {
	return {
		getSuggestions: vi.fn(async () => result),
		applyCompletion: vi.fn((lines: string[], cursorLine: number, cursorCol: number) => ({
			lines,
			cursorLine,
			cursorCol,
		})),
		shouldTriggerFileCompletion: vi.fn(() => true),
	} as unknown as AutocompleteProvider & {
		getSuggestions: ReturnType<typeof vi.fn>;
		applyCompletion: ReturnType<typeof vi.fn>;
		shouldTriggerFileCompletion: ReturnType<typeof vi.fn>;
	};
}

const options = (force = false) => ({ signal: new AbortController().signal, force });

const delegated = { items: [{ value: "builtin", label: "builtin" }], prefix: "b" } satisfies AutocompleteSuggestions;

describe("wrapper delegation", () => {
	it("delegates unclaimed natural tokens to current", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["look @src/f"], 0, 11, options())).resolves.toEqual(delegated);
		expect(current.getSuggestions).toHaveBeenCalledOnce();
	});

	it("delegates when no source matches (echo $HOME)", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["echo $HOME"], 0, 10, options())).resolves.toEqual(delegated);
		expect(current.getSuggestions).toHaveBeenCalledOnce();
	});

	it("returns null when a separator closes a $token (space)", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["use $rev "], 0, 9, options())).resolves.toBeNull();
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("returns null for CJK punctuation after a $token", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["用 $rev，再"], 0, 7, options())).resolves.toBeNull();
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("returns null when a separator closes a $token preceded by openers", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["(`$rev "], 0, 7, options())).resolves.toBeNull();
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("returns null in force mode when a separator ends the token (space)", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["run rev "], 0, 8, options(true))).resolves.toBeNull();
		await expect(provider.getSuggestions(["use $rev "], 0, 9, options(true))).resolves.toBeNull();
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("returns null in force mode for CJK punctuation after a token", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions(["用 rev，"], 0, 6, options(true))).resolves.toBeNull();
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("claims a new $token typed after the separator", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			skills: [{ name: "deploy", description: "", filePath: "/x", baseDir: "/x" }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const result = await provider.getSuggestions(["$rev $dep"], 0, 9, options());
		expect(result?.prefix).toBe("$dep");
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("delegates force mode with empty token (bare Tab)", async () => {
		const current = fakeCurrent(delegated);
		const provider = createCmpProvider(current, () => makeState(root, DEFAULT_CONFIG), readFile);
		await expect(provider.getSuggestions([""], 0, 0, options(true))).resolves.toEqual(delegated);
		expect(current.getSuggestions).toHaveBeenCalledOnce();
	});

	it("delegates on aborted signal after claiming", async () => {
		const current = fakeCurrent(delegated);
		const controller = new AbortController();
		controller.abort();
		const state = makeState(root, DEFAULT_CONFIG);
		const provider = createCmpProvider(current, () => state, readFile);
		await expect(
			provider.getSuggestions(["$sk"], 0, 3, { signal: controller.signal, force: false }),
		).resolves.toEqual(delegated);
	});

	it("claims natural $token when sources match", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			skills: [{ name: "deploy", description: "ship it", filePath: "/tmp/x/SKILL.md", baseDir: "/tmp/x" }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const result = await provider.getSuggestions(["run $dep"], 0, 8, options());
		expect(result).not.toBeNull();
		expect(result?.prefix).toBe("$dep");
		expect(result?.items.map((item) => item.value)).toEqual(["`$skill:deploy`"]);
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("delegates force-mode path tokens to current (built-in path completion)", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			skills: [{ name: "deploy", description: "", filePath: "/x", baseDir: "/x" }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		for (const [line, col] of [
			["run /dep", 8],
			["look .", 6],
			["see ./src/f", 11],
			["edit ~", 6],
			["edit ~/src", 10],
			["run src/", 8],
		] as const) {
			await expect(provider.getSuggestions([line], 0, col, options(true))).resolves.toEqual(delegated);
		}
		expect(current.getSuggestions).toHaveBeenCalledTimes(6);
	});

	it("claims force-mode $token when sources match", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			skills: [{ name: "deploy", description: "", filePath: "/x", baseDir: "/x" }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const result = await provider.getSuggestions(["run $dep"], 0, 8, options(true));
		expect(result?.prefix).toBe("$dep");
		expect(result?.items[0]?.value).toBe("`$skill:deploy`");
		expect(current.getSuggestions).not.toHaveBeenCalled();
	});

	it("returns frecency page for bare $ (empty query)", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			skills: [
				{ name: "deploy", description: "", filePath: "/x", baseDir: "/x" },
				{ name: "review", description: "", filePath: "/y", baseDir: "/y" },
			],
		});
		state.frecency.record("`$skill:review`");
		const provider = createCmpProvider(current, () => state, readFile);
		const result = await provider.getSuggestions(["$"], 0, 1, options());
		expect(result?.prefix).toBe("$");
		expect(result?.items.map((item) => item.value)).toEqual(["`$skill:review`", "`$skill:deploy`"]);
	});
});

describe("wrapper applyCompletion", () => {
	it("delegates foreign items (built-in menus) untouched", () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG);
		const provider = createCmpProvider(current, () => state, readFile);
		const item: AutocompleteItem = { value: "src/foo.ts", label: "src/foo.ts" };
		provider.applyCompletion(["look @src/fo"], 0, 11, item, "@src/fo");
		expect(current.applyCompletion).toHaveBeenCalledOnce();
		expect(state.frecency.boost("src/foo.ts")).toBe(0);
	});

	it("replaces the claimed prefix for own single-line items and records frecency", () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG);
		const provider = createCmpProvider(current, () => state, readFile);
		const item: AutocompleteItem & { source: string } = {
			value: "`$skill:deploy`",
			label: "deploy",
			source: "skills",
		};
		const result = provider.applyCompletion(["go $dep now"], 0, 7, item, "$dep");
		expect(result.lines).toEqual(["go `$skill:deploy` now"]);
		expect(result.cursorLine).toBe(0);
		expect(result.cursorCol).toBe(3 + "`$skill:deploy`".length);
		expect(state.frecency.boost("`$skill:deploy`")).toBeGreaterThan(0);
		expect(current.applyCompletion).not.toHaveBeenCalled();
	});

	it("splices multi-line snippet bodies and puts the cursor at the end of the last inserted line", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			snippets: [{ name: "checklist", description: "", body: "step a\nstep b\nstep c" }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const suggestions = await provider.getSuggestions(["see chec"], 0, 8, options(true));
		expect(suggestions?.prefix).toBe("chec");
		const item = suggestions?.items[0]!;
		const result = provider.applyCompletion(["see chec done"], 0, 8, item, "chec");
		expect(result.lines).toEqual(["see step a", "step b", "step c done"]);
		expect(result.cursorLine).toBe(2);
		expect(result.cursorCol).toBe("step c".length);
	});

	it("expands the template body at accept and records the template name", async () => {
		const current = fakeCurrent(delegated);
		const filePath = join(root, "review.md");
		writeFileSync(filePath, "---\ndescription: Review staged git changes\n---\nReview the staged changes.\nFocus on ${1:-correctness}.\n");
		const state = makeState(root, DEFAULT_CONFIG, {
			templates: [{ name: "review", description: "Review staged git changes", filePath }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const suggestions = await provider.getSuggestions(["$rev"], 0, 4, options());
		expect(suggestions?.prefix).toBe("$rev");
		expect(suggestions?.items.map((item) => item.value)).toEqual(["review"]);
		const item = suggestions?.items[0]! as AutocompleteItem & { source: string; filePath?: string };
		expect(item.source).toBe("templates");
		expect(item.filePath).toBe(filePath);
		const result = provider.applyCompletion(["go $rev now"], 0, 7, item, "$rev");
		expect(result.lines).toEqual(["go Review the staged changes.", "Focus on correctness. now"]);
		expect(result.cursorLine).toBe(1);
		expect(result.cursorCol).toBe("Focus on correctness.".length);
		expect(state.frecency.boost("review")).toBeGreaterThan(0);
		expect(current.applyCompletion).not.toHaveBeenCalled();
	});

	it("inserts the template name when the template file is unreadable", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			templates: [{ name: "review", description: "", filePath: join(root, "gone.md") }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const suggestions = await provider.getSuggestions(["$rev"], 0, 4, options());
		const item = suggestions?.items[0]!;
		const result = provider.applyCompletion(["go $rev now"], 0, 7, item, "$rev");
		expect(result.lines).toEqual(["go review now"]);
		expect(result.cursorCol).toBe("go review".length);
	});

	it("replaces the opener backtick so completing after a typed ` does not double it", async () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG, {
			subagents: [{ name: "reviewer", description: "", filePath: "/x" }],
		});
		const provider = createCmpProvider(current, () => state, readFile);
		const suggestions = await provider.getSuggestions(["check `$rev"], 0, 11, options());
		expect(suggestions?.items.map((item) => item.value)).toEqual(["`reviewer`"]);
		const item = suggestions?.items[0]!;
		const result = provider.applyCompletion(["check `$rev"], 0, 11, item, suggestions!.prefix);
		expect(result.lines).toEqual(["check `reviewer`"]);
	});

	it("delegates shouldTriggerFileCompletion to current", () => {
		const current = fakeCurrent(delegated);
		const state = makeState(root, DEFAULT_CONFIG);
		const provider = createCmpProvider(current, () => state, readFile);
		expect(provider.shouldTriggerFileCompletion?.([], 0, 0)).toBe(true);
		expect(current.shouldTriggerFileCompletion).toHaveBeenCalledOnce();

		const blocker = fakeCurrent(delegated);
		(blocker.shouldTriggerFileCompletion as ReturnType<typeof vi.fn>).mockReturnValue(false);
		const blocked = createCmpProvider(blocker, () => state, readFile);
		expect(blocked.shouldTriggerFileCompletion?.([], 0, 0)).toBe(false);
	});
});
