# Kathaquill

Kathaquill is a private, local-first book tracker with a native Android companion and a first-class web app. Readers can search the Open Library catalog, keep custom shelves, update progress, save private ratings and reviews, write notes and quotes, and import or export their own reading data.

## Web app

Use Node.js 18 or newer for the local server:

```sh
npm start
```

Open `http://localhost:3000`. Catalog lookup and cover images use Open Library. Search is a human-facing lookup, with provider attribution in results and book details. The catalog adapter is replaceable. Catalog search needs an internet connection; books and writing remain in browser storage when offline.

## Android app

The Android app is packaged with Capacitor as a native Android project. The main app UI is shared with the web product inside Android's native WebView; this is an installable APK, not a PWA. Android Studio, Java, and the Android SDK are required to build it.

```sh
npm run android:debug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Open the native project with:

```sh
npm run android:open
```

The Android WebView has its own private local storage. It does not sync with browser data or another device. Android back closes an open dialog, returns to Home from a tab, then exits the app.

## Optional Groq journal tool

The journal question tool is opt in. When the reader checks the consent box and submits a question, the saved notes and quotes are sent to Kathaquill's server and Groq. The API key stays server side; the generated answer is not saved automatically.

On Vercel, set `GROQ_API_KEY` in the project environment and redeploy the server routes. For local AI testing, put `GROQ_API_KEY` in `.env` before `npm start`. A static-only host without the `/api/ai` and `/api/status` functions cannot run this tool.

The web app uses its own deployment URL for the API. The packaged Android app needs the deployed Kathaquill HTTPS URL entered once in **Settings → Groq connection → Service URL for the Android app**. No Groq key is stored in the Android app.

## Personal data

Books, editions, progress, goals, personal ratings, reviews, notes, quotes, and custom shelves are stored locally on the current browser or Android app. There is no account or sync service in this version. The Goodreads importer reads a CSV export only, previews and flags matches before import, and never requests Goodreads credentials or imports community content. JSON and CSV export are available in Settings.

## Interface redesign

The reading lobby, Discover, library, custom shelves, journal, settings, and book dialogs share a single responsive stylesheet. Desktop uses a reading rail, tablets use a top navigation strip, and phones use four bottom destinations with Settings in the header. The progress editor accepts an exact page or percentage. Cover art loads from Open Library with typographic fallbacks when unavailable.

The redesign was manually reviewed at 320px and 390px phone widths, an 800px tablet width, and desktop widths. The reading flow covered adding a book, saving a private rating and review, updating progress, creating a shelf, and opening the review.

## Margins — permanent Kindle annotation archive

**Journal → Margins** opens your private, independently hosted annotation archive.
A lightweight worker on your own Ubuntu server checks the Kindle Notebook about every
15 minutes, imports newly visible passages and notes, and never deletes annotations
simply because a loan expires or disappears from the Notebook.

See [Margins server setup](margins/README.md). This is an opt-in service, not a
public Vercel API, and requires a one-time Amazon sign-in and private server setup.
