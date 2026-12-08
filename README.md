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
- **Web app: playground.**
  - Example characters only; picture upload comes in Phase 3.
  - Tickable rounds, print, and download as text.
- **Not yet:** her own base (Phase 2), PDF booklet and 3D preview (Phase 2), picture recognition (Phase 3).

The numbers have not been test-crocheted yet.

## Run it

You need Node.js 20 or newer.

```bash
npm install
npm run dev        # web app at http://localhost:5173
npm test           # engine tests (property tests included)
npm run examples   # writes the demo recipes to examples/*.md
npm run build      # static site in apps/web/dist
npm run preview    # serve the built site locally
```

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
| `apps/web` | The app (Vite + React + TypeScript, static PWA) |
