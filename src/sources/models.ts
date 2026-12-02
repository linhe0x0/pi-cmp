import { searchCatalog } from "../rank.ts";
import type { CompletionItem, ModelEntry, ScopedModelEntry, SearchOptions, Source } from "../types.ts";

export function buildModelEntries(
	getAvailable: () => readonly ModelEntry[],
	scopedModels: readonly ScopedModelEntry[],
): ModelEntry[] {
	const entries: ModelEntry[] = [];
	const seen = new Set<string>();
	const add = (model: ModelEntry) => {
		const key = `${model.provider}/${model.id}`;
		if (seen.has(key)) {
			return;
		}
		seen.add(key);
		entries.push({ provider: model.provider, id: model.id, name: model.name });
	};
	for (const scoped of scopedModels) {
		add(scoped.model);
	}
	for (const model of getAvailable()) {
		add(model);
	}
	return entries;
}

export function createModelsSource(getModels: () => readonly ModelEntry[]): Source {
	return {
		id: "models",
		async search(query: string, options: SearchOptions): Promise<CompletionItem[]> {
			const items: CompletionItem[] = getModels().map((model) => ({
				value: `\`${model.provider}/${model.id}\``,
				label: `${model.provider}/${model.id}`,
				description: `${model.name} (${model.provider})`,
				source: "models",
				searchText: `${model.provider}/${model.id} ${model.name}`,
			}));
			return searchCatalog(items, query, options);
		},
	};
}
