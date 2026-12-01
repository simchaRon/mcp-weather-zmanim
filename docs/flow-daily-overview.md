# Flow: daily overview (zmanim + 3-day weather)

## What it does
The tool `get_daily_overview` gives one clear answer with:
- Today's halachic times (zmanim), with the Gregorian and the Hebrew date.
- A weather forecast for the next 3 days (today, tomorrow, the day after).

If no city is given, it uses **Jerusalem**. This is the main tool for a general
question like "what are the times today?" or "what is the weather?".

## Default city
All 5 tools have an optional `city`. Empty or missing city = `ירושלים` (Jerusalem).
This is set in one place: `DEFAULT_CITY` in `index.js`.

## Steps
1. Find the city's coordinates (Open-Meteo geocoding).
2. At the same time:
   - Get zmanim from Hebcal (`/zmanim`) and the Hebrew date from Hebcal (`/converter`).
   - Get a 3-day daily forecast from Open-Meteo.
3. Build the result. Return it as readable Hebrew text (for the model) and as
   `structuredContent` with `kind: "overview"` (for the UI).

## Which zmanim are shown
In the order of the day: עלות השחר, משיכיר, הנץ החמה, סוף זמן ק״ש (מג״א and גר״א),
סוף זמן תפילה (מג״א and גר״א), חצות היום, מנחה גדולה, מנחה קטנה, פלג המנחה, שקיעה,
צאת הכוכבים. The list is `ZMANIM` in `index.js`. Items marked "main" are shown on the
UI timeline. All the others are shown in the table.

## Rules
- Times are shown as `HH:MM`, in the city's own local time (taken from Hebcal's text).
- The Hebrew date is extra. If Hebcal's converter fails, the date is left out and the tool still works.
- Weather codes (WMO) become Hebrew text and an icon. The map is `WEATHER_CODES` in `index.js`.
- The same text format is used by `get_zmanim_by_city` and `get_weekly_forecast`.

## Result shape (structuredContent)
```
{ kind: "overview", location,
  zmanim: { date, date_label, hebrew_date, times: [{ key, label, time, iso, main }] },
  forecast_3_days: [{ date, day, date_label, icon, description, max, min, rain, rain_mm, wind_max }] }
```

## Files
- `index.js`: `get_daily_overview`, `fetchZmanim`, `fetchDailyForecast`, `zmanimText`, `dayText`.
- `src/view.js`: the "סקירה" tab, `zmanimBlock`, `dayCard`.

## How to test
- Ask Claude: "מה זמני היום?" with no city. You should get Jerusalem.
- Or call the tool with `{}` (no arguments) from any MCP client. You should see the times and 3 days.
