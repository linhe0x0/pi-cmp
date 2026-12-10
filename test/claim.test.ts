import { describe, expect, it } from "vitest";
import { extractClaim } from "../src/wrapper.ts";

describe("extractClaim natural mode", () => {
	it("claims $token after whitespace", () => {
		expect(extractClaim("hello $sk", false)).toEqual({ prefix: "$sk", query: "sk" });
	});

	it("claims $token at line start", () => {
		expect(extractClaim("$sk", false)).toEqual({ prefix: "$sk", query: "sk" });
	});

	it("claims bare $ with empty query", () => {
		expect(extractClaim("$", false)).toEqual({ prefix: "$", query: "" });
		expect(extractClaim("look $", false)).toEqual({ prefix: "$", query: "" });
	});

	it("claims after CJK punctuation but not after CJK letters", () => {
		expect(extractClaim("看看。$sk", false)).toEqual({ prefix: "$sk", query: "sk" });
		expect(extractClaim("看看$sk", false)).toBeUndefined();
	});

	it("does not claim $ mid-word", () => {
		expect(extractClaim("foo$sk", false)).toBeUndefined();
	});

	it("claims after opening brackets, keeping them in the prefix", () => {
		expect(extractClaim("(`$sk", false)).toEqual({ prefix: "(`$sk", query: "sk" });
	});

	it("keeps path-like suffix", () => {
		expect(extractClaim("run $org/name", false)).toEqual({ prefix: "$org/name", query: "org/name" });
	});

	it("does not claim when $ is absent", () => {
		expect(extractClaim("plain text", false)).toBeUndefined();
		expect(extractClaim("@file", false)).toBeUndefined();
		expect(extractClaim("/cmd", false)).toBeUndefined();
	});
});

describe("extractClaim force mode", () => {
	it("accepts a bare token", () => {
		expect(extractClaim("sk", true)).toEqual({ prefix: "sk", query: "sk" });
	});

	it("strips one leading $", () => {
		expect(extractClaim("$sk", true)).toEqual({ prefix: "$sk", query: "sk" });
	});

	it("delegates dot-prefixed tokens to built-in path completion", () => {
		expect(extractClaim(".", true)).toBeUndefined();
		expect(extractClaim("./src/f", true)).toBeUndefined();
		expect(extractClaim("see ./src/f", true)).toBeUndefined();
	});

	it("delegates slash-prefixed tokens to built-in path completion", () => {
		expect(extractClaim("/sk", true)).toBeUndefined();
		expect(extractClaim("run /usr/lo", true)).toBeUndefined();
	});

	it("delegates tilde-prefixed tokens to built-in path completion", () => {
		expect(extractClaim("~", true)).toBeUndefined();
		expect(extractClaim("~/src/f", true)).toBeUndefined();
		expect(extractClaim("edit ~/.zsh", true)).toBeUndefined();
	});

	it("delegates trailing-slash tokens to built-in path completion", () => {
		expect(extractClaim("src/", true)).toBeUndefined();
		expect(extractClaim("src/foo/", true)).toBeUndefined();
		expect(extractClaim("run src/", true)).toBeUndefined();
	});

	it("delegates on empty token to preserve built-in file completion", () => {
		expect(extractClaim("", true)).toBeUndefined();
		expect(extractClaim("hello ", true)).toBeUndefined();
	});

	it("delegates on bare / but claims bare $", () => {
		expect(extractClaim("/", true)).toBeUndefined();
		expect(extractClaim("$", true)).toEqual({ prefix: "$", query: "" });
	});

	it("takes only the trailing token", () => {
		expect(extractClaim("echo $HOME sk", true)).toEqual({ prefix: "sk", query: "sk" });
	});

	it("does not strip quotes from quoted paths", () => {
		expect(extractClaim('"src/f', true)).toEqual({ prefix: '"src/f', query: '"src/f' });
	});
});
