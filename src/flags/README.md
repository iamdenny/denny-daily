# Flag images

Vendored 4:3 SVG flags for the 192 practice countries, from
[flag-icons](https://github.com/lipis/flag-icons) v7.5.0 (MIT, see
[LICENSE](LICENSE)), copied into this repository so the site has no
external CDN dependency.

They replace flag emoji in the quiz and catalog: Windows does not render
regional-indicator flag emoji and shows two-letter country codes instead,
which would both hide the flag and give away the quiz answer. File names
are lowercase ISO 3166-1 alpha-2 codes (`kr.svg`, `jp.svg`, ...); see
`flagSrc` in `../logic.js`.
