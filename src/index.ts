import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { loadConfig } from "./config.ts";
import { FrecencyStore } from "./frecency.ts";
import { buildModelEntries, createModelsSource } from "./sources/models.ts";
import { createSkillsSource, toSkillInfos, type FileReader } from "./sources/skills.ts";
import { createSubagentsSource, scanSubagents } from "./sources/subagents.ts";
import { createSnippetsSource, loadSnippets } from "./sources/snippets.ts";
import { createTemplatesSource, toTemplateInfos } from "./sources/templates.ts";
import { createSkillTransform } from "./transform.ts";
import { createCmpProvider, type CmpState } from "./wrapper.ts";

const readFile: FileReader = (filePath) => readFileSync(filePath, "utf8");

export default function (pi: ExtensionAPI): void {
	let state: CmpState | undefined;

	pi.on("input", createSkillTransform(() => state?.skills ?? [], readFile));

	pi.on("session_start", async (_event, ctx) => {
		const agentDir = getAgentDir();
		const cwd = ctx.cwd;
		const dataDir = join(agentDir, "extensions", "pi-cmp");
		const frecencyPath = join(agentDir, "pi-cmp", "frecency.json");

		const commands = pi.getCommands();
		const skills = toSkillInfos(commands);
		const templates = toTemplateInfos(commands, readFile);
		const subagents = scanSubagents(
			{
				builtin: join(agentDir, "extensions", "subagent", "agents"),
				user: join(agentDir, "agents"),
				project: join(cwd, CONFIG_DIR_NAME, "agents"),
				legacyProject: join(cwd, ".agents"),
			},
			readFile,
		);
		const models = buildModelEntries(
			() =>
				ctx.modelRegistry.getAvailable().map((model) => ({
					provider: model.provider,
					id: model.id,
					name: model.name,
				})),
			ctx.scopedModels.map((scoped) => ({
				model: { provider: scoped.model.provider, id: scoped.model.id, name: scoped.model.name },
			})),
		);
		const snippets = loadSnippets(join(dataDir, "snippets.json"), readFile);
		state?.frecency.flush();
		state = {
			skills,
			sources: [
				createSkillsSource(() => skills),
				createSubagentsSource(() => subagents),
				createModelsSource(() => models),
				createSnippetsSource(() => snippets),
				createTemplatesSource(() => templates),
			],
			config: loadConfig(join(dataDir, "config.json")),
			frecency: new FrecencyStore(frecencyPath),
		};
		ctx.ui.addAutocompleteProvider((current) => createCmpProvider(current, () => state, readFile));
	});
}
