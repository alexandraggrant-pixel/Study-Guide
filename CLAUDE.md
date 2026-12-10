# CLAUDE.md

Context file for Claude Code sessions working in this repo. Read this first.

## What this repo is

Personal, ongoing study guide site for Fred, a college student. Each class
gets its own subfolder with a study guide; a root `index.html` links out to
all of them. Hosted live via GitHub Pages.

**Repo:** `alexandraggrant-pixel/Study-Guide`
**Live site:** `https://alexandraggrant-pixel.github.io/Study-Guide/`

## Read before doing any content or design work

This repo has a hard-required learner profile and content rulebook. Read
both files in full before writing, styling, or restructuring anything:

- `context files and rules/CONTENT_GUIDELINES.md` — the human-readable
  version: learner profile, hard content rules, the knowledge-displacement
  rule, format/delivery constraints
- `context files and rules/study-rules.json` — same rules, structured, for
  quick programmatic reference

These aren't nice-to-haves. Things like visual-first layout, no dense
number-crunching, chunked low-working-memory screens, untimed pacing, and
strong contrast/focus-visible states are non-negotiable design constraints,
not style preferences. When in doubt, re-check those files rather than
guessing.

## Repo structure

```
/
├── index.html              ← homepage, cards linking to every class
├── style.css                ← shared design system (fonts, colors, layout)
├── context files and rules/
│   ├── CONTENT_GUIDELINES.md
│   └── study-rules.json
├── cfs-200/index.html       ← Intro to CFS
├── cj-200/index.html        ← Intro to Criminal Justice
├── mth-130/index.html       ← College Algebra
├── the-112/index.html       ← Theatre Appreciation
├── soc-200h/index.html      ← Understanding Society Hon (CT)
├── uni-100/index.html       ← Freshman First Class
├── field-manuals/           ← PERMANENT — see "Field manuals" below
│   ├── linux/index.html
│   └── python/index.html
└── secplus/                 ← PERMANENT — see "Certifications: Security+" below
    ├── index.html           ← hub: 12 lesson cards, domain progress bars
    ├── lesson01.html …      ← thin shells, one per lesson
    ├── secplus.css / secplus.js  ← shared lesson engine
    └── data/                ← course.json + one lessonNN.json per lesson
```

Each class folder's `index.html` is currently a "coming soon" stub until
material starts landing from that class. Content structure per guide
(summaries, key terms, practice questions, etc.) is decided per-class once
real material exists — don't assume a template that hasn't been agreed on.

## Field manuals

Living per-tool references (Linux, Python; add Git or others only when
Fred actually starts using them — no empty shelves). Organized by TOOL,
never by class or assignment, because they outlive any one semester.

**Permanent:** the semester turnover checklist below does NOT touch
`field-manuals/`. Never archive, delete, or rename these during turnover.

**Public-repo rule (hard line):** this repo is public. Field manual entries
are reference material only — what a command does, syntax, Fred's own
explanations, mistakes and why. NEVER add lab answers, step-by-step
walkthroughs of graded labs, screenshots of graded work, or rubric content.
If a note mixes the two, keep the reference part and drop the rest, and
tell Fred what was dropped.

**Content rules:** every card follows `CONTENT_GUIDELINES.md` in full,
same as the class guides. How that applies here:
- One command or concept per card. Never stack several on one card.
- No number-crunching: anything numeric (e.g. octal permissions like
  `chmod 755`) gets a visual, pattern-based route such as color-coded
  read/write/execute boxes, never arithmetic.
- Mnemonics for anything with an order (flag sequences, argument order).
- Short chunks, not prose. Written/visual carries the full meaning.
- Look-alike warnings are a dyslexia aid: always fill that field when a
  command has an easy-to-swap character or a near-twin command.
- If a review or quiz mode is ever added, track by section and keep
  light review of strong sections (knowledge-displacement rule).

**Card format** (template block lives in each manual's `index.html`):
command · What it does · Think of it like (analogy) · Example ·
What broke · Look-alike warning (dyslexia traps like `-l` vs `-1`) ·
See also (cross-links between manuals).

**Workflow:**
1. Fred captures messy notes in the moment and hands them over.
2. Claude turns them into cards. Substance (what it does, example,
   what broke) comes from Fred's notes; Claude handles format,
   structure and cross-links.
   **Analogies are Claude's job:** suggest one for every card, anchored
   in Fred's own world wherever it fits — live production and broadcast
   (HerdVision), stage management and run crew, haunt work, and
   forensics/investigation. A generic analogy only when none of those
   fit. Fred approves or swaps it during review.
3. If a note gets a command wrong, FLAG it to Fred — never silently fix.
   Catching the wrong mental model is the learning.
4. Show Fred the finished cards. Push only after he approves.

## Certifications: Security+ (`secplus/`)

CompTIA Security+ SY0-701 guide for a ~12-week spring bootcamp. Not a
semester class.

**Permanent:** the semester turnover checklist does NOT touch `secplus/`.
Never archive, delete, or rename it during turnover.

**Sources:**
- Primary: the Moraine Valley LAN 153 course,
  https://sands-mvcc.github.io/lan153/ (`lessonNN.html`). Follow each
  lesson's topics, order, terms and activities. Reword everything; never
  copy its text.
- Cross-check: the official SY0-701 objectives. Objective items the course
  never teaches go in clearly labeled "Extra … (objectives cross-check)"
  sessions at the end of the lesson. Items the course teaches in a later
  lesson go in that lesson's `later` list (shown under the checklist), not
  as cards.
- The cloud environment needs `sands-mvcc.github.io` on its network
  allowlist to read the source (the personal "Study-Guide" environment has it).

**How it's built:** every lesson page is the same template, rendered by
`secplus.js` from `data/lessonNN.json`. To add a lesson: write
`data/lessonNN.json`, copy `lesson01.html` and change its `data-src` and
`<title>`, then add `"file"` and `"data"` to that lesson in
`data/course.json` (that turns its hub card from "Coming soon" to active).

**Lesson JSON rules:**
- Layers per lesson: Big Picture (one analogy story, three ideas) →
  sessions of ~8–10 concepts → one concept card at a time → mnemonic cards
  (`"type": "mn"`) for every list or sequence → flip review → untimed
  check → coverage checklist → "Go deeper" links (read after the cards).
- Each concept: `term`, `obj`, `group`, `icon`, `meaning` (1–2 short
  sentences), `analogy` (tied to the lesson's Big Picture story), optional
  `visual` (diagram), `lookalike`, `covers` (extra checklist terms on the
  same card), and `q`.
- **Quiz rule:** in `q.c`, the FIRST choice is always the correct one. The
  engine shuffles choices on screen.
- Mnemonic `rows` are `[letter, word, hint, optional color]`. A row
  `{"divider": "label", "color": "g3"}` splits a mnemonic into groups of
  different KINDS (e.g. at rest vs. in transit) so nothing implies a false
  order.
- `deeper` is `{start, graded, more}`: `start` = the lesson's simulators
  and practice activities (visible), `graded` = graded activities/labs
  (visible, tagged), `more` = full source lesson, deep dives, outside
  modules, source knowledge check (collapsed). Keep the visible part short.
- No math, no key-length arithmetic. Numbers only as names (SHA-256).
- Progress is stored in localStorage key `secplus.v1` (try/catch wrapped):
  per-concept results roll up to the five exam domains on the hub. A
  domain that drops from its best score shows a gentle "slipped, mix in a
  quick review" note (knowledge-displacement rule).

## Design system notes

- Fonts: **Atkinson Hyperlegible** (body) + **Lexend** (headings) — both
  chosen specifically for reading accessibility. Don't swap these without
  an explicit request.
- Six accent colors, one per class, consistent from the homepage card
  through to that class's own page (`--c-cfs`, `--c-cj`, `--c-mth`,
  `--c-the`, `--c-soc`, `--c-uni` in `style.css`). Permanent sections have
  their own: `--c-linux`, `--c-python`, `--c-sec` (Security+).
- Dark mode exists: `theme.js` + `:root[data-theme="dark"]` in `style.css`.
  Every accent has a separately tuned dark value; check AA contrast in both
  modes when adding one.

## Semester turnover

The class list above (`cfs-200`, `cj-200`, `mth-130`, `the-112`, `soc-200h`,
`uni-100`) is specific to the current semester — it will change every term
and should not be treated as permanent. This file's folder list needs a
manual update whenever classes change, or it'll go stale and mislead future
sessions.

**Trigger:** if Fred says something like "time to create a new page/pages
for the new semester," "new semester setup," or similar, walk through this
checklist rather than just creating a stub folder:

1. Ask which classes are on the schedule this term (code + full name for
   each)
2. Ask what should happen to last semester's folders — archive/leave as-is,
   or delete
   (Leave `field-manuals/` and `secplus/` alone; they are permanent.)
3. Create the new class subfolder(s) following the existing stub pattern
   (see any current `*/index.html` for the template) and existing accent
   color system in `style.css` — assign new accent colors for new classes if
   needed
4. Add each new class as a card on the homepage (`index.html`)
5. Update the "Repo structure" class list in *this* file (`CLAUDE.md`) to
   reflect the new semester
6. Remind Fred that per-class content structure is still decided in the
   claude.ai project chat once real material lands — don't build out guide
   content here, just the stub/scaffold
7. **Async / online / lab class check:** for each new class, ask whether
   it's online or asynchronous. If yes, tell Fred to run the async
   execution-plan talk from `claude/async_class_playbook.md` in the
   Marshall Ops project (call times, accountability, Week 0 checklist).
   If the class teaches a tool (Linux, Python, Git...), check whether a
   field manual exists for it; if not, offer to create one, and remind
   him of the capture habit (`history` dump at the end of each lab).

## Workflow notes

- All repo writes (creating files, editing, committing, pushing) happen
  through Claude Code, not the claude.ai chat interface.
- Conceptual planning, content-structure decisions, and reviewing class
  material happen in the claude.ai project chat first — Claude Code is for
  execution once a spec is agreed on there.
- Default git flow: commit directly to a working branch, then merge
  straight to `main` and push — no pull request needed unless Fred
  explicitly asks for one.
- When Fred states a standing preference like the above ("always do X",
  "default to Y"), add it to this file (or wherever the relevant context
  lives) right away rather than relying on chat memory, since sessions
  don't carry context forward on their own.
