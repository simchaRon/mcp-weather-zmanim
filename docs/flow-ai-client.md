# Flow: AI client (Gemini)

## What it does
`ai_client.js` is a chat in the terminal. You ask in free text. Gemini picks the MCP tools, the client calls them on the server, and Gemini writes the answer.

## Steps
1. Get a Gemini key at https://aistudio.google.com/apikey.
2. Copy `.env.example` to `.env` (a `.env` file already exists with an empty key).
3. Put the key after `GEMINI_API_KEY=` in `.env`.
4. Start the MCP server (see [flow-remote-mcp.md](flow-remote-mcp.md)) if you use the remote mode.
5. Run `npm run ai`.

## Rules
- `.env` holds the secret key. It is listed in `.gitignore`. Never share it or put it in docs.
- `npm run ai` loads `.env` with Node's `--env-file-if-exists` flag. No extra package is needed.
- `GEMINI_MODEL` (optional) changes the model. Default: `gemini-3.5-flash`. We tested `gemini-3.8-flash` and it timed out. `gemini-2.5-flash` is no longer available to new keys.
- A key set in the terminal environment wins over `.env`.

## Files
- `ai_client.js` - the client.
- `.env` - your real key (private).
- `.env.example` - the format, safe to share.
- `package.json` - the `ai` script.

## How to test
Run `npm run ai`. If the key is missing, it prints an error about `GEMINI_API_KEY`. With a key, ask for the weather in a city.
