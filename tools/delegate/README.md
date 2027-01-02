# Delegation pipeline

Claude acts as senior engineer: it writes a brief, a worker model writes the code, Claude reviews the diff and
either applies it or sends it back. Added 2026-12-01.

| worker | how it runs | use it for |
|---|---|---|
| `cline` | Cline CLI, free model set in `~/.cline` (pass a model id to override) | most tasks, multi-file edits |
| `copilot` | GitHub Copilot CLI `-p`, `--model auto`; git commit/push/reset denied | multi-file edits, test fixes, anything needing repo search |
| `kilo` | Kilo Code CLI `kilo run` (VS Code extension binary, override with `KILO=`), default model `kilo/kilo-auto/free`; timeout via `TIMEOUT` | most tasks, second opinion when cline or copilot fail |
| `llama` | local llama-server (port 8082), one output file per brief | self-contained new files; ONLY when no GPU job is running |

Each run gets its own git worktree and its own `delegate/<id>` branch in `~/.proximate-delegate/<id>`, seeded with
the current working tree (uncommitted and untracked files included, `node_modules` symlinked). Two jobs can run at
once without touching each other's worktree or uncommitted seed changes. Nothing is committed on the main tree. The
result is `runs/<id>/diff.patch` against a snapshot of the seed tree, plus `checks.log` and `worker.log`. A job claims
its run tree while it works, so a second job (a retry, for example) is refused in the same tree until it finishes.
`tools/delegate/delegate.sh clean <id>` removes the worktree and its branch.

```
tools/delegate/delegate.sh run cline briefs/foo.md          # prints the run id, then the status line
tools/delegate/delegate.sh show <id>                        # status, check results, the diff (review this)
tools/delegate/delegate.sh retry <id> "use wornStats; the dress case is wrong"   [worker] [model]
tools/delegate/delegate.sh apply <id>                       # git apply --3way into the main tree
tools/delegate/delegate.sh clean <id>                       # remove the worktree, keep the record
tools/delegate/delegate.sh status
```

## Writing a brief (`briefs/<name>.md`)
- A goal in a sentence or two, then the exact files the worker may touch.
- A `## Spec` with signatures, behaviour, edge cases and which existing function to reuse. Workers default to
  CommonJS and invent helpers if not told otherwise; say what to import.
- A `## Checks` list. Each `- ` line is a shell command run in the worktree after the worker; a non-zero exit is
  a FAIL. Workers are told to run them too.
- For `llama`: add `Output: <path>` and optionally `Context: <path>, <path>`.
- The preamble every worker gets (rules from CLAUDE.md: ES modules, no new deps, American English, no em dashes in
  player-facing text, no git history changes) lives in `delegate.sh`.

## Review rules
Read the whole diff, not the summary. Check it against the brief, CLAUDE.md, and the project's rules (mechanisms
not stat writes, no decorative fields, every bug gets a regression test). Re-run the checks yourself after
`apply`. A passing check list is necessary, not sufficient.
