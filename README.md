# CAPSTONE 467 – Connecting to API & Recipe Reccomendation Prototype 

This is a tiny Node/Express demo that fetches recipes from Spoonacular (by ingredients) and exposes:
- `GET /recipes?ingredients=a,b,c&limit=N` → normalized list with used/missed ingredients
- `GET /recipes/:id` → details (readyInMinutes, servings, steps, sourceUrl)
- A simple browser UI app served at `/` to try it locally for yourself.

## Features
- Headerless/zero-build front end: open `http://localhost:3000` and click **Demo**
- Normalized JSON for easy dashboard integration
- Health check at `/health`
- `.env` support for secrets (ignored by git)
-You must either generate your own API key for the .env file at Spoontacular's website or you can just view the backup results from TheMealDB which do not require an API key. Basically, it will work without the Spoontacular API key, but the search results arent as good. 

## Quick Start
```bash
npm install

# Put your Spoonacular key in a .env file at repo root (no quotes, no spaces)
# .env
SPOONACULAR_KEY=YOUR_KEY_HERE

npm start
# open http://localhost:3000
