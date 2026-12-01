# Flow: examples runner

## What it does
`examples.js` runs 9 example calls against the MCP server, one after another.
For each example it prints to the console:
- the title and a short explanation,
- the exact tool call,
- how long it took,
- the status (success or error) and the result,
- a summary table at the end.

## Steps
1. Start the MCP server and ngrok (see [flow-remote-mcp.md](flow-remote-mcp.md)).
2. Run `npm run examples` to run all examples.
3. Run `npm run examples -- 5` to run only example 5. You can list several: `npm run examples -- 5 6 7`.

## The examples
1. List the server tools.
2. Today weather.
3. Weekly forecast.
4. Clothing advice.
5. Zmanim for today (no date).
6. Zmanim for tomorrow (date in `YYYY-MM-DD`).
7. Bad date (`"היום"`): the server falls back to today.
8. City that does not exist: shows how errors look.
9. Tool that does not exist: shows how a bad call fails.

## Rules
- Each example is in its own try/catch. One failure does not stop the others.
- The server URL comes from `MCP_SERVER_URL` (read from `.env`), or `http://localhost:3000/mcp`.
- To add an example, add an object (`title`, `explain`, `run`) to the `EXAMPLES` list in `examples.js`.

## Files
- `examples.js` - the runner (the `main` is at the bottom).
- `package.json` - the `examples` script.

## How to test
Run `npm run examples`. All lines in the summary should say "עבר" (passed). Examples 8 and 9 are expected to show an error status, and they still count as passed because the script handled the error.
