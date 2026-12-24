# Aureatine design

Palette (user-supplied, from the brown reference image):
- Base surface: #EDE0D4
- Sand: #E6CCB2
- Latte: #DDB892
- Taupe: #B08968
- Caramel: #9C6644
- Cocoa: #7F5539
- Ink (body text): #4A2F20, muted text #6B4A38

Status colors (the only colors outside the brown palette):
- Success messages: green #2F7D4F
- Error messages: red #B3261E

Style: smooth flat (changed from neumorphism on 2026-12-24 at the user's request — "we will use smooth flat website").
The page is near-white `#FAF6F1`, raised surfaces are white `#FFFFFF`, and structure comes from a 1px hairline `rgba(46,30,21,0.12)` instead of a bevel. Elevation is a hint only: `0 1px 2px rgba(46,30,21,.06)`. Brown is an accent, not a surface treatment: filled accents (announcement, wallet, rewards banner, chat header, primary buttons) are solid cocoa `#7F5539` with white text. No inner-light shadows, no glass, no tinted overlays.
Motion was explicitly kept: GSAP entrances, the drifting light fields, tilt cards and the cursor all still run. The drift fields were turned down to a whisper (alpha 0.02–0.035) so they read as texture, not tint.

Contrast: body text (#4A2F20) on base (#EDE0D4) is above 7:1. White text on cocoa and caramel panels is used for every label on a dark fill.

Implementation: colors converted by role in the existing stylesheets. `src/theme.css` (renamed from `glass.css`) loads last in `src/main.jsx` and holds the tokens (`--base`, `--ink`, `--cocoa`, `--sh-out`, `--sh-in`, `--sh-press`, `--success`, `--error`). The QR code keeps its dark-on-light colors (#241d17 on #ffffff) so it scans reliably. The share card keeps its black bottom gradient, and only its red glow became caramel.

Skill guidance applied: impeccable craft floor (contrast, visible focus rings, themed selection, motion on transform and opacity only), taste-skill neumorphism rules (one light source, soft low-contrast shadows, pressed states), and aislop quality gate (92 healthy, 0 errors).

Open layout item: on `/leaderboard` at 390px, the motion toggle and AI launcher can overlap the bottom of the leaderboard list. Fix by layout (spacing above the fixed controls), not by styling the controls.

## Flat layer (src/flat.css, loaded last)

`src/flat.css` is imported after every other stylesheet in `src/main.jsx` and moderates them without rewriting them. It re-points the tokens (`--base`, `--surface`, `--ink`, `--line`, `--accent`, `--sh-out`, `--sh-in`, `--sh-press`) and adds a hairline border to the 101 surfaces that previously only read as surfaces because of their bevel.

Two mechanical sweeps ran once, in the component stylesheets, so the flat tokens actually reach everything:

1. Literals → tokens: `#EDE0D4` → `var(--base)`, `rgba(127,85,57,0.55)` → `var(--accent)`, `rgba(127,85,57,0.28)` → `var(--line)`.
2. Every bevel shadow → flat token: any `box-shadow` (or component shadow custom property such as `--shop-raised`) containing a brown or white rgba became `var(--sh-out)` / `var(--sh-in)`.

Known leftovers, deliberately not "fixed" by force:

- `src/theme.css` still carries the old dark shell at the top (`body{background:var(--ink)}`, `a{color:var(--mist)}`, `h1-h4{color:#fff}`). `--mist` and `--red` were undefined; the flat layer defines them so nothing resolves to an invalid value.
- axe reports a handful of `color-contrast` nodes on `/` and `/rewards` where it samples a background that is not actually behind the text (the wallet's cream label and the drift fields). The same rule flags cream-on-cream text that was already invisible in the neumorphic version.
- `hyperframes` (0.10.68) is a devDependency only. It is HeyGen's HTML→MP4 renderer, not a UI kit: nothing in `src/` imports it and it is not part of the site bundle.
