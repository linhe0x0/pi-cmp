# pi-cmp

Completion plugin for the [pi coding agent](https://github.com/earendil-works/pi).
Type `$` anywhere to complete skills, subagents, models, snippets, and templates.

## Install

Requires Node.js and pnpm.

```sh
pnpm install   # install dependencies
make install   # build + register this repo as a pi package
```

Restart pi or run `/reload` to apply. Unregister with `make uninstall`.
After editing the sources, run `make install` again.

## Usage

Type `$` at a token start, or press Tab on any token. Results are ranked by
recent usage.

- **Skills** — `` `$skill:<name>` ``, expanded to the full skill block on submit
- **Templates** — `template:<name>`, prompt template files expanded in place on accept
- **Subagents** — `` `agent-name` ``, spawned by pi-subagents
- **Models** — `` `provider/id` `` from the model registry
- **Snippets** — multi-line text from your `snippets.json`

Built-in `@` files, `/` commands, and path completion are left to pi untouched.

## Configuration

Optional. Drop a `config.json` (per-source toggles, priority, item caps) and
`snippets.json` next to the extension.

Planned: git branches, issues/PRs, code symbols.
