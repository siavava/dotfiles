# Profile: documentation site

The user documentation of a tool, a library or a product, written from its
code and its existing docs. This profile is a starting point: it has not been
used on a full corpus yet. A rule of the repo wins.

- A unit is a page. A section is a group of pages in the navigation.
- The reader uses the product and has not read its code. Ask what else the
  reader knows.

## Sources

The code at one named version, then the existing docs. Where they disagree,
the code wins: report the difference to the user.

## Kinds of page

| Kind | Holds | Upper limit |
| :--- | :--- | :--- |
| Install and quick start | The shortest path to a first result | ~600 words |
| Task guide | One task, as numbered steps with the expected result | ~1.2k words |
| Reference | Every command, option, setting, endpoint or error, one entry each | No limit: split by group |
| Concept | One idea that several guides need | ~1.5k words |
| Troubleshooting | A symptom, its cause and the fix | ~800 words |

The public surface in phase 1 is every command, option, environment variable,
config key, endpoint, exit code and output format.

## Rules

- Invoke `text:technical` for the body and `text:interface` for the names of
  things that the product shows. "You" is correct in a step.
- Make a reference page from the code (`--help` output, the option parser, the
  schema) where that is possible, so the page and the code agree.
- Run each command that a page shows, in a scratch folder, with no real
  credentials. Paste the real output. List the commands that you did not run.
- Figures are diagrams in fenced `mermaid` blocks, for a flow or an
  architecture. A reference page needs none.

## Verification gate

- The build exits 0 with the expected count of pages: the pages of the outline,
  the index pages, and no draft.
- Each internal link and anchor resolves.
- Each diagram renders in the built page. A static build can exit 0 with a
  diagram that fails in the browser, so open the pages that have one.
- A prose pass changed no fenced block, heading or link target.
