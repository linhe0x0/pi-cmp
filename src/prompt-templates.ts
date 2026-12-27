import { parseFrontmatter } from "./frontmatter.ts";
import type { FileReader } from "./sources/skills.ts";

export function substituteArgs(content: string, args: readonly string[]): string {
	const allArgs = args.join(" ");
	return content.replace(
		/\$\{(\d+|ARGUMENTS|@):-([^}]*)\}|\$\{@:(\d+)(?::(\d+))?\}|\$(ARGUMENTS|@|\d+)/g,
		(_match, defaultTarget: string, defaultValue: string, sliceStart: string, sliceLength: string, simple: string) => {
			if (defaultTarget) {
				const value =
					defaultTarget === "@" || defaultTarget === "ARGUMENTS"
						? allArgs
						: args[Number.parseInt(defaultTarget, 10) - 1];
				return value ? value : defaultValue;
			}
			if (sliceStart) {
				let start = Number.parseInt(sliceStart, 10) - 1;
				if (start < 0) {
					start = 0;
				}
				if (sliceLength) {
					const length = Number.parseInt(sliceLength, 10);
					return args.slice(start, start + length).join(" ");
				}
				return args.slice(start).join(" ");
			}
			if (simple === "ARGUMENTS" || simple === "@") {
				return allArgs;
			}
			return args[Number.parseInt(simple, 10) - 1] ?? "";
		},
	);
}

export function expandTemplate(filePath: string | undefined, readFile: FileReader): string | undefined {
	if (filePath === undefined) {
		return undefined;
	}
	try {
		return substituteArgs(parseFrontmatter(readFile(filePath)).body, []).replace(/\n$/, "");
	} catch {
		return undefined;
	}
}
