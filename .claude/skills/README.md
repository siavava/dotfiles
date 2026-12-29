# Skills

Related skills are grouped. A group is a plugin folder in this directory, and
its skills are invoked as `group:name`, for example `/text:interface`.

## Mechanism

- A folder here that has `.claude-plugin/plugin.json` is loaded in place as
  the plugin `<name>@skills-dir`. No marketplace and no entry in
  `settings.json` is necessary.
- A skill is `<group>/skills/<name>/SKILL.md`. The folder name gives the
  part after the colon.
- A new session sees an edit immediately. A session that is already open
  must run `/reload-plugins` to see a new group or a new skill name.

Claude Code 2.1.358 (the desktop app's version) loads these groups. Version
2.1.69 does not: it shows only the old names. Run `claude update` if you use
the terminal CLI.

The alternative was a local marketplace in `~/.claude/local-plugins`. It
works on older versions, but each group is then an entry in `settings.json`
and in the plugin install records. The skills would also move out of this
directory, which the dotfiles repo tracks.

## Groups

| Skill | Old name | Use |
|---|---|---|
| `text:interface` | `interface-text` | Text a person reads in a product |
| `text:technical` | `repo-text` | Text written into a repository |
| `text:simple` | `asd-ste100` | Simplified Technical English |
| `design:variety` | `ai-design-homogeneity-review` | Find generic, AI-default styling |
| `design:polish` | `make-interfaces-feel-better` | Visual detail of an interface |
| `design:choreograph` | `choreograph` | Several elements that move together |
| `design:performance` | `animation-performance` | Animations that drop frames |
| `design:motion` | `improve-animations` | Audit and plan a codebase's motion |
| `design:review` | `review-animations` | Review motion code in one change |
| `git:commit` | `commit` | Granular commits |
| `git:push` | `push` | Push the branch |
| `git:cp` | `cp` | Tidy, commit, push |
| `git:tidy` | `tidy-comments` | Remove narration comments |
| `git:recommit` | `recommit` | Split a large working tree |
| `git:resign` | `resign` | Sign unsigned commits |
| `git:describe` | `describe-commits` | Reword vague commit messages |
| `pr:rules` | `pull-request` | Shape of a pull request, merge rule |
| `pr:merge` | `sm` | Squash-merge the green pull requests |
| `pr:stack` | `stack` | Stacked pull requests |
| `pr:deps` | `update-deps` | Dependabot pull requests |
| `work:operator` | `operator` | Run a stream of work in sub-sessions |
| `work:subsession` | `sub-session` | Rules for a session an operator started |
| `work:swarm` | `swarm` | Build a large plan in parallel |
| `work:handoff` | `handoff` | Write the state of a session for the next |
| `work:distill` | `git-good` | Turn a session's method into a skill |
| `code:base` | new | Code rules for every language |
| `code:vue` | `vue-nuxt-structure` | Vue and Nuxt, and their packages |
| `code:rust` | new | Rust crates and modules |
| `code:python` | new | Python packages |
| `code:swift` | new | Swift apps and packages |
| `code:kotlin` | new | Kotlin and Android modules |
| `code:purescript` | new | PureScript in a Nuxt app |
| `code:haskell` | new | Haskell libraries (weak evidence) |

## Decisions

- `git` and `pr` are two groups. `git` is local history. `pr` is GitHub.
- The nine files of `~/.claude/commands` became skills, so a group has one
  format.
- `text:simple` is the third-party `asd-ste100` repository, a submodule at
  `text/skills/simple`. Its `SKILL.md` is not changed.
- A name is one plain word. `choreograph`, `operator`, `swarm` and `stack`
  kept theirs.
- Not grouped: `author-course-notes` has no related skill. `find-skills`
  is a third-party link.

## The code group

- The prefix is `code`. The skills give layout, names, tests and gates,
  so `structure` was too narrow. `lang` does not fit `code:base`, and
  `repo` reads as git work.
- Names are lower case. `code:Vue` loads, but then a typed name must have
  the capital, and no other name has one.
- `code:base` has the rules of every language. A language skill invokes
  it and adds only what is specific to the language.
- Each skill has `references/evidence.md`: the repository paths and
  memory files behind each rule, the rules that are an inference, and the
  points where the repositories differ.
- A repository's own rule wins over a skill.
- No `code:typescript`: TypeScript outside Vue components is in the Nuxt
  repositories and their packages, which `code:vue` covers.
- `code:haskell` is from one small library that has no CI. Its tool rules
  are a proposal.

## Old names

Each old name is a short skill, or a file in `~/.claude/commands`, that sends
the reader to the new name and gives the file path if the session does not
have that name. The other entries in an old folder are links to the moved
files, so an old path such as `operator/scripts/ledger.py` is still correct.

A link that is a whole skill folder does not work as an old name: Claude Code
then drops the `group:name` copy as a duplicate.

Remove the old names only when no running session uses them:

```bash
cd ~ && git rm -r -q .claude/commands \
  .claude/skills/{ai-design-homogeneity-review,animation-performance} \
  .claude/skills/{asd-ste100,choreograph,improve-animations,interface-text} \
  .claude/skills/{make-interfaces-feel-better,operator,pull-request} \
  .claude/skills/{repo-text,review-animations,sm,stack,sub-session} \
  .claude/skills/{swarm,update-deps,vue-nuxt-structure}
```

Then remove the "(was `old-name`)" notes from `~/.claude/CLAUDE.md`, the
skills and the memory files.
