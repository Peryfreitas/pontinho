# Pontinho

**App:** https://peryfreitas.github.io/pontinho/

Amigurumi crochet recipes from a reference picture. Recipes are in PT-BR (the default) and EN-US.

It runs entirely in the browser. There is no server, no account and no AI service, so nothing costs money to run and nothing leaves the device. It installs from a link on a phone or a computer, and it works offline once it has been opened. Three optional helpers, small AI models, can be downloaded once to run on the device as well (see [On-device helpers](#on-device-helpers)).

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
  - Every colour choice also offers "Outra cor…": she taps a colour map (or a row of greys), makes it softer or more vivid, and sees it with its yarn name. A hex code is shown and can be typed, but never has to be. Her colours are kept with the character and named in the recipe like the others.
  - She can add up to four more pictures of the same character: from the side, the back, the front or close up. Each has its own cut-out, and on any of them she can pick a colour or tap a part to measure it; each is scaled to the main picture by the character's height (a close-up by the head). A side view shows how far a snout, a belly or a tail sticks out, and a back view how far the hair hangs; she adds or ignores what they find. A sheet with the character from several sides can be split into pictures.
  - Everything runs on the device, with ordinary image processing, and nothing is uploaded. Optional on-device AI helpers can do the hard cut-outs, trace a tapped part by its shape, and suggest the body shape.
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
| `picture` | Optional: the scaled-down picture (JPEG data URL), her cut-out (run-length encoded) and her guide lines, and any more pictures of the character (`views`: what each shows, the picture and its cut-out, and a close-up's head lines) |
| `snapshot` | The recipe exactly as it was generated |
| `progress` | The rounds she has ticked. It is kept up to date while she crochets |

An opened recipe is shown exactly as it was saved, so later engine changes never alter a pattern she is in the middle of. If today's engine would write it differently, a note says so and offers the new version.

## On-device helpers

They are optional and off until she downloads them, from "On-device helpers" on the main page or from the button where each one is used. Each is an AI model that runs in the browser: [Transformers.js](https://github.com/huggingface/transformers.js) with ONNX Runtime (WebAssembly, one thread), in a Web Worker. The models download once from huggingface.co and stay in the browser's storage, so they work offline. The picture never leaves the device. The engine that runs them (14 MB) is part of the app and is stored with the first helper.

| Helper | Model (8-bit) | Download | Licence | Where it shows | On the test pictures |
|---|---|---|---|---|---|
| Better cut-out | `briaai/RMBG-1.4` | 44 MB | BRIA RMBG-1.4 (non-commercial) | Cut-out step: "Cut out with the helper" | Joined with the colour cut-out, 51 of 55 at ≥ 0.95 overlap (48 without). A photo goes from 0.37 to 0.98. |
| Tap to trace | `Xenova/slimsam-77-uniform` | 14 MB | Apache-2.0 | Measuring an extra part by tapping it | 26 of 27 taps traced right (25 by colour alone) |
| What is it? | `Xenova/clip-vit-base-patch32` (image half) | 89 MB | MIT | Colours and parts: a suggested body shape, used only if she confirms it | 49 of 55 right |

On a desktop, one cut-out takes about 5 s. Tracing takes about 5 s to prepare a picture, then 0.2 s per tap, and a shape guess takes 0.1 s. A phone is several times slower. The shape descriptions (`src/helpers/prompts.ts`) are embedded once, by `node apps/web/scripts/kind-prompts.mjs`, into `src/helpers/kinds.json`, so the phone downloads only the image half of the model.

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
| `apps/web/src/helpers/` | The optional on-device helpers: catalog, worker, download and removal, how their answers are used |
| `apps/web/src/store.ts` | Saved recipes (IndexedDB) and the `.pontinho.json` format |
