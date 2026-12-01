// AI client: Gemini + your weather-zmanim MCP server.
// Ask in free Hebrew; Gemini decides which tools to call, the MCP client
// calls them on your server, and Gemini writes the answer.
//
// Usage:
//   node ai-client.js                                  # chat (remote server via ngrok)
//   node ai-client.js "מתי השקיעה בשעלבים מחר?"         # one question
//   node ai-client.js --local                          # run server.js locally over stdio (no ngrok)
//
// Setup:
//   npm install @google/genai @modelcontextprotocol/client
//   set GEMINI_API_KEY=...    (PowerShell: $env:GEMINI_API_KEY="...")
//   Get a key at https://aistudio.google.com/apikey

import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, mcpToTool } from "@google/genai";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

// ---- Settings ---------------------------------------------------------------
const SERVER_URL =
  process.env.MCP_SERVER_URL || "http://localhost:3000/mcp"; // set MCP_SERVER_URL in .env for ngrok
const SERVER_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "server.js");
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
// -----------------------------------------------------------------------------

const args = process.argv.slice(2);
const useLocal = args.includes("--local");
const question = args.filter((a) => a !== "--local").join(" ").trim();

// 1. Connect the MCP client to the server
async function connectMcp() {
  const client = new Client({ name: "gemini-weather-zmanim-client", version: "1.0.0" });
  const transport = useLocal
    ? new StdioClientTransport({ command: "node", args: [SERVER_FILE] }) // launches the server
    : new StreamableHTTPClientTransport(new URL(SERVER_URL));            // remote, via ngrok
  await client.connect(transport);
  return client;
}

// Instructions for the model. Includes today's date so "מחר" / "ביום שישי" work.
function systemInstruction() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  const weekday = new Date().toLocaleDateString("he-IL", { weekday: "long", timeZone: "Asia/Jerusalem" });
  return [
    "אתה עוזר שעונה בעברית על שאלות מזג אוויר, המלצות לבוש וזמני היום ההלכתיים.",
    `התאריך היום: ${today} (${weekday}), אזור זמן ישראל.`,
    "כשהשאלה נוגעת לנושאים האלה, השתמש בכלים כדי לקבל נתונים אמיתיים ואל תמציא שעות או טמפרטורות.",
    "בזמני היום העבר תמיד תאריך בפורמט YYYY-MM-DD, וחשב אותו לפי התאריך של היום.",
    "הצג שעות בפורמט HH:MM בלבד. ענה בקצרה ובבהירות.",
    "אם השאלה לא קשורה לכלים, ענה כרגיל.",
  ].join("\n");
}

// Print which tools Gemini called in this turn. The automatic function calling
// history also holds earlier turns, so start after the user's latest message.
function printToolCalls(response) {
  const history = response.automaticFunctionCallingHistory ?? [];
  const lastUserMsg = history.findLastIndex(
    (c) => c.role === "user" && c.parts?.some((p) => p.text)
  );
  for (const content of history.slice(lastUserMsg + 1)) {
    for (const part of content.parts ?? []) {
      if (part.functionCall) {
        console.log(`  [כלי] ${part.functionCall.name}(${JSON.stringify(part.functionCall.args)})`);
      }
    }
  }
}

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error("חסר מפתח: הגדר את משתנה הסביבה GEMINI_API_KEY");
    process.exit(1);
  }

  console.log(useLocal ? `מפעיל את השרת המקומי: ${SERVER_FILE}` : `מתחבר אל ${SERVER_URL}`);
  const mcpClient = await connectMcp();

  // 2. Hand the MCP client to Gemini. mcpToTool turns the server's tools into
  //    Gemini function declarations, and the SDK runs the call loop for us.
  const ai = new GoogleGenAI({}); // reads GEMINI_API_KEY
  const chat = ai.chats.create({
    model: MODEL,
    config: {
      systemInstruction: systemInstruction(),
      tools: [mcpToTool(mcpClient)],
      automaticFunctionCalling: { maximumRemoteCalls: 10 },
    },
  });

  const ask = async (text) => {
    const response = await chat.sendMessage({ message: text });
    printToolCalls(response);
    console.log(`\n${response.text}\n`);
  };

  try {
    if (question) {
      await ask(question); // one question and exit
      return;
    }

    // Chat: the conversation is remembered, so follow-ups like "ומחר?" work
    console.log(`מודל: ${MODEL}. כתוב שאלה (Enter ריק ליציאה).\n`);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      while (true) {
        const text = (await rl.question("אתה: ")).trim();
        if (!text) break;
        try {
          await ask(text);
        } catch (e) {
          console.log(`שגיאה: ${e.message}\n`);
        }
      }
    } finally {
      rl.close();
    }
  } finally {
    await mcpClient.close();
  }
}

main().catch((e) => {
  console.error(`שגיאה: ${e.message}`);
  process.exit(1);
});