// Examples runner for the weather-zmanim MCP server.
// It runs several example calls, one after another, and prints to the
// console what each example does and what happened.
//
// Usage:
//   npm run examples            # run all examples
//   npm run examples -- 3       # run only example number 3
//   npm run examples -- 5 6 7   # run examples 5, 6 and 7
//
// Server URL: MCP_SERVER_URL environment variable, or the default below.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const SERVER_URL =
  process.env.MCP_SERVER_URL || "http://localhost:3000/mcp";

// Today's date in Israel (not UTC), as YYYY-MM-DD
const todayIL = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
const tomorrowIL = () =>
  new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Call a tool and print: the call, the time it took, and the result.
async function callTool(client, name, args) {
  console.log(`   קריאה: ${name}(${JSON.stringify(args)})`);
  const start = Date.now();
  const result = await client.callTool({ name, arguments: args });
  console.log(`   זמן תגובה: ${Date.now() - start}ms`);

  if (result.isError) {
    // The server answered, but the tool itself failed.
    console.log("   סטטוס: השרת החזיר שגיאה (isError = true)");
    for (const b of result.content ?? []) console.log(`   הודעה: ${b.type === "text" ? b.text : JSON.stringify(b)}`);
  } else {
    console.log("   סטטוס: הצלחה");
    // The server sends structuredContent (JSON). Print it with indentation.
    const data = result.structuredContent ?? result.content;
    console.log(indent(JSON.stringify(data, null, 2), "   | "));
  }
  return result;
}

const indent = (text, prefix) => text.split("\n").map((l) => prefix + l).join("\n");

// ---------------------------------------------------------------------------
// The examples. Each one has: a title, a short explanation, and a run() function.
// ---------------------------------------------------------------------------
const EXAMPLES = [
  {
    title: "רשימת הכלים בשרת",
    explain: "שואלים את השרת אילו כלים יש לו. זה מה ש-Claude או Gemini רואים לפני שהם בוחרים כלי.",
    async run(client) {
      const { tools } = await client.listTools();
      console.log(`   נמצאו ${tools.length} כלים:`);
      for (const t of tools) console.log(`   - ${t.name}: ${t.title ?? t.description ?? ""}`);
    },
  },
  {
    title: "מזג אוויר להיום",
    explain: "כלי get_today_weather עם עיר אחת. הכלי מוצא קואורדינטות לעיר ומחזיר את מזג האוויר.",
    run: (client) => callTool(client, "get_today_weather", { city: "מודיעין" }),
  },
  {
    title: "תחזית שבועית",
    explain: "כלי get_weekly_forecast. מחזיר תחזית לכמה ימים קדימה.",
    run: (client) => callTool(client, "get_weekly_forecast", { city: "תל אביב" }),
  },
  {
    title: "המלצת לבוש",
    explain: "כלי get_clothing_recommendation. מחשב המלצה לפי מזג האוויר בעיר.",
    run: (client) => callTool(client, "get_clothing_recommendation", { city: "ירושלים" }),
  },
  {
    title: "זמני היום להיום (בלי תאריך)",
    explain: "כלי get_zmanim_by_city בלי date. השרת בוחר את התאריך של היום בישראל.",
    run: (client) => callTool(client, "get_zmanim_by_city", { city: "שעלבים" }),
  },
  {
    title: "זמני היום לתאריך מסוים",
    explain: "אותו כלי עם date בפורמט YYYY-MM-DD. כאן: מחר.",
    run: (client) => callTool(client, "get_zmanim_by_city", { city: "שעלבים", date: tomorrowIL() }),
  },
  {
    title: "תאריך לא תקין (נופל להיום)",
    explain: 'שולחים date = "היום". זה לא YYYY-MM-DD, אז השרת מתעלם ממנו ומשתמש בתאריך של היום. בעבר זה נתן שגיאה 400.',
    async run(client) {
      const result = await callTool(client, "get_zmanim_by_city", { city: "מודיעין", date: "היום" });
      const used = result.structuredContent?.date;
      console.log(`   בדיקה: התאריך שהשרת השתמש בו הוא ${used}. היום הוא ${todayIL()}. ${used === todayIL() ? "תקין." : "לא תואם!"}`);
    },
  },
  {
    title: "עיר שלא קיימת",
    explain: "שולחים שם עיר לא קיים כדי לראות איך השרת מטפל בשגיאה. הדוגמה לא קורסת, היא רק מדפיסה מה קרה.",
    run: (client) => callTool(client, "get_today_weather", { city: "עיר-שלא-קיימת-xyz" }),
  },
  {
    title: "כלי שלא קיים",
    explain: "קוראים לכלי עם שם לא נכון. השרת צריך לדחות את הקריאה, ולכן שגיאה כאן היא התוצאה הצפויה.",
    async run(client) {
      try {
        await callTool(client, "get_nothing", { city: "מודיעין" });
        throw new Error("ציפינו לשגיאה, אבל הקריאה הצליחה");
      } catch (e) {
        if (e.message.startsWith("ציפינו")) throw e;
        console.log(`   סטטוס: נדחתה, כמו שציפינו: ${String(e.message).slice(0, 200)}`);
      }
    },
  },
];

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function main() {
  // Optional: pick examples by number from the command line.
  const picked = process.argv.slice(2).map(Number).filter((n) => n >= 1 && n <= EXAMPLES.length);
  const toRun = picked.length ? picked : EXAMPLES.map((_, i) => i + 1);

  console.log("=".repeat(60));
  console.log(`שלב 1: מתחבר אל השרת\n   ${SERVER_URL}`);
  const client = new Client({ name: "weather-zmanim-examples", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(SERVER_URL)));
  console.log("   החיבור הצליח.");

  const summary = [];
  try {
    for (const n of toRun) {
      const ex = EXAMPLES[n - 1];
      console.log("\n" + "=".repeat(60));
      console.log(`דוגמה ${n} מתוך ${EXAMPLES.length}: ${ex.title}`);
      console.log(`מה זה עושה: ${ex.explain}`);
      try {
        await ex.run(client);
        summary.push([n, ex.title, "עבר"]);
      } catch (e) {
        // A thrown error means the call itself failed (network, protocol, unknown tool).
        console.log(`   סטטוס: הקריאה נכשלה (exception): ${String(e.message).slice(0, 200)}`);
        summary.push([n, ex.title, "נכשל"]);
      }
    }
  } finally {
    await client.close();
    console.log("\n" + "=".repeat(60));
    console.log("החיבור נסגר.");
  }

  console.log("\nסיכום:");
  for (const [n, title, status] of summary) console.log(`  ${n}. ${title} - ${status}`);
}

main().catch((e) => {
  console.error(`החיבור נכשל: ${e.message}`);
  process.exit(1);
});
