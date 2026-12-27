import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent";
import { parseFrontmatter } from "../frontmatter.ts";
import { searchCatalog } from "../rank.ts";
import type { CompletionItem, SearchOptions, Source } from "../types.ts";
import type { FileReader } from "./skills.ts";

export type TemplateInfo = {
	name: string;
	description: string;
	filePath: string;
};

export function toTemplateInfos(commands: readonly SlashCommandInfo[], readFile: FileReader): TemplateInfo[] {
	return commands
		.filter((command) => command.source === "prompt")
		.map((command) => ({
			name: command.name,
			description: composeDescription(command.description, command.sourceInfo.path, readFile),
			filePath: command.sourceInfo.path,
		}));
}

function composeDescription(description: string | undefined, filePath: string, readFile: FileReader): string {
	const base = description?.trim() ?? "";
	if (base === "") {
		return "";
	}
	try {
		const fields = parseFrontmatter(readFile(filePath)).fields;
		const hint = fields["argument-hint"]?.trim().replace(/^\[(.*)\]$/, "$1");
		return hint ? `${base} [${hint}]` : base;
	} catch {
		return base;
	}
}

export function createTemplatesSource(getTemplates: () => readonly TemplateInfo[]): Source {
	return {
		id: "templates",
		async search(query: string, options: SearchOptions): Promise<CompletionItem[]> {
			const items: CompletionItem[] = getTemplates().map((template) => ({
				value: template.name,
				label: `template:${template.name}`,
				description: template.description === "" ? undefined : template.description,
				source: "templates",
				searchText: `${template.name} ${template.description}`.trim(),
				filePath: template.filePath,
			}));
			return searchCatalog(items, query, options);
		},
	};
}
