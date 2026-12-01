# Roadmap

## Done
- Remote MCP mode over HTTP (`npm run start:http`), works with ngrok.
- 4 tools: today weather, weekly forecast, clothing advice, zmanim.
- Fix: `get_zmanim_by_city` now ignores a bad `date` (like "היום") and uses today. Only `YYYY-MM-DD` is accepted. Before, a bad date gave a 400 error.
- MCP App UI inside Claude (cards, table, tabs, city box).

- Charts in the UI: hourly temperature, weekly temperature, rain bars, zmanim timeline.
- New tool `get_daily_overview`: today's zmanim + 3-day forecast. See [flow-daily-overview.md](flow-daily-overview.md).
- `city` is optional in all tools. The default is Jerusalem.
- Clearer output: readable Hebrew text, Hebrew date, 13 zmanim (מג״א and גר״א), weather description and icons.
- The ngrok URL is no longer in the code. Set `MCP_SERVER_URL` in `.env`.
- The code is on GitHub as a public repo: https://github.com/simchaRon/mcp-weather-zmanim

## Next
- Test the UI inside Claude and fix layout issues.
- Remove the unused `@modelcontextprotocol/sdk` dependency.
