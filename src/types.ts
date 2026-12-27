export type SourceId = "skills" | "subagents" | "models" | "snippets" | "templates";

export const SOURCE_IDS: readonly SourceId[] = ["skills", "subagents", "models", "snippets", "templates"];

export function isSourceId(value: unknown): value is SourceId {
	return typeof value === "string" && (SOURCE_IDS as readonly string[]).includes(value);
}

export type CompletionItem = {
	value: string;
	label: string;
	description?: string;
	source: SourceId;
	searchText: string;
	filePath?: string;
};

export type SearchOptions = {
	signal: AbortSignal;
	limit: number;
};

export type Source = {
	id: SourceId;
	search(query: string, options: SearchOptions): Promise<CompletionItem[]>;
};

export type SourceSettings = {
	enabled: boolean;
	priority: number;
};

export type CmpConfig = {
	sources: Record<SourceId, SourceSettings>;
	maxItemsPerSource: number;
	maxTotalItems: number;
};

export type ModelEntry = {
	provider: string;
	id: string;
	name: string;
};

export type ScopedModelEntry = {
	model: ModelEntry;
};

export type SkillInfo = {
	name: string;
	description: string;
	filePath: string;
	baseDir: string;
};

export type SubagentInfo = {
	name: string;
	description: string;
	filePath: string;
};

export type Snippet = {
	name: string;
	description?: string;
	body: string;
};
