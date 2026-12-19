# Folio

A local-first reading journal for your books, progress, notes, and reviews. No account or external database is configured: personal data stays in this browser's local storage. Use **Profile & settings → Export** for a portable copy.

## Open the app

Open `index.html` directly, or serve this folder over HTTP for the smoothest catalog lookup experience:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Catalog

Catalog search uses the replaceable `OpenLibraryCatalog` adapter in `app.js` and Open Library's public Search API. Requests are initiated by the reader and cached in this browser. Open Library describes its API as intended for human-centered, low-volume lookup, recommends caching, and asks applications expecting regular frequent use to identify themselves with a User-Agent and contact. A deployed, higher-volume app should put this adapter behind a small server route and register its use case with Open Library. No API key is required for this prototype.

Catalog source links and the Open Library attribution appear alongside lookup results. Book metadata and covers are external; your own ratings, shelves, notes, and reviews are stored separately in this browser.

## Brand and storage

Change `DEFAULT_BRAND` in `app.js` to rename the product. Readers can also change the displayed name in settings. Data is device-local and does not sync between browsers or devices. There is no authentication or shared storage configured.
