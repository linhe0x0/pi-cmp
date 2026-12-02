import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type FrecencyEntry = {
	count: number;
	lastUsed: number;
};

type FrecencyData = Record<string, FrecencyEntry>;

const DAY_MS = 86_400_000;
const HALF_LIFE_DAYS = 30;
const MAX_BOOST = 8;
const DEFAULT_DEBOUNCE_MS = 500;

export type FrecencyOptions = {
	now?: () => number;
	debounceMs?: number;
};

export class FrecencyStore {
	private data: FrecencyData = {};
	private timer: ReturnType<typeof setTimeout> | undefined;
	private readonly filePath: string;
	private readonly now: () => number;
	private readonly debounceMs: number;

	constructor(filePath: string, options: FrecencyOptions = {}) {
		this.filePath = filePath;
		this.now = options.now ?? Date.now;
		this.debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
		this.load();
	}

	boost(value: string): number {
		const entry = this.data[value];
		if (!entry) {
			return 0;
		}
		const ageDays = Math.max(0, this.now() - entry.lastUsed) / DAY_MS;
		return Math.min(MAX_BOOST, entry.count * Math.exp((-Math.LN2 * ageDays) / HALF_LIFE_DAYS));
	}

	record(value: string): void {
		const entry = this.data[value];
		this.data[value] = { count: (entry?.count ?? 0) + 1, lastUsed: this.now() };
		this.scheduleSave();
	}

	flush(): void {
		if (this.timer !== undefined) {
			clearTimeout(this.timer);
			this.timer = undefined;
		}
		this.save();
	}

	private load(): void {
		try {
			const parsed: unknown = JSON.parse(readFileSync(this.filePath, "utf8"));
			if (typeof parsed !== "object" || parsed === null) {
				return;
			}
			const data: FrecencyData = {};
			for (const [value, raw] of Object.entries(parsed as Record<string, unknown>)) {
				if (typeof raw !== "object" || raw === null) {
					continue;
				}
				const entry = raw as Record<string, unknown>;
				const { count, lastUsed } = entry;
				if (typeof count !== "number" || !Number.isFinite(count) || count < 0) {
					continue;
				}
				if (typeof lastUsed !== "number" || !Number.isFinite(lastUsed)) {
					continue;
				}
				data[value] = { count, lastUsed };
			}
			this.data = data;
		} catch {}
	}

	private scheduleSave(): void {
		if (this.timer !== undefined) {
			clearTimeout(this.timer);
		}
		this.timer = setTimeout(() => {
			this.timer = undefined;
			this.save();
		}, this.debounceMs);
		this.timer.unref();
	}

	private save(): void {
		try {
			mkdirSync(dirname(this.filePath), { recursive: true });
			writeFileSync(this.filePath, `${JSON.stringify(this.data, null, "\t")}\n`);
		} catch {}
	}
}
