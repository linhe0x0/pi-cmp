import type { AutocompleteItem, AutocompleteProvider, AutocompleteSuggestions } from "@earendil-works/pi-tui";
import type { FrecencyStore } from "./frecency.ts";
import { expandTemplate } from "./prompt-templates.ts";
import { rankSources } from "./rank.ts";
import type { FileReader } from "./sources/skills.ts";
import { isSourceId, type CmpConfig, type SkillInfo, type Source } from "./types.ts";

export type CmpState = {
	skills: readonly SkillInfo[];
	sources: readonly Source[];
	config: CmpConfig;
	frecency: FrecencyStore;
};

export type Claim = {
	prefix: string;
	query: string;
};

// Mirrors pi's editor boundary semantics: a trigger char only claims at a token start
// (line start, whitespace, or CJK punctuation), optionally preceded by opening brackets.
const CJK_BREAK_SOURCE =
	"[\\p{Script_Extensions=Han}\\p{Script_Extensions=Hiragana}\\p{Script_Extensions=Katakana}\\p{Script_Extensions=Hangul}\\p{Script_Extensions=Bopomofo}]";
const CJK_PUNCTUATION_SOURCE = `(?:(?=\\p{Punctuation})${CJK_BREAK_SOURCE}|[，．：；！？（）［］｛｝“”‘’…—])`;
const SEPARATOR_SOURCE = `(?:\\s|${CJK_PUNCTUATION_SOURCE})`;
const UNQUOTED_SUFFIX_SOURCE = `(?:(?!${SEPARATOR_SOURCE}).)*`;
const OPENERS_SOURCE = "[([{<`]*";
const NATURAL_CLAIM_REGEX = new RegExp(
	`(?:^|${SEPARATOR_SOURCE})([([{<\`]*)\\$(${UNQUOTED_SUFFIX_SOURCE})$`,
	"u",
);
const FORCE_TOKEN_REGEX = /([^\s]*)$/;

// A separator right after a token ends the completion: the wrapper returns null instead of
// delegating, otherwise the built-in empty-prefix path completion hijacks the open menu with
// cwd file listings. Claims allow opening brackets before $, so closing must too.
const CLOSED_CLAIM_REGEX = new RegExp(
	`(?:^|${SEPARATOR_SOURCE})${OPENERS_SOURCE}\\$\\S*${SEPARATOR_SOURCE}$`,
	"u",
);
const SEPARATOR_SUFFIX_REGEX = new RegExp(`${SEPARATOR_SOURCE}$`, "u");

export function extractClaim(textBeforeCursor: string, force: boolean): Claim | undefined {
	if (!force) {
		const match = textBeforeCursor.match(NATURAL_CLAIM_REGEX);
		if (!match) {
			return undefined;
		}
		const openers = match[1] ?? "";
		const query = match[2] ?? "";
		return { prefix: `${openers}$${query}`, query };
	}
	const token = textBeforeCursor.match(FORCE_TOKEN_REGEX)?.[1] ?? "";
	// Path-shaped tokens ("."/"/"/"~" prefixed, or ending in "/") belong to pi's built-in
	// path completion, Tab included.
	if (
		token === "" ||
		token.startsWith(".") ||
		token.startsWith("/") ||
		token.startsWith("~") ||
		token.endsWith("/")
	) {
		return undefined;
	}
	const query = token.startsWith("$") ? token.slice(1) : token;
	return { prefix: token, query };
}

export function createCmpProvider(
	current: AutocompleteProvider,
	getState: () => CmpState | undefined,
	readFile: FileReader,
): AutocompleteProvider {
	return {
		triggerCharacters: ["$"],
		async getSuggestions(lines, cursorLine, cursorCol, options) {
			const state = getState();
			const line = lines[cursorLine] ?? "";
			const textBeforeCursor = line.slice(0, cursorCol);
			// Typing a separator ends an open completion in both modes: closed $claims via the claim
			// shape, and any force-mode token followed by a separator. Bare Tab on an empty token
			// (empty text) still delegates to the built-in provider.
			if (
				CLOSED_CLAIM_REGEX.test(textBeforeCursor) ||
				(options.force === true && textBeforeCursor !== "" && SEPARATOR_SUFFIX_REGEX.test(textBeforeCursor))
			) {
				return null;
			}
			const claim = extractClaim(textBeforeCursor, options.force === true);
			if (!state || !claim) {
				return current.getSuggestions(lines, cursorLine, cursorCol, options);
			}
			const ranked = await rankSources(state.sources, claim.query, {
				signal: options.signal,
				config: state.config,
				frecency: state.frecency,
			});
			if (options.signal.aborted || ranked.length === 0) {
				return current.getSuggestions(lines, cursorLine, cursorCol, options);
			}
			const items: (AutocompleteItem & { source: string; filePath?: string })[] = ranked.map((item) => ({
				value: item.value,
				label: item.label,
				...(item.description !== undefined && { description: item.description }),
				source: item.source,
				...(item.filePath !== undefined && { filePath: item.filePath }),
			}));
			return { items, prefix: claim.prefix } satisfies AutocompleteSuggestions;
		},
		applyCompletion(lines, cursorLine, cursorCol, item, prefix) {
			const source = (item as { source?: unknown }).source;
			if (!isSourceId(source)) {
				return current.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
			}
			getState()?.frecency.record(item.value);
			if (source === "templates") {
				const expanded = expandTemplate((item as { filePath?: string }).filePath, readFile);
				if (expanded !== undefined) {
					return applyCmpCompletion(lines, cursorLine, cursorCol, { value: expanded }, prefix);
				}
			}
			return applyCmpCompletion(lines, cursorLine, cursorCol, item, prefix);
		},
		shouldTriggerFileCompletion(nextLines, nextLine, nextCol) {
			return current.shouldTriggerFileCompletion?.(nextLines, nextLine, nextCol) ?? true;
		},
	};
}

export function applyCmpCompletion(
	lines: string[],
	cursorLine: number,
	cursorCol: number,
	item: { value: string },
	prefix: string,
): { lines: string[]; cursorLine: number; cursorCol: number } {
	const line = lines[cursorLine] ?? "";
	const beforePrefix = line.slice(0, Math.max(0, cursorCol - prefix.length));
	const afterCursor = line.slice(cursorCol);
	const insertedLines = item.value.split("\n");
	const newLines = [...lines];
	if (insertedLines.length === 1) {
		newLines[cursorLine] = beforePrefix + item.value + afterCursor;
		return { lines: newLines, cursorLine, cursorCol: beforePrefix.length + item.value.length };
	}
	const first = insertedLines[0]!;
	const last = insertedLines[insertedLines.length - 1]!;
	newLines[cursorLine] = beforePrefix + first;
	newLines.splice(cursorLine + 1, 0, ...insertedLines.slice(1, -1));
	const lastLine = cursorLine + insertedLines.length - 1;
	newLines[lastLine] = last + afterCursor;
	return { lines: newLines, cursorLine: lastLine, cursorCol: last.length };
}
