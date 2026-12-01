# mcp-weather-zmanim

An MCP server with weather, clothing advice and Jewish halachic times (zmanim) for a city.
With no city, it uses Jerusalem. The main tool, `get_daily_overview`, shows today's zmanim
and the weather for the next 3 days.

## Tools
- `get_daily_overview` - today's zmanim + 3-day forecast.
- `get_today_weather` - weather now and for the next 24 hours.
- `get_weekly_forecast` - 7-day forecast.
- `get_clothing_recommendation` - what to wear today.
- `get_zmanim_by_city` - zmanim for a city and date (`YYYY-MM-DD`).

Data: [Open-Meteo](https://open-meteo.com) (weather) and [Hebcal](https://www.hebcal.com) (zmanim, Hebrew date). No API keys needed.
It has a small UI (an MCP App) that shows inside Claude.

## Setup
1. Get the code: `git clone https://github.com/simchaRon/mcp-weather-zmanim.git`, then `cd mcp-weather-zmanim`.
2. Install Node.js 20 or newer.
3. Run `npm install`.
4. Run `npm run build`. This creates `dist/view.html` (the UI). Do this again after any change in `src/`.

## Run
`npm start` (talks over stdio). Add it to Claude as a local MCP server:
`node C:\path\to\mcp-weather-zmanim\index.js`

## Optional: ngrok
ngrok gives a public URL to a local server. Install on Windows: `winget install --id Ngrok.Ngrok -e`.
Then add your token once: `ngrok config add-authtoken <your-token>` (get it from the ngrok dashboard).
Open a new terminal, then run `ngrok http <port>`.
To run this server as a remote MCP server, see [docs/flow-remote-mcp.md](docs/flow-remote-mcp.md).

## Optional: Gemini AI client
`ai_client.js` lets you ask questions in free text. Gemini calls the MCP tools for you.
1. Get a key at https://aistudio.google.com/apikey.
2. Open the file `.env` and put the key after `GEMINI_API_KEY=`.
3. Run `npm run ai`.
To use the clients with ngrok, set `MCP_SERVER_URL` in `.env` (default: `http://localhost:3000/mcp`).
Never share `.env` or commit it. `.env.example` shows the format. See [docs/flow-ai-client.md](docs/flow-ai-client.md).

## Optional: examples runner
`npm run examples` runs example calls against the server and prints what happened in each one.
See [docs/flow-examples.md](docs/flow-examples.md).

More docs: see [docs/DOCS.md](docs/DOCS.md).
