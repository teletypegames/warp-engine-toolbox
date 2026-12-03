# LibreSprite palettes

The palette presets of WarpEngine Paint. These are the built-in palettes of
[LibreSprite](https://github.com/LibreSprite/LibreSprite), copied unchanged from
its `data/palettes/` folder at commit `5f8c7ed908245d0663bb2715f1730d76273c032e`.

LibreSprite is distributed under the GNU General Public License v2.0. The
authors of the palettes are named in the files' own comments where LibreSprite
names them, for example:

- Arne Niklas Jansson: a64, arne-paldac, arne16, arne32, cg-arne, copper-tech,
  cpc-boy, eroge-copper, jmp, psygnork
- Adigun A. Polack: aap-16, aap-64, aap-splendor128
- Richard "DawnBringer" Fhager: db16, db32
- Joseph White: pico-8

The rest are the colors of machines and standards (CGA, NES, Game Boy, ZX
Spectrum, VGA mode 13h, X11 and others).

`npm run palettes` (`scripts/palettes.mjs`) builds
`src/domain/model/paint/palette-preset.data.ts` from these files, and
`npm run palettes:check` fails when that file is out of date. To add a
palette, put its `.gpl` file here, give it a label in `scripts/palettes.mjs` and
run the script.
