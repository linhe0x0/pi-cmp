import type { InputEvent, InputEventResult } from "@earendil-works/pi-coding-agent";
import { parseFrontmatter } from "./frontmatter.ts";
import type { SkillInfo } from "./types.ts";

const SKILL_MARKER_REGEX = /`?\$skill:([^\s`]+)`?/g;

export type SkillBodyReader = (filePath: string) => string;

export function createSkillTransform(
	getSkills: () => readonly SkillInfo[],
	readBody: SkillBodyReader,
): (event: InputEvent) => InputEventResult {
	return (event) => transformSkillMarkers(event.text, getSkills(), readBody);
}

export function transformSkillMarkers(
	text: string,
	skills: readonly SkillInfo[],
	readBody: SkillBodyReader,
): InputEventResult {
	const byName = new Map(skills.map((skill) => [skill.name, skill]));
	const expanded = new Set<string>();
	const blocks: string[] = [];
	let replaced = 0;
	let hasProse = false;
	let prose = "";
	let lastEnd = 0;
	for (const match of text.matchAll(SKILL_MARKER_REGEX)) {
		const skill = byName.get(match[1] ?? "");
		if (!skill) {
			continue;
		}
		if (!expanded.has(skill.name)) {
			const block = skillBlock(skill, readBody);
			if (block === null) {
				continue;
			}
			expanded.add(skill.name);
			blocks.push(block);
		}
		replaced++;
		const slice = text.slice(lastEnd, match.index ?? 0);
		if (slice.trim() !== "") {
			hasProse = true;
		}
		prose += slice + `\`${skill.name}\``;
		lastEnd = (match.index ?? 0) + match[0].length;
	}
	if (replaced === 0) {
		return { action: "continue" };
	}
	const tail = text.slice(lastEnd);
	if (tail.trim() !== "") {
		hasProse = true;
	}
	prose += tail;
	// Mirror pi's `/skill:name` expansion: every block first (blank-line separated), then the
	// remaining user text, so parseSkillBlock renders each invocation separately from the prose.
	// A message that is nothing but markers collapses to the bare blocks, like `/skill:name`.
	const head = blocks.join("\n\n");
	const body = prose.trim();
	return { action: "transform", text: hasProse && body ? `${head}\n\n${body}` : head };
}

function skillBlock(skill: SkillInfo, readBody: SkillBodyReader): string | null {
	try {
		const body = parseFrontmatter(readBody(skill.filePath)).body.trim();
		return `<skill name="${skill.name}" location="${skill.filePath}">\nReferences are relative to ${skill.baseDir}.\n\n${body}\n</skill>`;
	} catch {
		return null;
	}
}
