---
name: python
description: The structure of the user's Python code - flat packages by role, one module per job, empty __init__.py, an entry module that composes the others, tests in tests/, ruff and pyright. Use it BEFORE you add, move, split or change a module, package, script or test in a Python repository (mainly prose-bench), and when you review one. Triggers - ".py", "pyproject.toml", "ruff", "pyright", "pytest", "Optional[", "__init__.py".
---

# Code: Python

Invoke `code:base` and obey it. `~/workspace/literal/prose-bench` is the
reference. The names in this tree and in the rules are examples from it.

```
bench/            the runner: run.py, report.py, common.py, paths.py
bench/score/      detector.py (base), one file for each detector
build/            make_tasks.py (entry), picks.py, text.py, README.md
build/sources/    one loader for each corpus
tests/            test_<area>.py, fakes.py, tasks.py
```

- **Packages by role**, flat, with no `src/` folder. A module is one noun
  or one job.
- **One file for each variant** (a loader, a detector, an adapter), all with
  one interface (`load(raw) -> Iterator[Doc]`). The caller has a dict of the
  variants (`LOADERS = {"c50": c50.load, …}`). A base class has its own
  module.
- **`__init__.py` is empty.** Import from the module that defines the
  name, with an absolute import.
- **Dependencies point one way.** Leaf modules (`common`, `paths`) import
  no entry module. No variant imports another variant.
- **A command** is an entry module: its `main(argv) -> int` reads as a list
  of steps. Argument parsing is its own function. Run the command with
  `python -m package.module`.
- **Functions**: the longest in prose-bench has 43 lines.
- **Types**: full hints, pyright strict, `Optional[X]` and not `X | None`,
  `list[str]`, frozen `@dataclass` for records.
- **Docstrings** on each module and function. No Args or Returns sections.
- **Tests**: one top `tests/` folder, `test_<area>.py`, pytest functions.
  Fakes and shared data are plain modules, not `conftest.py`. No network.
- **Gate**: `ruff format --check`, `ruff check`, `pyright`, `pytest`, as
  the repo's CI runs them. prose-bench: 80 columns, 2-space indent.

prose-bench has two rules of its own, and they win there:

- A short step comment (2 lines at most) is over each block of a function.
  Ask the user before you use step comments in another repo.
- Each file has the header that `scripts/check_headers.py` checks.

`references/evidence.md` has the sources and the differences between the
repos.
