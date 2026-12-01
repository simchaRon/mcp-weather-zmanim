// Client for the weather-zmanim MCP server (remote, over ngrok).
//
// Usage:
//   node client.js                              # interactive menu
//   node client.js weather  "מודיעין"
//   node client.js forecast "תל אביב"
//   node client.js zmanim   "שעלבים" 2026-11-12
//   node client.js clothing "ירושלים"
//   node client.js tools                        # list the server's tools
//
// Server URL: set SERVER_URL below, or the MCP_SERVER_URL environment variable.
// Requires: npm install @modelcontextprotocol/client

import readline from "node:readline/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const SERVER_URL =
  process.env.MCP_SERVER_URL || "http://localhost:3000/mcp"; // set MCP_SERVER_URL in .env for ngrok

// Short command -> [tool name on the server, takes a date?]
const COMMANDS = {
  weather: ["get_today_weather", false],
  forecast: ["get_weekly_forecast", false],
  zmanim: ["get_zmanim_by_city", true],
  clothing: ["get_clothing_recommendation", false],
};

// Today's date in Israel (not UTC), as YYYY-MM-DD
const todayIL = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

async function connect() {
  const client = new Client({ name: "weather-zmanim-client", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(SERVER_URL));
  await client.connect(transport);
  return client;
}

function printResult(result) {
  if (result.isError) console.log("שגיאה מהשרת:");
  // Prefer structuredContent (the server sends it), fall back to text blocks
  if (result.structuredContent && !result.isError) {
    console.log(JSON.stringify(result.structuredContent, null, 2));
    return;
  }
  for (const block of result.content ?? []) {
    console.log(block.type === "text" ? block.text : block);
  }
}

async function call(client, command, city, date) {
  const [tool, takesDate] = COMMANDS[command];
  const args = { city };
  if (takesDate) args.date = date || todayIL();
  console.log(`\n>> ${tool}(${JSON.stringify(args)})`);
  printResult(await client.callTool({ name: tool, arguments: args }));
}

async function listTools(client) {
  const { tools } = await client.listTools();
  console.log("כלים זמינים בשרת:");
  for (const t of tools) console.log(`  - ${t.name}: ${t.title ?? t.description ?? ""}`);
}

async function interactive(client) {
  await listTools(client);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const menu = Object.keys(COMMANDS);
  try {
    while (true) {
      console.log("\nבחר פעולה:");
      menu.forEach((name, i) => console.log(`  ${i + 1}. ${name}`));
      console.log("  0. יציאה");
      const choice = (await rl.question("> ")).trim();
      if (choice === "0" || choice === "") break;
      const command = menu[Number(choice) - 1];
      if (!command) { console.log("בחירה לא תקינה"); continue; }
      const city = (await rl.question("עיר: ")).trim();
      let date;
      if (COMMANDS[command][1]) {
        date = (await rl.question("תאריך YYYY-MM-DD (Enter = היום): ")).trim() || undefined;
      }
      try {
        await call(client, command, city, date);
      } catch (e) {
        console.log(`הקריאה נכשלה: ${e.message}`);
      }
    }
  } finally {
    rl.close();
  }
}

async function main() {
  console.log(`מתחבר אל ${SERVER_URL} ...`);
  const client = await connect();
  try {
    const [command, city, date] = process.argv.slice(2);
    if (command === "tools") {
      await listTools(client);
    } else if (command) {
      if (!COMMANDS[command] || !city) {
        console.log(`שימוש: node client.js <${Object.keys(COMMANDS).join("|")}> <עיר> [תאריך]`);
        process.exitCode = 1;
        return;
      }
      await call(client, command, city, date);
    } else {
      await interactive(client);
    }
  } finally {
    await client.close();
  }
}

main().catch((e) => {
  console.error(`החיבור נכשל: ${e.message}`);
  process.exit(1);
});