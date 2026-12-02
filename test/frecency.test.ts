import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { FrecencyStore } from "../src/frecency.ts";

const root = mkdtempSync(join(tmpdir(), "pi-cmp-frecency-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("FrecencyStore persistence", () => {
	it("does not write before the debounce fires, then flushes", () => {
		const filePath = join(root, "debounced.json");
		const now = 1_700_000_000_000;
		const store = new FrecencyStore(filePath, { debounceMs: 60_000, now: () => now });
		store.record("deploy");
		expect(existsSync(filePath)).toBe(false);
		store.flush();
		expect(JSON.parse(readFileSync(filePath, "utf8"))).toEqual({ deploy: { count: 1, lastUsed: now } });
	});

	it("reloads persisted counts into a new store", () => {
		const filePath = join(root, "reload.json");
		const first = new FrecencyStore(filePath, { now: () => 1_000 });
		first.record("review");
		first.record("review");
		first.record("review");
		first.flush();
		const second = new FrecencyStore(filePath, { now: () => 1_000 });
		expect(second.boost("review")).toBe(3);
	});

	it("falls back silently on missing or malformed files", () => {
		const missing = new FrecencyStore(join(root, "missing.json"));
		expect(missing.boost("anything")).toBe(0);

		const badPath = join(root, "bad.json");
		writeFileSync(badPath, "not json {{{");
		const bad = new FrecencyStore(badPath);
		expect(bad.boost("anything")).toBe(0);

		const shapePath = join(root, "shape.json");
		writeFileSync(
			shapePath,
			JSON.stringify({
				good: { count: 2, lastUsed: 5 },
				negative: { count: -1, lastUsed: 5 },
				nan: { count: "x", lastUsed: 5 },
				noLastUsed: { count: 1 },
			}),
		);
		const shaped = new FrecencyStore(shapePath, { now: () => 5 });
		expect(shaped.boost("good")).toBe(2);
		expect(shaped.boost("negative")).toBe(0);
		expect(shaped.boost("nan")).toBe(0);
		expect(shaped.boost("noLastUsed")).toBe(0);
	});
});

describe("FrecencyStore boost", () => {
	it("is zero for unknown values", () => {
		const store = new FrecencyStore(join(root, "boost.json"));
		expect(store.boost("unknown")).toBe(0);
	});

	it("decays with age (30-day half-life)", () => {
		const filePath = join(root, "decay.json");
		let now = 0;
		const store = new FrecencyStore(filePath, { now: () => now });
		store.record("skill");
		expect(store.boost("skill")).toBe(1);
		now = 30 * 86_400_000;
		expect(store.boost("skill")).toBeCloseTo(0.5, 5);
		now = 90 * 86_400_000;
		expect(store.boost("skill")).toBeCloseTo(0.125, 5);
	});

	it("grows with count and caps at 8", () => {
		const filePath = join(root, "cap.json");
		const store = new FrecencyStore(filePath, { now: () => 0 });
		for (let i = 0; i < 100; i++) {
			store.record("hot");
		}
		expect(store.boost("hot")).toBe(8);
		expect(store.boost("cold")).toBe(0);
		store.flush();
		expect(existsSync(filePath)).toBe(true);
	});

	it("ignores future timestamps from clock skew", () => {
		const filePath = join(root, "future.json");
		let now = 1_000;
		const store = new FrecencyStore(filePath, { now: () => now });
		store.record("skill");
		now = 0;
		expect(store.boost("skill")).toBe(1);
	});
});
