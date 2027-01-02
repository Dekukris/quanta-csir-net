# Quanta

The study site at `quanta.zeromoonlabs.in`. CSIR-NET Physical Sciences comes first; each exam gets its own folder of pages.

- `node build.mjs` builds the site into `dist/`. It needs only Node.
- `content/` holds everything a reader sees in a topic, one text file per unit, plus `links.txt` for free material elsewhere.
- `src/math.mjs` sets the formulas. `src/plots.mjs` draws each graph from its real function.
- `src/client/motion.js` draws the moving bands: one for the front page and one for each unit.
- `src/client/demos.js` holds the moving demonstrations and `stage.js` runs them.
- The rest of `src/client/` is the browser code. Progress stays in the browser under keys starting with `quanta.`.
- The build puts styles and scripts in a folder named after their contents, because browsers keep old copies for hours.
- `node test.mjs` checks the content and every link inside the site, after a build.

## Colours

An indigo frame holds one pale panel. Each unit has a yellow, lilac, sky or mint field with a thin dark outline, set near the top of `public/style.css`. Canvas drawings read their colours from the same place. There is no dark theme on purpose.

The menu is a rail on the left on wide screens and a bar at the bottom on phones. The front page's "Up next" card and progress bars use what the reader has marked as done, kept in their own browser.

## Writing a topic

Each line starts with a mark and a space. Topics appear in the order they are written.

| Mark | Meaning |
| --- | --- |
| `@` | New topic: `slug \| Name`. Don't change a slug later, because links and saved progress use it. |
| `>` | A paragraph of explanation |
| `&` | The demonstration to show, by its name in `demos.js` |
| `-` | A key idea |
| `=` | A formula: `name :: formula :: note` |
| `#` | A step of the method |
| `!` and `~` | A solved example and its steps |
| `?` | A question: an id such as `B41`, then the question. The letter is the exam part. |
| `*` and `x` | The right option and the wrong ones, in the order shown |
| `.` | Why the answer is right |
| `+` | A flash card, after `@ cards`: `front :: back` |

Maths inside a sentence is found automatically. Write `$…$` round any that is missed.

Cloudflare Pages: root directory `quanta`, build command `node build.mjs`, output directory `dist`.

The older app at the root of this repository is separate and isn't used here.
