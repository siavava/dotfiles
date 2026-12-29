---
name: python
description: The structure of the owner's Python code - flat packages by role, one module per job, empty __init__.py, an entry module that composes the others, tests in tests/, ruff and pyright. Use it BEFORE you add, move, split or change a module, package, script or test in a Python repository (prose-bench first), and when you review one. Triggers - ".py", "pyproject.toml", "ruff", "pyright", "pytest", "Optional[", "__init__.py".
---

# Code: Python

Invoke `code:base` and obey it. `~/workspace/literal/prose-bench` is the
reference.

```
bench/            the runner: run.py, report.py, common.py, paths.py
bench/score/      detector.py (base), one file for each detector
build/            make_tasks.py (entry), picks.py, text.py, README.md
build/sources/    one loader for each corpus
tests/            test_<area>.py, fakes.py, tasks.py
```

- **Packages by role**, flat, with no `src/` folder. A module is one noun
  or one job.
- **One file for each variant**, all with one interface
  (`load(raw) -> Iterator[Doc]`). The caller has a dict of them
  (`LOADERS = {"c50": c50.load, …}`). A base class has its own module.
- **`__init__.py` is empty.** Import from the module that defines the
  name, with an absolute import.
- **Dependencies point one way.** Leaf modules (`common`, `paths`) import
  no entry module. No variant imports another variant.
- **A command** is a module with `main(argv) -> int` that reads as a list
  of steps. Argument parsing is its own function. Run it with
  `python -m package.module`.
- **Functions** are short: in prose-bench the longest has 43 lines.
- **Types**: full hints, pyright strict, `Optional[X]` and not `X | None`,
  `list[str]`, frozen `@dataclass` for records.
- **Docstrings** on each module and function. No Args or Returns sections.
- **Tests**: one top `tests/` folder, `test_<area>.py`, pytest functions.
  Fakes and shared data are plain modules, not `conftest.py`. No network.
- **Gate**: `ruff format --check`, `ruff check`, `pyright`, `pytest`, as
  the repository's CI runs them. prose-bench: 80 columns, 2-space indent.

prose-bench has rules of its own, and they win there: a short step comment
(2 lines at most) over each block of a function, and the file header that
`scripts/check_headers.py` checks. Ask before you use step comments in
another repository.

`references/evidence.md` has the sources and the differences between the
repositories.
