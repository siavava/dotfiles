# Writing phases

## 1. Coverage plan

Write a numbered outline of sections and units from the sources. Map every
chapter and section of a source to a unit, or to an omission with a reason. Give
each unit the source sections that it will cite. If the scope is ambiguous, get
the user's sign-off.

For a corpus written from a codebase or a product, the outline maps every
public surface (command, endpoint, screen, setting) in place of every chapter.

## 2. Author units

Use one background agent per section, or per ~5–8 units. Mark units as draft
until the corpus ships, if the site has a draft flag.

The profile, or the facts file, gives the kinds of unit and the size of each.

## 3. Coverage audit and gap fill

1. Fresh agents compare the corpus with the sources, one part of the outline
   at a time, and report missing topics, skipped steps or proofs, and absent
   examples.
2. Write units for the missing parts and expand thin ones.
3. Verify every claim that contains a number. Agents exaggerate: "$2^{100}$
   exceeds the number of atoms in the universe" is off by 50 orders of
   magnitude.
4. Run every command and code sample that a unit tells the reader to run, where
   that is possible. Report the ones that were not run.

## 4. Structure over prose

Find "english essay" parts: dense prose with no structure. Rewrite with, in
order of preference: terse plain language, notation (math in a technical
subject), figures, algorithms and sample code, comparison tables. Prose that
enumerates 2+ named things becomes a bulleted definition list with bold terms.

## 7. Simplify and split

Split a unit that exceeds its upper limit or covers two ideas. Renumber the
siblings and update links. Break over-dense paragraphs into structure.
