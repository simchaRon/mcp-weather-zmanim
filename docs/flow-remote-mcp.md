# Flow: remote MCP server (HTTP)

## What it does
The same server can run in two modes:
- **stdio** (default): Claude Desktop or Claude Code starts it on your computer.
- **HTTP** (remote): it listens on a web port. With ngrok, other clients (for example claude.ai custom connectors) can reach it over the internet.

## Steps
1. Build once: `npm run build`.
2. Start in HTTP mode: `npm run start:http` (port 3000), or set `MCP_HTTP_PORT=8080` first for another port.
3. In a second terminal, run `ngrok http 3000`.
4. Copy the `https://....ngrok-free.app` URL from ngrok and add `/mcp` at the end.
5. Add that URL as a remote MCP server / custom connector in your client.

## Rules
- The only endpoint is `/mcp`. Other paths return 404.
- It is stateless: a new server object is made for each request.
- There is no login. Anyone with the ngrok URL can call the tools. Stop ngrok when you are done.

## Files
- `index.js`: `createServer()` builds the tools. The bottom of the file picks stdio or HTTP.
- `package.json`: the `start:http` script.

## How to test
Start HTTP mode, then run:
`curl -X POST localhost:3000/mcp -H "content-type: application/json" -H "accept: application/json, text/event-stream" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`
You should see the list of tools.
