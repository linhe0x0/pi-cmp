import { join } from "node:path";
import { FrecencyStore } from "../src/frecency.ts";
import { normalizeConfig } from "../src/config.ts";
import { createModelsSource } from "../src/sources/models.ts";
import { createSkillsSource } from "../src/sources/skills.ts";
import { createSubagentsSource } from "../src/sources/subagents.ts";
import { createSnippetsSource } from "../src/sources/snippets.ts";
import { createTemplatesSource, type TemplateInfo } from "../src/sources/templates.ts";
import type { CmpConfig, ModelEntry, SkillInfo, Snippet, SubagentInfo } from "../src/types.ts";
import type { CmpState } from "../src/wrapper.ts";

export const DEFAULT_CONFIG: CmpConfig = normalizeConfig(undefined);

let stateCounter = 0;

export type StateOverrides = {
	skills?: SkillInfo[];
	subagents?: SubagentInfo[];
	models?: ModelEntry[];
	snippets?: Snippet[];
	templates?: TemplateInfo[];
	config?: CmpConfig;
};

export function makeState(root: string, config?: CmpConfig, overrides: StateOverrides = {}): CmpState {
	const skills = overrides.skills ?? [];
	const subagents = overrides.subagents ?? [];
	const models = overrides.models ?? [];
	const snippets = overrides.snippets ?? [];
	const templates = overrides.templates ?? [];
	stateCounter++;
	return {
		skills,
		sources: [
			createSkillsSource(() => skills),
			createSubagentsSource(() => subagents),
			createModelsSource(() => models),
			createSnippetsSource(() => snippets),
			createTemplatesSource(() => templates),
		],
		config: config ?? DEFAULT_CONFIG,
		frecency: new FrecencyStore(join(root, `frecency-${stateCounter}.json`)),
	};
}

export function makeSkill(name: string, baseDir: string, description = ""): SkillInfo {
	return { name, description, filePath: join(baseDir, name, "SKILL.md"), baseDir };
}
