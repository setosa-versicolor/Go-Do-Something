# Workers

Two separate Cloudflare Workers live here. They share nothing: no database, no binding, no config file.

- **The "say it" collector** (`say-log.js`, `wrangler.toml`): below.
- **The widget API** (`widget.ts`, `wrangler.widget.toml`): `POST /date-night` and `POST /local-today`, for iPhone Home Screen widgets. See "The widget API" further down.

# The "say it" collector

A small Cloudflare Worker that receives what people type into the "or say it" box, so the app can learn to understand more of it. What it keeps and what it doesn't is at the top of `say-log.js`. The free Cloudflare plan is far more than this needs.

## Set it up (once, about ten minutes)

You need a free Cloudflare account. Run these from the `worker/` folder.

1. Sign in: `npx wrangler login`
2. Create the database: `npx wrangler d1 create do-something-says`
   It prints a `database_id`. Paste it into `wrangler.toml` in place of `PASTE-THE-DATABASE-ID-HERE`.
3. Create the table: `npx wrangler d1 execute do-something-says --remote --file schema.sql`
4. Choose an export token (any long random string, for example from `openssl rand -hex 24`) and store it: `npx wrangler secret put EXPORT_TOKEN`
5. Deploy: `npx wrangler deploy`
   It prints the Worker's address, like `https://do-something-say-log.<your-name>.workers.dev`.
6. Tell the site where to send. In the GitHub repository: Settings → Secrets and variables → Actions → Variables → New repository variable. Name `SAY_LOG_URL`, value the address from step 5 (the site adds `https://` and `/say` if they're missing). The next deploy turns logging on. Deleting the variable turns it off.

If the site moves to another address, add it to `ALLOWED_ORIGINS` in `wrangler.toml` and deploy again.

## Read what's been typed

```sh
SAY_EXPORT_URL=https://do-something-say-log.<your-name>.workers.dev/export SAY_EXPORT_TOKEN=<the token> npm run says
```

That prints the report described in the main README under "What people type". To look at the rows directly: `npx wrangler d1 execute do-something-says --remote --command "SELECT * FROM says ORDER BY id DESC LIMIT 50"`.

## Throw it all away

`npx wrangler d1 execute do-something-says --remote --command "DELETE FROM says"` empties the table. `npx wrangler delete` removes the Worker.

# The widget API

Two endpoints, each answering with three picks from where the caller is, for a Home Screen widget:

- **`POST /date-night`**: tonight's date night. The one matcher (`src/core/match.ts`) is asked exactly what the app asks when someone chooses "A date" and the "Romantic" feel.
- **`POST /local-today`**: what's on today. Exactly what the app asks for the "Local today" tile: only dated events and markets, never the places that are always there, and never the map tier. With no `start`, it is "any time today", as in the app: from now until midnight, each thing timed to when it's on (a show to arrive fifteen minutes before it starts).

Both use the same places, events file, map tier, forecast and live conditions as the app. Wrangler bundles the TypeScript from `src/core` into it with esbuild when it deploys, so there is nothing to build first.

## Privacy

- **Where you are is used for this one answer and nothing else.** It is rounded to two decimals (about half a mile) the moment it arrives, and only the rounded point is used, to work out travel times.
- **It is never stored, cached, logged or sent on.** This Worker has no database and no log binding, and `[observability]` is off in its config. It writes nothing anywhere. The weather and alerts are asked for the city centre, as the app asks for them, so nothing about the caller reaches Open-Meteo, the Weather Service or NOAA. The answer carries `cache-control: no-store` and does not echo the point back.
- **It never goes in a URL.** The point goes in the POST body only. A `GET` reads nothing from the query string and just says how to call it.
- **It is kept apart from the say-log collector.** Separate Worker, separate config, no D1 binding. Nothing from either endpoint reaches the `says` table or any log.
- **The rate limit** (30 a minute per caller, across both endpoints) counts requests by IP address in the Worker's memory, for one minute at most. It is never written or logged.
- What is kept, in memory and for a few minutes, is the city's data only: the forecast and live conditions (5 minutes), `events.json` (5 minutes) and `nearby.json` (an hour). If the forecast can't be had, one up to six hours old is used, as in the app.

Cloudflare itself still sees each request as it passes, as it does for the site: the method and path, and the IP address. `npx wrangler tail` shows the method and path, never the body. Don't add `console.log` of the body or the point to this Worker.

## Deploy (about five minutes)

From the `worker/` folder:

1. Sign in, if you haven't: `npx wrangler login`
2. Check that it builds, without deploying: `npx wrangler deploy -c wrangler.widget.toml --dry-run`
3. Deploy: `npx wrangler deploy -c wrangler.widget.toml`
   It prints the address, like `https://do-something-widget.<your-name>.workers.dev`.

`SITE_URL` in `wrangler.widget.toml` is where `events.json` and `nearby.json` are read from and where each pick's `appUrl` points. If the site moves, change it there and deploy again. To take the endpoint down: `npx wrangler delete -c wrangler.widget.toml`.

## Calling it

```sh
curl -s -X POST https://do-something-widget.<your-name>.workers.dev/date-night \
  -H 'content-type: application/json' \
  -d '{"lat": 43.07, "lng": -89.40}'
```

For what's on today, the same body goes to `/local-today`:

```sh
curl -s -X POST https://do-something-widget.<your-name>.workers.dev/local-today \
  -H 'content-type: application/json' \
  -d '{"lat": 43.07, "lng": -89.40}'
```

The body is the same for both:

| Field | | |
| --- | --- | --- |
| `lat`, `lng` | required | Numbers. Rounded to two decimals on arrival. More than 20 miles from the Capitol gets a `422` with `"error": "outside_area"`. |
| `start` | optional | ISO 8601 with an offset, or epoch milliseconds. A time in the past means now. At most six days ahead. Date night defaults to 6 pm tonight in Madison, or now if that has passed. Local today defaults to any time from now until midnight; a `start` makes it a fixed time instead, as picking a time in the app does. |
| `hours` | optional | 1 to 6. Defaults to 3 for date night and 2 (the app's own default) for local today. |
| `mode` | optional | `"walk"`, `"bike"` or `"drive"`. Defaults to `"drive"`, as the app does. |

It answers:

```json
{
  "generatedAt": "2026-12-18T00:01:12.000Z",
  "note": null,
  "picks": [
    {
      "id": "leopolds",
      "name": "Leopold's Books Bar Caffè",
      "reason": "Books shelved by country and a full bar in the same room. You won't run out of things to say.",
      "begin": "2026-12-18T00:10:00.000Z",
      "until": "2026-12-18T05:00:00.000Z",
      "travelMin": 10,
      "waits": false,
      "stretch": null,
      "turn": false,
      "url": null,
      "appUrl": "https://dosomethingmadison.com/#/p/leopolds"
    }
  ]
}
```

Both answer in the same shape. `note` is what the app would say above the picks: why there are fewer than three (for local today, "Nothing on for the rest of the day…" when nothing is), or a weather warning or bad air that shaped them. It is `null` when there is nothing to say. `begin` and `until` are UTC: when you'd start (arrival, opening time or the event's start) and when it closes or ends. `waits` means it opens or starts after you'd arrive. `stretch` (`"indoors"` or `"off"`) and `turn` flag a stretch and the left turn, as the cards do. `url` is the place's or event's own page, if it has one. `appUrl` opens that pick in the app. For local today it is `#/e/<id>`, which opens the same card as tapping the event on the map (when, "Take me there", "Details (Isthmus)", Save), whether or not it is among the day's key events; if it's over by then, it shows the shared-link card or says it's gone. For date night it is `#/p/<id>`, the link the app's Share button makes.

Errors are `{ "error": "...", "message": "..." }`: `400 bad_request`, `413` for a body over 2 KB, `422 outside_area`, `429 rate_limited` (with `Retry-After`), and `500 failed`.
