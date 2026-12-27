import { readFileSync } from "node:fs";
import { SOURCE_IDS, type CmpConfig, type SourceId, type SourceSettings } from "./types.ts";

const DEFAULT_SETTINGS: Record<SourceId, SourceSettings> = {
	skills: { enabled: true, priority: 1 },
	subagents: { enabled: true, priority: 1 },
	models: { enabled: true, priority: 1 },
	snippets: { enabled: true, priority: 2 },
	templates: { enabled: true, priority: 1 },
};

export function normalizeConfig(raw: unknown): CmpConfig {
	const sources = {} as Record<SourceId, SourceSettings>;
	for (const id of SOURCE_IDS) {
		sources[id] = { ...DEFAULT_SETTINGS[id]! };
	}
	const config: CmpConfig = {
		sources,
		maxItemsPerSource: 8,
		maxTotalItems: 8,
	};
	if (typeof raw !== "object" || raw === null) {
		return config;
	}
	const record = raw as Record<string, unknown>;
	config.maxItemsPerSource = positiveInt(record.maxItemsPerSource, config.maxItemsPerSource);
	config.maxTotalItems = positiveInt(record.maxTotalItems, config.maxTotalItems);
	const rawSources = record.sources;
	if (typeof rawSources !== "object" || rawSources === null) {
		return config;
	}
	const sourceRecord = rawSources as Record<string, unknown>;
	for (const id of SOURCE_IDS) {
		const entry = sourceRecord[id];
		if (typeof entry !== "object" || entry === null) {
			continue;
		}
		const settings = entry as Record<string, unknown>;
		if (typeof settings.enabled === "boolean") {
			config.sources[id]!.enabled = settings.enabled;
		}
		if (typeof settings.priority === "number" && Number.isFinite(settings.priority) && settings.priority >= 1) {
			config.sources[id]!.priority = settings.priority;
		}
	}
	return config;
}

export function loadConfig(filePath: string): CmpConfig {
	try {
		return normalizeConfig(JSON.parse(readFileSync(filePath, "utf8")));
	} catch {
		return normalizeConfig(undefined);
	}
}

function positiveInt(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : fallback;
}
