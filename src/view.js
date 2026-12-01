import { App } from "@modelcontextprotocol/ext-apps";

const TOOLS = {
  overview: ["get_daily_overview", "סקירה"],
  today: ["get_today_weather", "היום"],
  weekly: ["get_weekly_forecast", "שבועי"],
  clothing: ["get_clothing_recommendation", "לבוש"],
  zmanim: ["get_zmanim_by_city", "זמנים"],
};

const out = document.getElementById("out");
const cityEl = document.getElementById("city");
const tabs = document.getElementById("tabs");
const tip = document.getElementById("tip");
let city = "ירושלים"; // default city
let kind = "overview";

const app = new App({ name: "Weather & Zmanim", version: "1.0.0" });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const card = (label, value) => `<div class="card"><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
const dayName = (d) => new Date(d).toLocaleDateString("he-IL", { weekday: "short" });

// ---------- Charts (inline SVG, no library) ----------
const W = 340, PAD = { l: 30, r: 12, t: 14, b: 22 };

function scale(min, max, a, b) {
  const span = max - min || 1;
  return (v) => a + ((v - min) / span) * (b - a);
}

// Line chart. series: [{cls, label, values}], xLabels: [string], height
function lineChart(series, xLabels, { height = 150, unit = "°", area = false } = {}) {
  const all = series.flatMap((s) => s.values);
  const lo = Math.floor(Math.min(...all) - 1), hi = Math.ceil(Math.max(...all) + 1);
  const x = scale(0, xLabels.length - 1, PAD.l, W - PAD.r);
  const y = scale(lo, hi, height - PAD.b, PAD.t);
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  let g = ticks.map((t) => `<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${PAD.l - 4}" y="${y(t) + 3}" text-anchor="end">${t}${unit}</text>`).join("");
  const step = Math.ceil(xLabels.length / 7);
  g += xLabels.map((l, i) => (i % step === 0 ? `<text class="ax" x="${x(i)}" y="${height - 6}" text-anchor="middle">${esc(l)}</text>` : "")).join("");
  series.forEach((s) => {
    const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    if (area) g += `<polygon class="${s.cls}-fill" points="${PAD.l},${height - PAD.b} ${pts} ${W - PAD.r},${height - PAD.b}"/>`;
    g += `<polyline class="line ${s.cls}" points="${pts}"/>`;
    // direct label on last point
    const last = s.values.length - 1;
    if (series.length > 1) g += `<text class="lbl ${s.cls}-t" x="${x(last)}" y="${y(s.values[last]) - 7}" text-anchor="end">${esc(s.label)}</text>`;
  });
  // hover targets: one wide column per x position
  const colW = (W - PAD.l - PAD.r) / Math.max(1, xLabels.length - 1);
  xLabels.forEach((l, i) => {
    const text = `${l}: ` + series.map((s) => `${s.label} ${s.values[i]}${unit}`).join(" · ");
    g += `<rect class="hit" data-tip="${esc(text)}" x="${x(i) - colW / 2}" y="0" width="${colW}" height="${height - PAD.b}"/>`;
    series.forEach((s) => (g += `<circle class="dot ${s.cls}" cx="${x(i)}" cy="${y(s.values[i])}" r="3"/>`));
  });
  return `<svg viewBox="0 0 ${W} ${height}" role="img">${g}</svg>`;
}

// Bar chart for rain probability (0-100), its own axis (no dual axis).
function barChart(values, xLabels, height = 90) {
  const n = values.length, bw = (W - PAD.l - PAD.r) / n;
  const y = scale(0, 100, height - PAD.b, PAD.t);
  let g = [0, 50, 100].map((t) => `<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${PAD.l - 4}" y="${y(t) + 3}" text-anchor="end">${t}%</text>`).join("");
  const step = Math.ceil(n / 7);
  values.forEach((v, i) => {
    const bx = PAD.l + i * bw + bw * 0.2, w = bw * 0.6, top = y(v), base = y(0);
    g += `<rect class="bar" x="${bx}" y="${Math.min(top, base - 1)}" width="${w}" height="${Math.max(1, base - top)}" rx="3" data-tip="${esc(xLabels[i])}: גשם ${v}%"/>`;
    if (i % step === 0) g += `<text class="ax" x="${bx + w / 2}" y="${height - 6}" text-anchor="middle">${esc(xLabels[i])}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${height}" role="img">${g}</svg>`;
}

// Day timeline for zmanim: a bar from first to last time with a marker per zman.
// z.times: [{key, label, time "HH:MM", main}]
function timeline(z) {
  const mins = (hm) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  const items = z.times.filter((t) => t.main);
  const keys = items.map((t) => t.key);
  const vals = items.map((t) => mins(t.time));
  const lo = Math.min(...vals) - 20, hi = Math.max(...vals) + 20;
  const x = scale(lo, hi, 12, W - 12);
  const sr = keys.indexOf("sunrise"), ss = keys.indexOf("sunset");
  let g = `<rect class="tl-bg" x="12" y="40" width="${W - 24}" height="16" rx="8"/>`;
  if (sr >= 0 && ss >= 0) g += `<rect class="tl-day" x="${x(vals[sr])}" y="40" width="${x(vals[ss]) - x(vals[sr])}" height="16" rx="8"/>`;
  items.forEach((_, i) => {
    const up = i % 2 === 0;
    g += `<line class="grid" x1="${x(vals[i])}" x2="${x(vals[i])}" y1="${up ? 28 : 56}" y2="48"/>`;
    g += `<circle class="tl-dot" cx="${x(vals[i])}" cy="48" r="5" data-tip="${esc(items[i].label)}: ${esc(items[i].time)}"/>`;
    g += `<text class="ax" x="${x(vals[i])}" y="${up ? 22 : 72}" text-anchor="middle">${esc(items[i].time)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} 84" role="img">${g}</svg>`;
}

const legend = (items) => `<div class="legend">${items.map(([c, l]) => `<span><i class="sw ${c}"></i>${esc(l)}</span>`).join("")}</div>`;
const panel = (title, body) => `<div class="card panel"><small>${esc(title)}</small>${body}</div>`;

// Zmanim block: date line, timeline of main times, full table.
function zmanimBlock(z) {
  const rows = z.times.map((t) => `<tr class="${t.main ? "main" : ""}"><td>${esc(t.label)}</td><td class="time">${esc(t.time)}</td></tr>`).join("");
  return `<div class="date">${esc(z.date_label)}${z.hebrew_date ? ` · <b>${esc(z.hebrew_date)}</b>` : ""}</div>
    ${panel("ציר היום", timeline(z))}<table>${rows}</table>`;
}
// One day of forecast as a card.
const dayCard = (f) => `<div class="card day"><small>${esc(f.day)}</small><div class="icon">${esc(f.icon)}</div>
  <b>${esc(f.min)}°–${esc(f.max)}°</b><div>${esc(f.description)}</div>
  <div class="muted">☔ ${esc(f.rain)}% · 💨 ${esc(f.wind_max)} קמ״ש</div></div>`;

// ---------- Rendering ----------
function renderTabs() {
  tabs.innerHTML = Object.entries(TOOLS)
    .map(([k, [, label]]) => `<button class="${k === kind ? "" : "alt"}" data-k="${k}">${label}</button>`)
    .join("");
}

function render(d) {
  kind = d.kind;
  renderTabs();
  if (d.kind === "overview") {
    out.innerHTML = `<h2>📍 ${esc(d.location)}</h2>
      <h3>🌦️ תחזית ל-3 ימים</h3><div class="grid days">${d.forecast_3_days.map(dayCard).join("")}</div>
      <h3>🕍 זמני היום</h3>${zmanimBlock(d.zmanim)}`;
  } else if (d.kind === "today") {
    const hrs = d.hourly || [];
    const labels = hrs.map((h) => h.time.slice(11, 13));
    out.innerHTML = `<h2>${esc(d.location)}</h2><div class="big">${esc(d.icon ?? "")} ${esc(d.current_temp)}</div>${d.description ? `<div class="muted">${esc(d.description)}</div>` : ""}
      <div class="grid">${card("מרגיש כמו", d.feels_like)}${card("מקס׳", d.today_max)}${card("מין׳", d.today_min)}
      ${card("לחות", d.humidity)}${card("רוח", d.wind_speed)}${card("סיכוי לגשם", d.rain_probability)}</div>
      ${hrs.length ? panel("טמפרטורה ב-24 השעות הקרובות", lineChart([{ cls: "s-warm", label: "טמפ׳", values: hrs.map((h) => h.temp) }], labels, { area: true })) +
        panel("סיכוי לגשם לפי שעה", barChart(hrs.map((h) => h.rain ?? 0), labels)) : ""}`;
  } else if (d.kind === "weekly") {
    const days = d.forecast_7_days;
    const labels = days.map((r) => dayName(r.date));
    out.innerHTML = `<h2>${esc(d.location)}</h2>
      ${panel("טמפרטורות ל-7 ימים", legend([["s-warm", "מקסימום"], ["s-cool", "מינימום"]]) + lineChart([
        { cls: "s-warm", label: "מקס׳", values: days.map((r) => r.max) },
        { cls: "s-cool", label: "מין׳", values: days.map((r) => r.min) },
      ], labels))}
      ${panel("סיכוי לגשם", barChart(days.map((r) => r.rain ?? 0), labels))}
      ${days[0]?.icon ? `<div class="grid days">${days.map(dayCard).join("")}</div>` : ""}`;
  } else if (d.kind === "clothing") {
    out.innerHTML = `<h2>${esc(d.location)}</h2><div class="grid">${card("טמפרטורה", d.current_temp)}${card("מרגיש כמו", d.feels_like)}${card("סיכוי לגשם", d.rain_chance_today)}</div>
      <div class="card" style="margin-top:8px">${esc(d.recommendation)}</div>`;
  } else if (d.kind === "zmanim") {
    out.innerHTML = `<h2>📍 ${esc(d.resolved_location)}</h2>${zmanimBlock(d)}`;
  }
}

function handle(result) {
  if (result.isError) {
    out.innerHTML = `<span class="err">${esc(result.content?.find((c) => c.type === "text")?.text ?? "שגיאה")}</span>`;
    return;
  }
  let d = result.structuredContent;
  if (!d) {
    try { d = JSON.parse(result.content.find((c) => c.type === "text").text); } catch { return; }
  }
  render(d);
}

async function load(k) {
  if (!city) city = cityEl.value = "ירושלים";
  out.textContent = "טוען...";
  try {
    handle(await app.callServerTool({ name: TOOLS[k][0], arguments: { city } }));
  } catch (e) {
    out.innerHTML = `<span class="err">${esc(e.message)}</span>`;
  }
}

document.getElementById("f").addEventListener("submit", (e) => {
  e.preventDefault();
  city = cityEl.value.trim();
  load(kind);
});
tabs.addEventListener("click", (e) => {
  const k = e.target.dataset?.k;
  if (k) { kind = k; renderTabs(); load(k); }
});

// Tooltip (event delegation on [data-tip])
out.addEventListener("pointermove", (e) => {
  const t = e.target.closest?.("[data-tip]");
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip;
  tip.hidden = false;
  const r = out.getBoundingClientRect();
  tip.style.left = Math.min(Math.max(8, e.clientX - r.left - tip.offsetWidth / 2), r.width - tip.offsetWidth - 8) + "px";
  tip.style.top = e.clientY - r.top - 36 + "px";
});
out.addEventListener("pointerleave", () => (tip.hidden = true));

// Set handlers before connect() so the first result is not missed.
app.ontoolinput = (p) => { if (p.arguments?.city) { city = p.arguments.city; cityEl.value = city; } };
app.ontoolresult = handle;
cityEl.value = city;
renderTabs();
app.connect();
