import { parseFrontmatter } from "../frontmatter.ts";
import { searchCatalog } from "../rank.ts";
import type { CompletionItem, SearchOptions, Source, SubagentInfo } from "../types.ts";
import { listFiles, type FileReader } from "./skills.ts";

export type SubagentRoots = {
	builtin: string;
	user: string;
	project: string;
	legacyProject: string;
};

export function scanSubagents(roots: SubagentRoots, readFile: FileReader): SubagentInfo[] {
	const byName = new Map<string, SubagentInfo>();
	const ordered = [roots.builtin, roots.user, roots.legacyProject, roots.project];
	for (const root of ordered) {
		for (const filePath of listFiles(root, (name) => name.endsWith(".md"))) {
			const agent = readSubagentInfo(filePath, readFile);
			if (agent) {
				byName.set(agent.name, agent);
			}
		}
	}
	return [...byName.values()];
}

function readSubagentInfo(filePath: string, readFile: FileReader): SubagentInfo | undefined {
	try {
		const parsed = parseFrontmatter(readFile(filePath));
		const name = parsed.fields.name?.trim();
		if (!name) {
			return undefined;
		}
		return {
			name,
			description: parsed.fields.description?.trim() ?? "",
			filePath,
		};
	} catch {
		return undefined;
	}
}

export function createSubagentsSource(getSubagents: () => readonly SubagentInfo[]): Source {
	return {
		id: "subagents",
		async search(query: string, options: SearchOptions): Promise<CompletionItem[]> {
			const items: CompletionItem[] = getSubagents().map((agent) => ({
				value: `\`${agent.name}\``,
				label: agent.name,
				description: agent.description === "" ? undefined : agent.description,
				source: "subagents",
				searchText: `${agent.name} ${agent.description}`.trim(),
			}));
			return searchCatalog(items, query, options);
		},
	};
}
