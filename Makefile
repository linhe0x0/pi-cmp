SHELL := bash
.SHELLFLAGS := -eu -o pipefail -c
.DELETE_ON_ERROR:
.DEFAULT_GOAL := help

CLEAN_DIRS := dist coverage

.PHONY: help install test typecheck clean link

help: ## List available targets
	@if [ -t 1 ] && [ -z "$${CI-}" ] && [ -z "$${NO_COLOR-}" ]; then C=$$(printf '\033[36m'); R=$$(printf '\033[0m'); else C=''; R=''; fi; \
	grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk -v c="$$C" -v r="$$R" 'BEGIN { FS = ":.*?## " } { printf "  %s%-14s%s %s\n", c, $$1, r, $$2 }'

install: ## Install dependencies (the only network step)
	pnpm install

test: ## Run unit tests
	pnpm test

typecheck: ## Type-check
	pnpm run typecheck

clean: ## Remove build artifacts
	rm -rf $(CLEAN_DIRS)

link: ## Symlink this extension into ~/.pi/agent/extensions
	ln -sfn "$(CURDIR)" "$(HOME)/.pi/agent/extensions/pi-cmp"
