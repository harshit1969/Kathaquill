# Kathaquill

Kathaquill is a local first Reading Room for books, reader made collections, private notes, and explained connections between books.

## Run locally

Use Node.js 18 or newer. Copy `.env.example` to `.env`, add your Groq key, and start the app:

```sh
cp .env.example .env
# edit .env and set GROQ_API_KEY
npm start
```

Then open `http://localhost:3000`. The key stays on the server. The default model is `openai/gpt-oss-120b`; set `GROQ_MODEL` in `.env` to use another Groq production model.

AI is opt in. A journal question sends the reader’s saved notes and quotes with that question. Connection suggestions send notes from the selected books. Review drafting sends only the traces selected in the journal. Responses cite source note IDs where applicable, and AI does not save anything automatically.

Groq runs through the server-side `/api/ai` route. On Vercel, add `GROQ_API_KEY` to the project environment for the deployments you use; `api/ai.js` and `api/status.js` are Vercel Functions and read the key on the server. For local development, set the same key in `.env`. A static-only host without serverless functions cannot run the Groq tools. The app shows the current deployment configuration in Profile & settings.

The local server binds to `127.0.0.1` by default. Set `HOST=0.0.0.0` in the host environment when running it behind a managed web service or reverse proxy.

## Books and privacy

- Catalog lookup uses Open Library’s Search API. Results and covers link back to the catalog provider; edition information depends on what it has available. See [Open Library API guidance](https://openlibrary.org/developers/api).
- Books, collections, reading history, notes, reviews, and goals are stored in this browser. There is no account or cross device sync in this version.
- Goodreads CSV import previews the reader’s own export before adding anything. It does not request Goodreads credentials or import community content.
- Use Profile & settings to export a JSON backup or CSV.
