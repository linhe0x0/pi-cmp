export type Frontmatter = {
	fields: Record<string, string>;
	body: string;
};

const FIELD_REGEX = /^([\w-]+):\s*(.*)$/;

export function parseFrontmatter(content: string): Frontmatter {
	const lines = content.split("\n");
	if (lines[0]?.trim() !== "---") {
		return { fields: {}, body: content };
	}
	const fields: Record<string, string> = {};
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i]!;
		if (line.trim() === "---") {
			return { fields, body: lines.slice(i + 1).join("\n") };
		}
		const match = line.match(FIELD_REGEX);
		if (match) {
			fields[match[1]!] = unquote(match[2]!.trim());
		}
	}
	return { fields: {}, body: content };
}

export function stripFrontmatter(content: string): string {
	return parseFrontmatter(content).body;
}

function unquote(value: string): string {
	if (value.length >= 2) {
		const first = value[0]!;
		const last = value[value.length - 1]!;
		if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
			return value.slice(1, -1);
		}
	}
	return value;
}
