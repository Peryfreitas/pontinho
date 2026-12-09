# Pontinho

**App:** https://peryfreitas.github.io/pontinho/

Amigurumi crochet recipes from a reference picture. Recipes are in PT-BR (the default) and EN-US.

It runs entirely in the browser. There is no server, no account and no AI service, so nothing costs money to run and nothing leaves the device. It installs from a link on a phone or a computer, and it works offline once it has been opened.

## Status

- **Stitch engine (Phase 1): done.**
  - Generates one recipe per part: head, hair, body, arms, legs, clothes, headwear, accessories, details. It also writes a cover and an assembly recipe.
  - Three fit modes: an entire character at a chosen size, parts for her own base, or stand-alone pieces.
  - Every round is recounted, and every join between parts is checked.
  - Two proportion styles: **chibi** (the default: big head, small body) and **classic** (body nearly as wide as the head). The classic numbers were calibrated on free doll patterns from the web and checked on patterns kept out of the fit; chibi is unchanged.
- **Stitch choice: done.** X falso (the default), ponto V, or X verdadeiro, plus an optional measured sample that overrides the built-in sizes. See [Stitches](#stitches).
- **Picture upload: first version.**
  - She sends a picture of the character, from the front and whole.
  - The app cuts it out, finds the head, body and legs, picks out the main colours, and drafts a character from them.
  - She checks each step: the cut-out, the guide lines, then the colours and parts, which she can change in a form or pick from the picture with a pipette (⌖).
  - Everything runs on the device, with ordinary image processing. There is no AI model and nothing is uploaded.
- **Saved recipes: done.** See [Saved recipes](#saved-recipes).
- **Web app:** tickable rounds, print, copy, and download as text. It works on phones.
- **Not yet:** her own base (Phase 2), PDF booklet and 3D preview (Phase 2).

The numbers have not been test-crocheted yet.

## Run it

You need Node.js 20 or newer.

```bash
npm install
npm run dev        # web app at http://localhost:5173
npm test           # engine tests (property tests included) and picture tests
npm run examples   # writes the demo recipes to examples/*.md
npm run build      # static site in apps/web/dist
npm run preview    # serve the built site locally
```

## Stitches

The single crochet (pb) can be made three ways. They are the same stitch but give different sizes:

| In the app | Also called | How it is made | Size used |
|---|---|---|---|
| **X falso** (default) | false X, "yarn under" sc | Hook over the yarn when pulling up the loop (yarn under), normal yarn over to finish | Same as ponto V: the one published side-by-side measurement found no difference in width or height |
| **Ponto V** | traditional pb, standard sc, "yarn over" | Yarn over both times | Built-in gauge for the yarn and hook |
| **X verdadeiro** | true X, crossed sc | Yarn under on both steps, so the stitch's legs cross | Stitches 0.8× as wide and rows 0.83× as tall, so about 25 % more stitches per round and 20 % more rounds. This comes from a single small published test |

The evidence for these sizes is thin, so the app offers **Medir o meu ponto**. She crochets a flat disc (magic ring, +6 per round) to round 6–12 and measures its diameter. That fixes the row height and stitch width for her own hands, yarn and hook, and it overrides the built-in factors.

Other stitches people mention for amigurumi were left out on purpose:

- Half double crochet (mpa) would break the +6-per-round geometry.
- Back- and front-loop-only rounds are techniques used on single rounds, not a fabric stitch.
- There is no reliable size data for the waistcoat (knit) stitch.

## Saved recipes

Recipes are saved on the device, in the browser's IndexedDB storage. "Minhas receitas" lists them, opens them, deletes them, and exports or imports them as `.pontinho.json` files. Files are the way to keep a copy or move a recipe to another device.

A file is plain JSON:

| Field | What it holds |
|---|---|
| `format`, `version` | `"pontinho-recipe"`, `1` |
| `id`, `name`, `savedAt`, `app` | Identity, her name for it, when it was saved, and the app version that saved it |
| `project` | Everything needed to make the recipe again: the character, its colours, which parts, and the settings (mode, height, yarn, hook, stitch, proportions, measured sample) |
| `picture` | Optional: the scaled-down picture (JPEG data URL), her cut-out (run-length encoded) and her guide lines |
| `snapshot` | The recipe exactly as it was generated |
| `progress` | The rounds she has ticked. It is kept up to date while she crochets |

An opened recipe is shown exactly as it was saved, so later engine changes never alter a pattern she is in the middle of. If today's engine would write it differently, a note says so and offers the new version.

## Share it

The app is published with GitHub Pages. Every push to `main` runs `.github/workflows/deploy.yml`: typecheck, tests, build, then publish. Pull requests run the same checks without publishing (`ci.yml`).

`apps/web/dist` is a plain static folder, so any other static host (Cloudflare Pages, Netlify…) could serve it as-is.

## Layout

| Path | What it is |
|---|---|
| `packages/engine/src/spec.ts` | What a character is made of (outfit, face, hair, garments, headwear, accessories, details) and what is being asked for |
| `packages/engine/src/dims.ts` | Shared sizes: the standing-chibi proportions, the classic ratios, or her own base's numbers |
| `packages/engine/src/calibration.ts` | Fitted constants for the classic proportions |
| `packages/engine/src/geometry.ts` | Shapes → stitch counts (classic sphere, outline lathe, eye sizes) |
| `packages/engine/src/distribute.ts` | Stitch arithmetic: spreading increases and decreases the way patterns write them |
| `packages/engine/src/parts/` | One generator per kind of part |
| `packages/engine/src/planner.ts` | Splits a request into recipes, picks variants, validates, estimates yarn/time |
| `packages/engine/src/validate.ts` | Recounts every round and checks that parts fit each other |
| `packages/engine/src/render/` | PT-BR / EN-US wording (Brazilian notation: pb, aum, dim, AM…) |
| `packages/engine/src/gauge.ts` | Row height and stitch width from yarn, hook and stitch, or from her measured disc |
| `apps/web` | The app (Vite + React + TypeScript, static PWA) |
| `apps/web/src/picture/` | Picture analysis: cut-out, measures, colours and roles, colour names, first character draft |
| `apps/web/src/editor/` | The three-step picture editor and the character form |
| `apps/web/src/store.ts` | Saved recipes (IndexedDB) and the `.pontinho.json` format |
