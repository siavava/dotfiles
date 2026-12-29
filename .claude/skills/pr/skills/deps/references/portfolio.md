# siavava/portfolio

- Lockfile: Bun.
- Typecheck: `bun run purs:build` (PureScript), then `bun run typecheck`.
- Lint: `bunx eslint .` (`bun run lint` fixes in place).
- Production build: `bun run generate`.
- Required checks: `check` (Actions) and `Vercel` (status).
- Vercel team scope: `amittai`. The build command is set in the dashboard.
- Bot identity: `evilalt <amittaijoel@gmail.com>`, alias `git alt`.
- If a user commit fails with "Inappropriate ioctl" (GPG's curses pinentry), run it
  in the terminal pane so that the passphrase prompt appears.
