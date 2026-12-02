import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	CONFIG_DIR_NAME,
	DefaultPackageManager,
	getAgentDir,
	loadSkills,
	type ExtensionAPI,
	type Skill,
} from "@earendil-works/pi-coding-agent";
import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { hasNoSkillsFlag, parseCliSkillPaths } from "./cli-args.ts";
import { loadConfig } from "./config.ts";
import { FrecencyStore } from "./frecency.ts";
import { buildModelEntries, createModelsSource } from "./sources/models.ts";
import { createSkillsSource, type FileReader } from "./sources/skills.ts";
import { createSubagentsSource, scanSubagents } from "./sources/subagents.ts";
import { createSnippetsSource, loadSnippets } from "./sources/snippets.ts";
import { createSkillTransform } from "./transform.ts";
import { createCmpProvider, type CmpState } from "./wrapper.ts";

const readFile: FileReader = (filePath) => readFileSync(filePath, "utf8");

function toSkillInfo(skill: Skill) {
	return {
		name: skill.name,
		description: skill.description,
		filePath: skill.filePath,
		baseDir: skill.baseDir,
	};
}

export default function (pi: ExtensionAPI): void {
	let state: CmpState | undefined;

	pi.on("input", createSkillTransform(() => state?.skills ?? [], readFile));

	pi.on("session_start", async (_event, ctx) => {
		const agentDir = getAgentDir();
		const cwd = ctx.cwd;
		const dataDir = join(agentDir, "extensions", "pi-cmp");
		const frecencyPath = join(agentDir, "pi-cmp", "frecency.json");

		const settingsManager = SettingsManager.create(cwd, agentDir);
		const packageManager = new DefaultPackageManager({ cwd, agentDir, settingsManager });
		const cliPaths = hasNoSkillsFlag(process.argv) ? [] : parseCliSkillPaths(process.argv);
		let resolvedSkillPaths: string[] | undefined;
		try {
			const resolved = await packageManager.resolve(async () => "skip");
			resolvedSkillPaths = resolved.skills.filter((r) => r.enabled).map((r) => r.path);
		} catch {
			// Fall back to the default skill dirs when resource resolution fails.
		}
		const skills = loadSkills({
			cwd,
			agentDir,
			skillPaths: resolvedSkillPaths ? [...cliPaths, ...resolvedSkillPaths] : cliPaths,
			includeDefaults: resolvedSkillPaths === undefined,
		}).skills.map(toSkillInfo);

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
			],
			config: loadConfig(join(dataDir, "config.json")),
			frecency: new FrecencyStore(frecencyPath),
		};
		ctx.ui.addAutocompleteProvider((current) => createCmpProvider(current, () => state));
	});
}
