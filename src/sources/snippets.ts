import { searchCatalog } from "../rank.ts";
import type { CompletionItem, SearchOptions, Snippet, Source } from "../types.ts";
import type { FileReader } from "./skills.ts";

export function parseSnippets(raw: unknown): Snippet[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	const snippets: Snippet[] = [];
	for (const entry of raw) {
		if (typeof entry !== "object" || entry === null) {
			continue;
		}
		const record = entry as Record<string, unknown>;
		const name = record.name;
		const description = record.description;
		const body = record.body;
		if (typeof name !== "string" || name.trim() === "" || typeof body !== "string") {
			continue;
		}
		snippets.push({
			name,
			description: typeof description === "string" ? description : undefined,
			body,
		});
	}
	return snippets;
}

export function loadSnippets(filePath: string, readFile: FileReader): Snippet[] {
	try {
		return parseSnippets(JSON.parse(readFile(filePath)));
	} catch {
		return [];
	}
}

export function createSnippetsSource(getSnippets: () => readonly Snippet[]): Source {
	return {
		id: "snippets",
		async search(query: string, options: SearchOptions): Promise<CompletionItem[]> {
			const items: CompletionItem[] = getSnippets().map((snippet) => ({
				value: snippet.body,
				label: snippet.name,
				description: snippet.description,
				source: "snippets",
				searchText: `${snippet.name} ${snippet.description ?? ""}`.trim(),
			}));
			return searchCatalog(items, query, options);
		},
	};
}
