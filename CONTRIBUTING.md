# Contributing

Everything in the repository (code, comments, issues, pull requests) is written in English.
**Never** share a real GEDCOM file or screenshots showing living people: use `public/demo.ged`.

Contributions are accepted under the licence of the project, [PolyForm Noncommercial 1.0.0](LICENSE).

## Test it
The most useful help: load your own GEDCOM file and report what is missing or odd, with the name of the software
that exported it. The demonstration family lives in `scripts/make-demo.mjs`; change it there, then run
`node scripts/make-demo.mjs`.

## Translate the application
1. Copy `src/locales/en.json` to `src/locales/<code>.json` (`de.json`, `it.json`, `pt.json`…).
2. Set `meta.code` to the same code and `meta.name` to the language's own name.
3. Translate the values only. Keep the keys and the `{placeholders}`.
4. Try it without installing anything: in the application, **Menu → Load a language file**.
   (It lasts until the page is reloaded.)
5. Open a pull request with your file, or an issue with the file attached.

The application picks up new files automatically. `npm test` checks that no key or placeholder is missing.

## Create a theme
Copy a file of `src/themes/`, give it a new `name`, change the colours.
`mapFilter` is a CSS filter applied to the map (`none`, `sepia(0.4)`, `invert(0.9) hue-rotate(180deg)`…).
Try it with **Menu → Load a theme file**, then open a pull request.

## Code
Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first. A change of behaviour or design updates the specifications, the
architecture and the READMEs in the same pull request.

`npm test` and `npm run build` must pass. GEDCOM content is untrusted: build elements with `h()`, never `innerHTML`.
