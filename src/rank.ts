import { fuzzyFilter, fuzzyMatch } from "@earendil-works/pi-tui";
import type { FrecencyStore } from "./frecency.ts";
import type { CompletionItem, CmpConfig, SearchOptions, Source } from "./types.ts";

const PRIORITY_BASE = 10;

export type ScoredItem = CompletionItem & { score: number };

export type RankOptions = {
	signal: AbortSignal;
	config: CmpConfig;
	frecency: FrecencyStore;
};

export function searchCatalog<T extends { searchText: string }>(
	items: readonly T[],
	query: string,
	options: SearchOptions,
): T[] {
	if (options.signal.aborted) {
		return [];
	}
	if (query === "") {
		return items.slice(0, options.limit);
	}
	return fuzzyFilter([...items], query, (item) => item.searchText).slice(0, options.limit);
}

export function scoreItem(
	item: CompletionItem,
	query: string,
	frecency: FrecencyStore,
	config: CmpConfig,
): number | undefined {
	let fuzzyPoints = 0;
	if (query !== "") {
		const match = fuzzyMatch(query, item.searchText);
		if (!match.matches) {
			return undefined;
		}
		fuzzyPoints = -match.score;
	}
	const priority = config.sources[item.source]?.priority ?? 1;
	return fuzzyPoints + frecency.boost(item.value) + (PRIORITY_BASE - priority);
}

export async function rankSources(
	sources: readonly Source[],
	query: string,
	options: RankOptions,
): Promise<CompletionItem[]> {
	const enabled = sources.filter((source) => options.config.sources[source.id]?.enabled !== false);
	const results = await Promise.allSettled(
		enabled.map((source) =>
			source.search(query, { signal: options.signal, limit: options.config.maxItemsPerSource }),
		),
	);
	const best = new Map<string, ScoredItem>();
	for (const result of results) {
		if (result.status !== "fulfilled") {
			continue;
		}
		if (options.signal.aborted) {
			break;
		}
		for (const item of result.value.slice(0, options.config.maxItemsPerSource)) {
			const score = scoreItem(item, query, options.frecency, options.config);
			if (score === undefined) {
				continue;
			}
			const existing = best.get(item.value);
			if (existing === undefined || score > existing.score) {
				best.set(item.value, { ...item, score });
			}
		}
	}
	return [...best.values()]
		.sort((a, b) => b.score - a.score)
		.slice(0, options.config.maxTotalItems)
		.map((scored) => ({
			value: scored.value,
			label: scored.label,
			description: scored.description,
			source: scored.source,
			searchText: scored.searchText,
			filePath: scored.filePath,
		}));
}
