import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import axios from "axios";

const DIST_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist");
const UI_URI = "ui://weather-zmanim/view.html";


// Helper: city name -> coordinates
async function getCoordinates(cityName) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=he`;
  const response = await axios.get(geoUrl);

  if (!response.data.results || response.data.results.length === 0) {
    throw new Error(`העיר "${cityName}" לא נמצאה במאגר הנתונים.`);
  }

  const location = response.data.results[0];
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    name: location.name,
    country: location.country,
  };
}


const DEFAULT_CITY = "ירושלים";

// Weather code (WMO) -> Hebrew text + icon
const WEATHER_CODES = {
  0: ["בהיר", "☀️"], 1: ["בהיר ברובו", "🌤️"], 2: ["מעונן חלקית", "⛅"], 3: ["מעונן", "☁️"],
  45: ["ערפל", "🌫️"], 48: ["ערפל", "🌫️"],
  51: ["טפטוף קל", "🌦️"], 53: ["טפטוף", "🌦️"], 55: ["טפטוף חזק", "🌦️"],
  56: ["טפטוף קופא", "🌧️"], 57: ["טפטוף קופא", "🌧️"],
  61: ["גשם קל", "🌧️"], 63: ["גשם", "🌧️"], 65: ["גשם חזק", "🌧️"],
  66: ["גשם קופא", "🌧️"], 67: ["גשם קופא", "🌧️"],
  71: ["שלג קל", "🌨️"], 73: ["שלג", "🌨️"], 75: ["שלג כבד", "❄️"], 77: ["גרגרי שלג", "🌨️"],
  80: ["ממטרים קלים", "🌦️"], 81: ["ממטרים", "🌦️"], 82: ["ממטרים עזים", "⛈️"],
  85: ["ממטרי שלג", "🌨️"], 86: ["ממטרי שלג", "🌨️"],
  95: ["סופת רעמים", "⛈️"], 96: ["סופת רעמים וברד", "⛈️"], 99: ["סופת רעמים וברד", "⛈️"],
};
function describeWeather(code) {
  const [text, icon] = WEATHER_CODES[code] ?? ["לא ידוע", "🌡️"];
  return { text, icon };
}

// Halachic times, in the order of the day. "main" ones go on the UI timeline.
const ZMANIM = [
  ["alotHaShachar", "עלות השחר", true],
  ["misheyakir", "משיכיר (טלית ותפילין)"],
  ["sunrise", "הנץ החמה", true],
  ["sofZmanShmaMGA", "סוף זמן ק״ש (מג״א)"],
  ["sofZmanShma", "סוף זמן ק״ש (גר״א)"],
  ["sofZmanTfillaMGA", "סוף זמן תפילה (מג״א)"],
  ["sofZmanTfilla", "סוף זמן תפילה (גר״א)"],
  ["chatzot", "חצות היום", true],
  ["minchaGedola", "מנחה גדולה"],
  ["minchaKetana", "מנחה קטנה"],
  ["plagHaMincha", "פלג המנחה"],
  ["sunset", "שקיעה", true],
  ["tzeit7083deg", "צאת הכוכבים", true],
];

const todayIL = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
const weekday = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("he-IL", { weekday: "long", timeZone: "UTC" });
// "2026-12-01" -> "יום שלישי, 1.12.2026"
function gregorianLabel(date) {
  const [y, m, day] = date.split("-").map(Number);
  return `${weekday(date)}, ${day}.${m}.${y}`;
}
// Hebrew date from Hebcal. Returns "" if the call fails (it is only extra info).
async function hebrewDate(date) {
  try {
    const { data } = await axios.get(`https://www.hebcal.com/converter?cfg=json&date=${date}&g2h=1&strict=1`);
    return data.hebrew ?? "";
  } catch {
    return "";
  }
}

// Zmanim for a place and date. Times are "HH:MM" in the place's local time.
async function fetchZmanim(coords, date) {
  const url = `https://www.hebcal.com/zmanim?cfg=json&latitude=${coords.latitude}&longitude=${coords.longitude}&date=${date}`;
  const [{ data }, hebrew] = await Promise.all([axios.get(url), hebrewDate(date)]);
  const times = ZMANIM.filter(([key]) => data.times[key]).map(([key, label, main]) => ({
    key,
    label,
    time: data.times[key].slice(11, 16),
    iso: data.times[key],
    main: Boolean(main),
  }));
  return { date, date_label: gregorianLabel(date), hebrew_date: hebrew, times };
}

// Daily forecast for N days, with a Hebrew description per day.
async function fetchDailyForecast(coords, days) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&forecast_days=${days}&timezone=auto`;
  const { data } = await axios.get(url);
  const d = data.daily;
  const names = ["היום", "מחר", "מחרתיים"];
  return d.time.map((date, i) => {
    const w = describeWeather(d.weather_code[i]);
    return {
      date,
      day: names[i] ?? weekday(date),
      date_label: gregorianLabel(date),
      icon: w.icon,
      description: w.text,
      max: Math.round(d.temperature_2m_max[i]),
      min: Math.round(d.temperature_2m_min[i]),
      rain: d.precipitation_probability_max[i] ?? 0,
      rain_mm: d.precipitation_sum[i] ?? 0,
      wind_max: Math.round(d.wind_speed_10m_max[i]),
    };
  });
}

// ---------- Readable text for the model and for hosts without UI ----------
const zmanimText = (z) =>
  [`📅 ${z.date_label}${z.hebrew_date ? ` | ${z.hebrew_date}` : ""}`, ...z.times.map((t) => `• ${t.label}: ${t.time}`)].join("\n");
const dayText = (f) =>
  `${f.icon} ${f.date_label.startsWith(f.day) ? f.date_label : `${f.day} (${f.date_label})`}:${f.description}, ${f.min}°–${f.max}°, סיכוי לגשם ${f.rain}%${f.rain_mm ? ` (${f.rain_mm} מ״מ)` : ""}, רוח עד ${f.wind_max} קמ״ש`;

// Helper: outfit advice from weather data
function getOutfitRecommendation(temp, apparentTemp, windSpeed, rainProb) {
  let recommendation = [];
  const effectiveTemp = apparentTemp !== undefined ? apparentTemp : temp;

  if (effectiveTemp < 10) {
    recommendation.push("מעיל חם, סוודר, מומלץ ללבוש שכבות וכובע/צעיף לפי הצורך");
  } else if (effectiveTemp >= 10 && effectiveTemp < 16) {
    recommendation.push("ג'קט חם או סווטשירט עבה, מכנסיים ארוכים");
  } else if (effectiveTemp >= 16 && effectiveTemp < 22) {
    recommendation.push("חולצה ארוכה קלה או חולצה קצרה עם עליונית/ג'קט קל לערב");
  } else if (effectiveTemp >= 22 && effectiveTemp < 28) {
    recommendation.push("לבוש קיצי/נוח, חולצה קצרה ומכנסיים קלים");
  } else {
    recommendation.push("לבוש קיצי וקל מאוד, ביגוד נושם, מומלץ לחבוש כובע ולהצטייד במים");
  }

  if (rainProb && rainProb > 30) {
    recommendation.push("סיכוי לגשם: מומלץ לקחת מטריה/מעיל נגד גשם ונעליים עמידות למים");
  }
  if (windSpeed && windSpeed > 25) {
    recommendation.push("רוח חזקה: מומלץ מעיל חוסם רוח (Windbreaker)");
  }

  return recommendation.join(". ");
}

// Wrap a handler: JSON result as text + structuredContent, errors as isError.
// "kind" tells the UI which card to draw.
// "format" turns the data into readable Hebrew text (what the model reads).
// No city -> DEFAULT_CITY (Jerusalem).
function tool(kind, build, format) {
  return async (args = {}) => {
    try {
      const data = { kind, ...(await build({ ...args, city: args.city?.trim() || DEFAULT_CITY })) };
      return {
        content: [{ type: "text", text: format ? format(data) : JSON.stringify(data, null, 2) }],
        structuredContent: data,
      };
    } catch (error) {
      return {
        isError: true,
        content: [{ type: "text", text: `שגיאה: ${error.message}` }],
      };
    }
  };
}

const cityInput = z.object({
  city: z.string().optional().describe("שם העיר (למשל: ירושלים, מודיעין, תל אביב). ברירת מחדל: ירושלים"),
});
const ui = { _meta: { ui: { resourceUri: UI_URI } } };

// Build a new server with all tools. HTTP mode needs one per request.
function createServer() {
  const server = new McpServer({
    name: "local-city-weather-zmanim-server",
    version: "1.4.0",
  });
  registerAppTool(
    server,
    "get_daily_overview",
    {
      title: "סקירה יומית: זמני היום ומזג אוויר",
      description: "סקירה יומית: זמני היום ההלכתיים להיום ותחזית מזג אוויר לשלושת הימים הקרובים. בלי עיר - ירושלים. זה הכלי הראשי לשאלה כללית על זמנים או מזג אוויר.",
      inputSchema: cityInput,
      ...ui,
    },
    tool("overview", async ({ city }) => {
      const coords = await getCoordinates(city);
      const [zmanim, forecast] = await Promise.all([fetchZmanim(coords, todayIL()), fetchDailyForecast(coords, 3)]);
      return { location: `${coords.name}, ${coords.country}`, zmanim, forecast_3_days: forecast };
    }, (d) => [
      `📍 ${d.location}`,
      "",
      "🕍 זמני היום",
      zmanimText(d.zmanim),
      "",
      "🌦️ תחזית ל-3 ימים",
      ...d.forecast_3_days.map(dayText),
    ].join("\n"))
  );

  registerAppTool(
    server,
    "get_today_weather",
    {
      title: "מזג אוויר להיום",
      description: "קבלת תחזית מזג אוויר יומית עדכנית (טמפרטורה נוכחית, תחושת חום/קור, מקסימום/מינימום להיום, לחות ורוח)",
      inputSchema: cityInput,
      ...ui,
    },
    tool("today", async ({ city }) => {
      const coords = await getCoordinates(city);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability&forecast_days=2&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`;
      const { data } = await axios.get(url);
      // Next 24 hours, starting from the current hour (for the chart)
      const start = Math.max(0, data.hourly.time.findIndex((t) => t >= data.current.time.slice(0, 13)));
      const hourly = data.hourly.time.slice(start, start + 24).map((time, i) => ({
        time,
        temp: data.hourly.temperature_2m[start + i],
        rain: data.hourly.precipitation_probability[start + i],
      }));
      const w = describeWeather(data.current.weather_code);
      return {
        hourly,
        location: `${coords.name}, ${coords.country}`,
        icon: w.icon,
        description: w.text,
        current_temp: `${data.current.temperature_2m} ${data.current_units.temperature_2m}`,
        feels_like: `${data.current.apparent_temperature} ${data.current_units.temperature_2m}`,
        humidity: `${data.current.relative_humidity_2m}%`,
        wind_speed: `${data.current.wind_speed_10m} ${data.current_units.wind_speed_10m}`,
        today_max: `${data.daily.temperature_2m_max[0]} ${data.daily_units.temperature_2m_max}`,
        today_min: `${data.daily.temperature_2m_min[0]} ${data.daily_units.temperature_2m_min}`,
        rain_probability: `${data.daily.precipitation_probability_max[0]}%`,
      };
    }, (d) => [
      `📍 ${d.location}`,
      `${d.icon} עכשיו: ${d.description}, ${d.current_temp} (מרגיש כמו ${d.feels_like})`,
      `🌡️ היום: ${d.today_min} עד ${d.today_max}`,
      `☔ סיכוי לגשם: ${d.rain_probability}`,
      `💧 לחות: ${d.humidity} | 💨 רוח: ${d.wind_speed}`,
    ].join("\n"))
  );

  registerAppTool(
    server,
    "get_weekly_forecast",
    {
      title: "תחזית שבועית",
      description: "קבלת תחזית מזג אוויר שבועית (7 ימים קדימה - טמפרטורות מקסימום/מינימום וסיכוי לגשם לכל יום)",
      inputSchema: cityInput,
      ...ui,
    },
    tool("weekly", async ({ city }) => {
      const coords = await getCoordinates(city);
      const days = await fetchDailyForecast(coords, 7);
      return {
        location: `${coords.name}, ${coords.country}`,
        forecast_7_days: days.map((f) => ({ ...f, max_temp: `${f.max} °C`, min_temp: `${f.min} °C`, rain_probability: `${f.rain}%` })),
      };
    }, (d) => [`📍 ${d.location}`, "", ...d.forecast_7_days.map(dayText)].join("\n"))
  );

  registerAppTool(
    server,
    "get_clothing_recommendation",
    {
      title: "המלצת לבוש",
      description: "קבלת המלצת לבוש מותאמת אישית לפי מזג האוויר הנוכחי והצפוי להיום בעיר מסוימת",
      inputSchema: cityInput,
      ...ui,
    },
    tool("clothing", async ({ city }) => {
      const coords = await getCoordinates(city);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}&current=temperature_2m,apparent_temperature,wind_speed_10m&daily=precipitation_probability_max,temperature_2m_max,temperature_2m_min&timezone=auto`;
      const { data } = await axios.get(url);
      const { current, daily } = data;
      return {
        location: coords.name,
        current_temp: `${current.temperature_2m} °C`,
        feels_like: `${current.apparent_temperature} °C`,
        rain_chance_today: `${daily.precipitation_probability_max[0]}%`,
        recommendation: getOutfitRecommendation(
          current.temperature_2m,
          current.apparent_temperature,
          current.wind_speed_10m,
          daily.precipitation_probability_max[0]
        ),
      };
    }, (d) => `📍 ${d.location}\n🌡️ ${d.current_temp} (מרגיש כמו ${d.feels_like}), סיכוי לגשם ${d.rain_chance_today}\n👕 ${d.recommendation}`)
  );

  registerAppTool(
    server,
    "get_zmanim_by_city",
    {
      title: "זמני היום",
      description: "זמני היום ההלכתיים (מעלות השחר עד צאת הכוכבים, כולל מג״א וגר״א) לפי עיר ותאריך. בלי עיר - ירושלים.",
      inputSchema: cityInput.extend({
        date: z.string().optional().describe("תאריך בפורמט YYYY-MM-DD (אופציונלי)"),
      }),
      ...ui,
    },
    tool("zmanim", async ({ city, date }) => {
      const coords = await getCoordinates(city);
      // Only accept YYYY-MM-DD. Anything else (like "היום") falls back to today.
      const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date : todayIL();
      return { resolved_location: coords.name, ...(await fetchZmanim(coords, targetDate)) };
    }, (d) => [`📍 ${d.resolved_location}`, zmanimText(d)].join("\n"))
  );

  // The UI page (built into dist/view.html by `npm run build`)
  registerAppResource(
    server,
    UI_URI,
    UI_URI,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => {
      const html = await fs.readFile(path.join(DIST_DIR, "view.html"), "utf-8");
      return { contents: [{ uri: UI_URI, mimeType: RESOURCE_MIME_TYPE, text: html }] };
    }
  );
  return server;
}

// HTTP mode (remote MCP): set MCP_HTTP_PORT or pass --http. Otherwise stdio.
const httpPort = process.env.MCP_HTTP_PORT || (process.argv.includes('--http') ? 3000 : null);

if (httpPort) {
  const http = await import('node:http');
  const { WebStandardStreamableHTTPServerTransport } = await import('@modelcontextprotocol/server');
  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname !== '/mcp') { res.writeHead(404).end('Not found'); return; }
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const hasBody = !['GET', 'HEAD'].includes(req.method);
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        body: hasBody ? Buffer.concat(chunks) : undefined,
      });
      const server = createServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      const response = await transport.handleRequest(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      res.on('close', () => { transport.close(); server.close(); });
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.writeHead(500);
      res.end('Server error');
    }
  });
  httpServer.listen(Number(httpPort), () =>
    console.error(`Remote MCP server on http://localhost:${httpPort}/mcp`));
} else {
  await createServer().connect(new StdioServerTransport());
  console.error("Local Weather & Zmanim MCP Server is running...");
}
