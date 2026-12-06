# Ways of Seeing — Adivasi (Indigenous) Media, Archives, and Maps

A static site: plain HTML, CSS, and JavaScript, no build step.

- `index.html` — the page
- `assets/js/wos-data.js` — every catalog record (add records here; IDs `WOS-###` are permanent and never reused)
- `assets/js/wos-catalog.js` — renders the catalog, the Readings bibliography, and the counts from the data file
- `assets/css/style.css` — styles
- `_tools/` — helper scripts, run from the repo root (never on the live site):
  - `build-films-map.py` and `build-films-all.py` — rebuild the Counter-Mapping datasets from the catalog and the film dataset workbook
  - `bunny-publish.py` — upload a finished film to Bunny Stream (library 766686) and wire it into the site

## Publishing a film

Arpit's own films stream from Bunny Stream. To add or replace one:

1. Make sure the film has a catalog record in `assets/js/wos-data.js` (title, maker, year, description, still).
2. Run `python3 _tools/bunny-publish.py publish <file.mp4> --id WOS-###`. It creates the Bunny video, uploads the file, waits for encoding, then writes the Bunny ID into the catalog record, the `screening.html` thumbnail link, and both Counter-Mapping datasets. Add `--dry-run` to see the plan first.
3. Review with `git diff`, then commit and push. GitHub Pages serves the result at waysofseeing.in.

The key lives in `~/.config/bunny/stream.env` (`BUNNY_STREAM_KEY=...`), never in the repo. `patch --id --guid` wires in a video already in the library; `list` and `status <guid>` check the library.

The archive links to work where its makers host it and does not re-host anyone else's media.
Curated by Arpit Gaind, with gratitude to the AKHRA collective, Ranchi. Contact: contact@arpitgaind.com
