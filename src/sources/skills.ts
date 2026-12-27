import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent";
import { searchCatalog } from "../rank.ts";
import type { CompletionItem, SearchOptions, SkillInfo, Source } from "../types.ts";

const SKILL_PREFIX = "skill:";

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

export function toSkillInfos(commands: readonly SlashCommandInfo[]): SkillInfo[] {
	return commands
		.filter((command) => command.source === "skill")
		.map((command) => ({
			name: command.name.slice(SKILL_PREFIX.length),
			description: command.description ?? "",
			filePath: command.sourceInfo.path,
			baseDir: command.sourceInfo.baseDir ?? dirname(command.sourceInfo.path),
		}));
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
