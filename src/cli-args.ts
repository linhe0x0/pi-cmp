export function parseCliSkillPaths(argv: string[]): string[] {
	const paths: string[] = [];
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === undefined) {
			continue;
		}
		if (arg === "--skill") {
			const value = argv[i + 1];
			if (value !== undefined) {
				paths.push(value);
				i++;
			}
		} else if (arg.startsWith("--skill=")) {
			paths.push(arg.slice("--skill=".length));
		}
	}
	return paths.filter((path) => path !== "");
}

export function hasNoSkillsFlag(argv: string[]): boolean {
	return argv.includes("--no-skills") || argv.includes("-ns");
}
