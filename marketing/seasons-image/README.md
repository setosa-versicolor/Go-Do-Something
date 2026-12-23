# Seasons image

Outreach image for emails to local press and organizations (Isthmus, 608 Today, the Chamber, Destination Madison): four phones
showing the app in summer, fall, winter and a spring sunset, with "Live events and local spots for every season."

- `do-something-madison-seasons.jpg`: 1200×800, about 120 KB. Paste this one inline in emails.
- `do-something-madison-seasons@2x.jpg`: 2400×1600, about 300 KB, for newsletters, slides or print.

## Changing it

- `layout.html` is the design: text, colors, the phones' 3D angle and positions. Open it in a browser to preview.
- `screens/` holds the four phone screenshots it uses.
- `capture.cjs` retakes the screenshots from the running app (instructions at the top of the file). Change a season's
  date, time, weather or scene details there. `?scene=` takes market, gameday, arena, holiday, aurora, meteors, sunset,
  shelf, cold, windy, calm, full, new.
- `render.cjs` turns `layout.html` into the two JPEGs.
