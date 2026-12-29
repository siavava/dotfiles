---
name: ai-design-homogeneity-review
description: Audit a website, web app or frontend repo for the default typography and styling choices that make AI-built UIs look interchangeable (Inter or Geist left as-is, blanket tracking-tight, tiny uppercase eyebrows, purple gradients, untouched Tailwind/shadcn starter values) and propose brand-aware fixes. Use when someone asks why their site looks generic, AI-made, templated or "like every other shadcn app", or asks for a font, typography or visual-defaults review of a site or codebase.
---

# AI Design Homogeneity Review

## Purpose

Find the starter defaults and recurring patterns that make AI-built interfaces look the same, explain which ones actually matter, and propose specific, brand-aware fixes. The question this skill answers is not "is this font popular?" but "was anything here deliberately chosen?"

Default behavior: **report first, then offer to fix.** Do not edit code unless the user asks.

Not for: designing a new UI or brand from scratch, or general accessibility or SEO audits (mention those issues only when they come up as a side effect of typography).

## Step 0: Gather context (before judging anything)

1. **Brand guidelines.** Look for a style guide, brand doc, Figma link, design tokens file, or TYPOGRAPHY.md. If one exists, review against it and never recommend overriding it.
2. **Product tone.** Infer from the copy and audience (playful, technical, editorial, luxury, utilitarian). If it's genuinely unclear and you plan to recommend new fonts, ask one short question.
3. **Stack.**
   - Next.js version and whether fonts come from `next/font`.
   - Tailwind v3 (`tailwind.config.*`) or v4 (`@import "tailwindcss"` plus `@theme` in CSS).
   - shadcn/ui present (`components.json`, `components/ui/`).
4. **Languages served.** Any non-Latin scripts change which fonts are viable.

## Step 1: Where to look first

In large repos, start here before sweeping everything:

- `app/layout.tsx` / `pages/_app.tsx` / `src/main.tsx` (font loading, body classes)
- `globals.css` / `app.css` / any `@theme` or `:root` token block
- `tailwind.config.*` (v3)
- `components/ui/` and shared typography components (`Heading`, `Text`, `Eyebrow`, etc.)
- The home page and one marketing page and one app or dashboard page

## Step 2: Source detection

Run these from the repo root (requires ripgrep). Exclude build output:

```bash
X='-g !node_modules -g !.next -g !dist -g !build -g !out'

# How fonts are loaded
rg -n $X "next/font|fonts\.googleapis|fonts\.gstatic|use\.typekit|@font-face|fontFamily|--font-[a-z-]+\s*:"

# Which faces are in play (starter defaults and the usual "distinctive" picks)
rg -n $X "Inter|Geist|Space.Grotesk|DM.Sans|Plus.Jakarta|Manrope|Outfit|Poppins|Satoshi|General.Sans|Cal.Sans|Instrument.Serif|Fraunces|Playfair"

# Tracking
rg -c $X "tracking-(tight|tighter)"
rg -n $X "letter-spacing:\s*-"

# Tiny uppercase eyebrow labels
rg -n $X "uppercase[^\"'\`]*text-(xs|\[1[0-2]px\])|text-(xs|\[1[0-2]px\])[^\"'\`]*uppercase"

# Non-type visual tells
rg -n $X "from-(indigo|violet|purple|fuchsia)-|bg-clip-text|backdrop-blur"
rg -c $X "rounded-(xl|2xl|3xl)"
rg -l $X "lucide-react"
```

Record for each hit: file, line, and whether it's global (body, layout wrapper, base layer, shared component) or local.

Also note:
- How many weights and styles are loaded per family versus actually used.
- Orphaned imports (fonts loaded but never referenced).
- Whether tracking is set once globally (on `body`, a layout wrapper, or a base heading style) or tuned per size.

## Step 3: Rendered inspection

If a browser tool is available, open the home page, one marketing page, and one app page at desktop and mobile widths. Screenshot the hero and one content section, then run this in the page:

```js
(() => {
  const tally = {};
  const els = [...document.querySelectorAll('body *')].filter(el =>
    [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
  );
  for (const el of els) {
    const s = getComputedStyle(el);
    const fam = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    const key = [fam, s.fontSize, s.fontWeight, s.letterSpacing, s.textTransform].join(' | ');
    tally[key] = (tally[key] || 0) + 1;
  }
  const faces = [...document.fonts]
    .filter(f => f.status === 'loaded')
    .map(f => `${f.family} ${f.weight} ${f.style}`);
  return {
    topStyles: Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 40),
    loadedFaces: [...new Set(faces)],
  };
})()
```

Use the result to confirm what the source suggested: which family actually renders, the real letter-spacing at each size, and how many small uppercase elements exist. Check network requests for runtime font CSS from third-party hosts.

If no browser is available, say in the report that rendered checks were skipped and findings are source-only.

## Step 4: Evaluate

### Don't flag these (common false positives)

- **`next/font/google`** downloads fonts at build time, serves them from the site's own domain, and defaults to `display: swap`. That is not "loading from Google Fonts." Only flag runtime `<link>` or `@import` to fonts.googleapis.com or another CDN.
- **Negative tracking on large display text** is correct typographic practice. The problem is negative tracking leaking onto body and small text, or one value used at every size.
- **Inter or Geist as a documented choice**, or in data-dense dashboards where a neutral face is the goal. Score tell #1 as 0 if there's evidence of intent.
- **Uppercase labels used for real metadata** (dates, categories, table headers, status).

### Tells checklist (1 point each)

Typography:
1. Starter default sans (Inter, Geist, or Tailwind's system stack) with no evidence it was chosen.
2. One family for everything; hierarchy comes from size alone.
3. Negative tracking applied to body text or anything under about 20px.
4. The same tracking value at every heading size.
5. Small uppercase eyebrow labels above most section headings (three or more on one page).
6. Small uppercase text with zero or negative tracking.
7. Only the 400/600/700 weights of a single family; no real contrast.

Layout and color:
8. Indigo, violet or purple gradient, or gradient text, in the hero.
9. Centered hero with a pill badge above the H1 and two buttons below.
10. Three-up or bento feature cards, each with an icon in a tinted rounded square.
11. Uniform `rounded-xl`/`2xl` plus soft shadow on every card, over slate or zinc neutrals with one accent color.
12. Every section has identical vertical padding and alignment; nothing breaks the rhythm.

**Score:** 0 to 3 reads as intentional. 4 to 7 is partly default. 8 or more will read as "AI default" to most viewers.

### Severity

- **High:** hurts readability or performance. Negative tracking on body text, render-blocking third-party font CSS, missing fallbacks that cause visible layout shift, loading many unused weights.
- **Medium:** hurts differentiation. Untouched starter font, no pairing, no documented type system.
- **Low:** stylistic tells. Eyebrow overuse, gradient hero, uniform cards.

## Step 5: Recommendations

### Choosing fonts

- Brand guidelines always win.
- Avoid swapping one cliché for the next. Space Grotesk, DM Sans, Plus Jakarta Sans, Manrope, Outfit, Poppins, Satoshi, General Sans, Cal Sans, Instrument Serif, Fraunces and Playfair Display are what models usually reach for when told to be "distinctive." They aren't banned, but if you recommend one, justify it by the product's tone, not by "it isn't Inter."
- Propose **two or three specific options**. For each give:
  - why it fits this product's tone
  - license (OFL, commercial, or Adobe Fonts, which can't be self-hosted)
  - script and glyph coverage for the languages served
  - which weights or variable axes to load
- Keep the payload small: one variable file, or no more than four static weights per family, subset to the scripts needed.

### Tracking starting points

Tune these by eye at the rendered size; every typeface is different.

| Size / role | Starting value |
|---|---|
| Display, 48px and up | -0.02em to -0.03em |
| Headings, 24 to 40px | -0.01em to -0.02em |
| Body | 0 (the font's default) |
| Small text under 14px | 0 to +0.01em |
| Small uppercase labels | +0.04em to +0.08em |

Remove any global negative tracking from `body`, layout wrappers or base styles, and set it per heading level instead.

### Loading

- **next/font:** limit `weight` to what's used, set `variable` so Tailwind can reference it, keep `adjustFontFallback` on to reduce layout shift.
- **Everything else:** self-host woff2, use `font-display: swap` (or `optional` for non-critical faces), preload only the one or two files needed above the fold, and tune fallback metrics (`size-adjust`, `ascent-override`) to limit layout shift.

### Config snippets

Next.js (replace the placeholder imports with the chosen faces):

```tsx
// app/layout.tsx
import { BodyFont, HeadingFont } from "next/font/google"; // placeholders

const body = BodyFont({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const heading = HeadingFont({ subsets: ["latin"], variable: "--font-heading", weight: ["500", "700"] });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
```

Tailwind v4:

```css
@import "tailwindcss";

@theme {
  --font-sans: var(--font-body), ui-sans-serif, system-ui, sans-serif;
  --font-heading: var(--font-heading), ui-serif, Georgia, serif;
}
```

Tailwind v3:

```js
// tailwind.config.js
const defaultTheme = require("tailwindcss/defaultTheme");

module.exports = {
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-body)", ...defaultTheme.fontFamily.sans],
        heading: ["var(--font-heading)", ...defaultTheme.fontFamily.serif],
      },
    },
  },
};
```

### Beyond type

For layout and color tells, recommend one or two structural changes rather than a full redesign. For example: left-align the hero and drop the badge, replace the three-up icon cards with one real product screenshot or a two-column layout, or vary section rhythm with one full-bleed band. Don't change brand colors without asking.

## Step 6: Report format

```markdown
## Summary
One short paragraph: overall read, the single biggest issue, and the score (X/12).

## Findings
| # | Issue | Where | Severity | Evidence |
|---|-------|-------|----------|----------|
| 1 | ... | app/layout.tsx:12 | High | ... |

## Suggested changes
Before/after snippets for the top findings.

## Next steps
3 to 5 concrete actions, in order, each doable in under an hour.

## Checked and left alone
Things that looked like tells but are fine here, with the reason.
```

## Step 7: Applying fixes (only when asked)

1. Apply the top fixes as one change set: font loading, the tracking scale, label restyling. Leave layout changes for a separate step unless asked.
2. Run the build and fix any errors.
3. If a browser is available, take before and after screenshots of the same pages.
4. Write a short `TYPOGRAPHY.md` (or add to existing design tokens) covering the families and why they were chosen, the type scale, tracking per size, when uppercase labels are allowed, and a note not to reset these to starter defaults. This keeps future AI and human edits intentional.
