SHELL := bash
.SHELLFLAGS := -eu -o pipefail -c
.DELETE_ON_ERROR:
.DEFAULT_GOAL := help

CLEAN_DIRS := dist coverage

.PHONY: help install uninstall build test typecheck clean

help: ## List available targets
	@if [ -t 1 ] && [ -z "$${CI-}" ] && [ -z "$${NO_COLOR-}" ]; then C=$$(printf '\033[36m'); R=$$(printf '\033[0m'); else C=''; R=''; fi; \
	grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk -v c="$$C" -v r="$$R" 'BEGIN { FS = ":.*?## " } { printf "  %s%-14s%s %s\n", c, $$1, r, $$2 }'

install: build ## Register this repo as a pi package (themes + extensions, loaded live)
	pi install .
	@echo "Registered. Unregister with 'make uninstall'."

uninstall: ## Remove the package registration
	pi remove .

build: ## Bundle sources into dist/index.js
	pnpm run build

test: ## Run unit tests
	pnpm run test

typecheck: ## Type-check
	pnpm run typecheck

clean: ## Remove build artifacts
	rm -rf $(CLEAN_DIRS)
