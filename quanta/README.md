# Quanta

The study site at `quanta.zeromoonlabs.in`. CSIR-NET Physical Sciences comes first; each exam gets its own folder of pages.

- `node build.mjs` builds the site into `dist/`. It needs only Node.
- `content/` holds the notes, formulas, questions and cards as plain text. `src/math.mjs` sets the formulas.
- `src/plots.mjs` draws each graph from its real function.
- `src/client/` is the browser code. Progress stays in the browser under keys starting with `quanta.`.
- `node test.mjs` checks the content and every link, after a build.

Cloudflare Pages: root directory `quanta`, build command `node build.mjs`, output directory `dist`.

The older app at the root of this repository is separate and isn't used here.
