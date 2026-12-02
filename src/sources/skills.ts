import { readdirSync } from "node:fs";
import { join } from "node:path";
import { searchCatalog } from "../rank.ts";
import type { CompletionItem, SearchOptions, SkillInfo, Source } from "../types.ts";

export type FileReader = (filePath: string) => string;

export function listFiles(dir: string, matches: (fileName: string) => boolean): string[] {
	const found: string[] = [];
	let entries;
	try {
		entries = readdirSync(dir, { withFileTypes: true });
	} catch {
		return found;
	}
	for (const entry of entries) {
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			found.push(...listFiles(fullPath, matches));
		} else if (entry.isFile() && matches(entry.name)) {
			found.push(fullPath);
		}
	}
	return found;
}

export function createSkillsSource(getSkills: () => readonly SkillInfo[]): Source {
	return {
		id: "skills",
		async search(query: string, options: SearchOptions): Promise<CompletionItem[]> {
			const items: CompletionItem[] = getSkills().map((skill) => ({
				value: `\`$skill:${skill.name}\``,
				label: `skill:${skill.name}`,
				description: skill.description === "" ? undefined : skill.description,
				source: "skills",
				searchText: `${skill.name} ${skill.description}`.trim(),
			}));
			return searchCatalog(items, query, options);
		},
	};
}
