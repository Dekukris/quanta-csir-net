# ZeroMoon Labs website

The company site at https://zeromoonlabs.in. Plain pages with no scripts, cookies or outside requests.

- `node build.mjs` writes the site to `dist/`. It needs only Node.
- `site.mjs` has the email address, dates and the list of apps. To add an app, add it to `apps` and give it a page in `pages/`.
- `art/` holds drawings that go inside a page. Quanta's card moves with CSS alone.
- `pages/` holds one file per page, starting with its title and description. `public/` is copied as it is.
- Cloudflare Pages project `zeromoonlabs` builds this folder on every push.

If CrayonPDF starts sending anything anywhere, change `pages/privacy-policy.html` first.
