# Flow: MCP App UI

## What it does
When Claude calls one of the 5 tools, it shows a small web page (the "View") in the chat.
The page shows the result as cards and tables. It also has a city box and tabs
(overview, today, weekly, clothing, zmanim). The city box starts with Jerusalem so you can look up more without asking Claude again.

## Charts
Charts are drawn by hand as inline SVG (no chart library). They are in `src/view.js`.
- Today: temperature curve for the next 24 hours, and rain chance per hour.
- Weekly: max and min temperature lines for 7 days, and rain chance bars.
- Zmanim: a day timeline with a dot for each main time (dawn, sunrise, midday, sunset, nightfall). The full list is in a table below it.
- Overview: 3 day cards (icon, min-max, rain, wind), then the zmanim block.
- Hover on a point or bar to see the exact value.
- Rain has its own chart, so there is no double-axis chart.
- Colors: warm orange for hot/max, blue for cold/min and rain. They change in dark mode.
- Data for the charts: `hourly` (today tool) and numeric `max`, `min`, `rain` (weekly tool).

## Steps
1. Claude calls a tool (for example `get_today_weather`).
2. The tool is linked to the UI through `_meta.ui.resourceUri` = `ui://weather-zmanim/view.html`.
3. Claude fetches that resource. The server returns `dist/view.html`.
4. Claude shows it in a sandboxed frame and sends it the tool result.
5. When you click a tab, the page calls the tool again with `app.callServerTool`.

## Rules
- Every tool result is JSON with a `kind` field: `overview`, `today`, `weekly`, `clothing` or `zmanim`. The UI uses `kind` to pick the layout.
- The result is sent as readable Hebrew text (for the model) and as `structuredContent` (for the UI).
- Set `app.ontoolresult` before `app.connect()`, or the first result is lost.
- All text in the UI is escaped before it is put in the page.

## Files
- `index.js` - server. Uses `McpServer` and `registerAppTool` / `registerAppResource`.
- `src/view.html`, `src/view.js` - the UI source.
- `build.mjs` - bundles the UI into one file, `dist/view.html`.

## Build and test
- `npm run build` then restart Claude (or the MCP server).
- Ask Claude: "What is the weather in Jerusalem?". The UI should appear.
- Quick server check: send `resources/read` for `ui://weather-zmanim/view.html` over stdio.

## Notes
- The server moved from SDK v1 (`Server`) to SDK v2 (`McpServer`). MCP Apps needs v2.
- The UI needs a host that supports MCP Apps. Others only show the text.
- Source: https://apps.extensions.modelcontextprotocol.io/api/
