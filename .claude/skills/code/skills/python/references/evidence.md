# Evidence for code:python

Read on 2026-12-28: `~/workspace/literal/prose-bench` at `origin/main` (the
reference, 61 files), and for habits only `~/workspace/web/study`,
`~/workspace/statics/ai-tech-articles` and the scripts of the `work:swarm`
and `work:operator` skills. Memory files are in
`~/.claude/projects/-Users-siavava/memory/`.

| Rule | Source |
|---|---|
| Flat packages by role | prose-bench: `adapters/`, `bench/`, `bench/score/`, `build/`, `build/sources/` |
| One file for each variant, a dict of them | `build/sources/<corpus>.py` and `LOADERS` in `build/make_tasks.py`; `ADAPTERS` in `adapters/__main__.py`; `Detector` in `bench/score/detector.py` |
| Empty `__init__.py`, absolute imports | Every `__init__.py` in prose-bench; no `__all__` |
| One-way dependencies | `bench.common`, `bench.paths`, `bench.env` are leaves; `adapters` and `build` import `bench`, not the reverse |
| Command shape | `bench/run.py`, `build/make_tasks.py`: `sys.exit(main(sys.argv[1:]))` |
| Short functions | 2 of 381 functions are past 40 lines; `prose-bench-code-style.md`: "avoid awkwardly long functions" |
| `Optional[X]` | `prose-bench-code-style.md` (the owner's words); `pyproject.toml` ignores `UP045`; 24 files use it, none uses `X \| None` |
| Docstrings | 359 of 381 functions; ruff D213, D401 off |
| Tests | `tests/` with 8 `test_*.py`, helpers `fakes.py`, `results.py`, `tasks.py`; no `conftest.py` |
| Gate | prose-bench `pyproject.toml`: ruff at 80 columns, 2-space indent; pyright strict |
| Step comments, header | `prose-bench-code-style.md`: "at most 2 lines, 3 is exceptional"; `scripts/check_headers.py` |

## Not current practice

- README per folder: prose-bench has one in the root and in `build/` only.
  The rule in `code:base` is the owner's goal. Add a README when you add a
  folder (inference).
- File size is met: the longest file has 520 lines.

## Repositories differ

| Point | prose-bench | Others |
|---|---|---|
| Indent | 2 | 4 in the CI and skill scripts |
| Optional | `Optional[X]` | `X \| None` in ai-tech-articles and some study files |
| Width | 80 | 110 in ai-tech-articles |
| Layout | flat packages | `src/` in ai-tech-articles |
| Tests | `tests/`, pytest | `__tests__/` beside each lesson in `web/study/.algorithms` |
| Types | strict | none in the skill scripts, which use the standard library only |

The step-comment rule overrides `no-narration-comments.md` in prose-bench
only. The owner did not say whether it holds in other repositories.
