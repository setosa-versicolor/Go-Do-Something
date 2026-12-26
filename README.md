# Do Something · Madison

> You have a free evening. Make the most of it.

Say what sounds right and how long you've got: two taps. Then three things worth doing in Madison, WI, are dealt for you: open, reachable, different from each other, each with a reason it fits and exactly what to do when you get there. Three, never more. No feed. The backdrop is the actual sky over the city at that moment.

## Run it

```sh
npm install
npm run dev        # the app, at localhost:5173
npm test           # time zones, hours, seasons, events, matching, data
npm run events     # refresh public/events.json from the live calendars
npm run explain -- "date night" --at 2026-11-13T19:00 --hours 3 --mode walk --weather
```

`explain` runs the real matcher from the terminal and prints every score part and every rejection. In the browser, add `?debug` to the URL for the same thing under the cards.

## How it's built

A static site. No accounts, no API keys, one optional collector (see "What people type") and one optional API for widgets (see "Widget API"); without them, no server and no database.

| Piece | Where | Notes |
| --- | --- | --- |
| Places | `src/cities/madison/places.ts` | Hand-written. The content is the product. |
| Events | `public/events.json` | Rebuilt every morning from public calendars. See "The events process". |
| Weather | Open-Meteo, from the browser | Free, no key. Sunrise and sunset are computed locally. |
| Live conditions | `src/core/live.ts`, from the browser | Weather Service alerts, air quality (Open-Meteo) and the K index (NOAA). Free, no keys. See "Right now". |
| Matching | `src/core/match.ts` | One pure function. The only copy of the logic. |
| Memory | `localStorage` | Stays on the device. Location is used in memory only and never stored. |
| Widget API | `worker/widget.ts`, a second Cloudflare Worker | Optional, and separate from the collector. `POST /date-night` and `POST /local-today` with a location give three picks, for Home Screen widgets. The location is used for that answer only: never stored, logged or put in a URL. See "Widget API". |
| What people type | `worker/`, a Cloudflare Worker | Optional, and off until set up. The words typed in the "say it" box and what the app made of them. Nothing about who typed. |
| Visit counts | Cloudflare Web Analytics | Added by Cloudflare at the edge (automatic setup), not by the app. See "Counting visits". |
| Pages for search | `src/site/pages.ts`, written by `scripts/pages.ts` | Plain HTML after each build: the guide at `/things-to-do/`, the day's list inside the app's page, and the sitemap. See "Being found". |
| Deploy | `.github/workflows/deploy.yml` | GitHub Pages, on push to `main` and every morning (to refresh events). Cost: nothing. |

To turn on deploys: repo Settings → Pages → Source: GitHub Actions.

## Two tiers of places

1. **The list** (`src/cities/madison/places*.ts`): hand-written, with a story and a nudge for each. This is the product. It always comes first.
2. **The map** (`public/nearby.json`, built by `npm run nearby`): independent restaurants, cafés, bars, bakeries and ice cream shops from OpenStreetMap that have a name and opening hours we can represent exactly. Chains and anything already on the list are dropped.

The map is only ever used to fill seats the list couldn't: if three hand-written picks fit, no map place is shown. A "Local today" request never borrows from the map: those are ordinary restaurants, not things happening that day. A map place passes the same gates (open, reachable, in time), is tagged "From the map", carries no opinion, and its hours are always shown as "usually open". When any are used, the page says so. The logic is in `match()` (`world.fallback`) and `src/core/nearby.ts`.

## The model

The top of the page is a small 3D model of Madison (`src/ui/scene.ts`, three.js, loaded on demand), under the real sky for the time, season and weather. One unit is one mile, so a place's coordinates drop straight onto it.

What's real: the shorelines of the four lakes, the Yahara River, the main roads and how thickly the houses stand come from OpenStreetMap, simplified and stored as miles from the Capitol in `src/cities/madison/shape.json`. The landmarks are listed in `shape.ts`, at their coordinates on the same map: downtown's (Camp Randall, the Kohl Center, Monona Terrace, the Union Terrace, Bascom Hill, Olbrich, the airport, the big parks and preserves), and around it Henry Vilas Zoo, the First Unitarian Meeting House, Breese Stevens Field, the Duck Pond and the two malls; in Middleton, Greenway Station, the Mustard Museum, Capital Brewery, Morey Field and Pheasant Branch; in Fitchburg, the Nevin hatchery, McKee Farms Park, Promega and Quarry Ridge; in Monona, the Aldo Leopold Nature Center, Winnequah Park and San Damiano. The small ones are toys of the thing, drawn larger than life in `src/ui/scene-landmarks.ts` as one mesh. The towns' own middles (Middleton, Verona, Sun Prairie, Fitchburg, McFarland, Monona Drive) are a few blocks each of low storefronts, `districts` in `shape.ts`. Streets run round the Square, which is drawn well over its real size so the Capitol can be seen, and the Capitol stands on its hill there, with steps down to each corner. Roads that would run in under it stop at the streets instead.

From the Square's west corner State Street goes down to Library Mall (`promenade`, `src/ui/scene-street.ts`): small bright shops, café tables, and lights zigzagging over it after dark. The buildings people know stand along it in their real order and on their real sides (`stops`): the Orpheum, with its sign and marquee lit at night, the Overture Center across from it, the contemporary art museum's glass prow, State Street Brats, Memorial Library, the Red Gym and Pres House. Because the Square is so large, the street is drawn a little west of where it is; `real` holds its true ends, and anything the app points at on State Street (a pick, tonight's show) is moved to match, so a concert at the Orpheum is marked at the Orpheum.

The neighbourhoods have their main streets too (`mainStreets`, `src/ui/scene-main.ts`): Willy Street, Atwood Avenue and Monroe Street, each along its real road, with shops wall to wall, a porch or two between them, and the buildings people know at their real addresses and on their real sides. On Willy Street those are Machinery Row, the Weary Traveler, the Co-op and Mickey's; on Atwood the Barrymore, Monty's and the Harmony; on Monroe Street Mickies, Pizza Brutta and the big clock, Bloom Bake Shop with its butterflies, the bowed gable a door or two along, and Trader Joe's. They are drawn from photographs, except the Weary Traveler and the Co-op, which are plain guesses. Neighbours that would overlap at this size shuffle along a little, in order. Every other shop is invented. Wingra Boats has its shed, its rack of canoes and its dock.

Some parts of town are built their own way (`quarters`): painted houses with porches in Marquette, Tenney-Lapham, Atwood and by Vilas, sandstone under red tile on the campus, brick with skylights along East Washington. Past the lawns (`src/ui/scene-land.ts`) the farm fields lie in contour strips, the prairies (`grounds`) turn from green to gold and stand up in tufts, water shows between the reeds of the marshes, and to the west the Driftless hills begin (`hills`: by eye, nearer than they are, and kept low, since they must never look like mountains). No place or road may stand on a hill; a test checks. Epic's campus in Verona (`src/cities/madison/epic.ts`, drawn by `src/ui/scene-campus.ts`) has its buildings at their real places and angles, each answering to its name when tapped: the Emerald City, the Chocolate Factory, the castle, the learning campus, the farm. The airport is drawn from its real runways, taxiways, aprons and terminal footprint (also OpenStreetMap), with a plane that takes off down the long runway, circles the city and lands. Each main road is one unbroken line from end to end, its bends rounded. The one with the longest run over open water (John Nolen Drive, over Monona Bay) crosses it on one long arched bridge from shore to shore, `src/ui/scene-bridge.ts`, with the lakeside path on one side and the railroad on the other; anywhere else a road touches water it rides a low causeway. Downtown is packed block to block from shore to shore, as it is from the air: mid-rises around the Square, three and four stories beyond them, low roofs out to where the houses begin, all with windows that light up at night and the dome clear above them. About 30 recognisable buildings (the State Office Building, the Hilton, Monona Terrace, the Blount Street stacks, the campus dorm towers, Van Hise) stand at their real addresses, with sizes and colours judged by eye from photographs. The Capitol is drawn larger than life, so buildings on the Square are nudged out to its edge. What's invented: every individual house, tree, barn and downtown block is scattered by a seeded random number generator, inside those real outlines and as densely as the real side streets run (a grid of quarter-mile squares, `town` in the shape), off the roads, with extra rows of houses near downtown, where that alone would leave the blocks far emptier than they are, so the town looks the same on every visit but no single building is a real one.

- Drag to look around; flick and the camera keeps turning, then coasts to a stop. Pinch, ctrl-scroll or use the + and − buttons to zoom.
- Tap a landmark or a lake for its name; the camera flies over for a few seconds and comes back. Tap the Capitol, a sailboat, the plane or the water for a small reaction. Tap the sun or moon to run the day forward.
- Tap the balloon to ask for a surprise.
- When the lakes are frozen: tap an ice shanty and a few fish come flying out of it, skid across the ice (fast on bare ice, slowly in snow, where they plough a furrow), knock into each other and the shanties, flop about, then hop home. Tap snowy ice to leave a dent. Press on snowy ice, hold still a moment, then drag to push the snow about: a quick drag still turns the view (or, up and down on a phone, scrolls the page); the hold is what makes it a plough.
- When three picks are dealt, each stands as a numbered beacon where it really is. Tap a beacon to bring up its card; swipe the cards and the camera leans toward that pick.

The page holds back on first load: a quiet wordmark shows (straight from `index.html`, before any script) until the model has drawn and the weather is in, then the whole page fades in at once. It never waits more than about four seconds; without WebGL it shows the painted sky as soon as the weather is in.

The first visit opens with a short introduction (`src/ui/intro.tsx`): the idea of the app, one sentence at a time, over a scripted 27-second flight across the model. A tap anywhere skips it, the "?" button on the opening screen replays it, and a flag in local storage keeps it from playing twice. With reduced motion the camera holds still and the sentences simply change.

Left alone for half a minute with nothing on it open, the opening screen goes for a look around town (`src/ui/tour.tsx`). The lights go down, the model fills the screen, and the camera shows one place after another, each dissolving into the next under its name; then it comes back by itself, and goes again if it is still left alone. A tap, a key, a scroll or a move of the mouse brings it back at once, and that tap never presses what was underneath. The scenes are the city's (`flyover` in `shape.ts`), in two reels taken in turn, and each is filmed its own way: the camera travels (`from`, `to`: down Willy Street at the height of the awnings, up over the Barrymore, back from Epic), stands on a tripod and works its lens (`stand`: the Capitol from Olin Park, and down State Street from Bascom Hill), or keeps with something that moves (`follow`: a sailboat, the train on the causeway, the balloon, the plane coming in to land). When the lakes are frozen the sailboat's scene is an ice shanty's. Two of the day's key events within seven miles are set among them, each with its mark and its label, unless key events are switched off. It never starts for anyone who asks for reduced motion. `?tour` starts it after three seconds, to look at it.

The places it goes right up to are drawn in more detail than the rest (`src/ui/scene-marquee.ts`): Olbrich's gardens, Camp Randall, Monona Terrace, the Union and its pier, and the sailboat, train and plane it follows. Beds are in flower and boats are at the pier from April to October. The city's best-known buildings are drawn from photographs as well (`src/ui/scene-civic.ts`): the Capitol's wings, the Kohl Center, the Coliseum, Bascom Hall, the Unitarian Meeting House, Breese Stevens Field, Garver Feed Mill, Hilldale, the Edgewater and the airport terminal. `scene-tiles.ts` cuts the biggest things (houses, trees, landmarks) into neighbourhoods, so that a close view doesn't draw the whole county.

To look at the model in weather you aren't having, add `?weather=snow` (or `ice`, `rain`, `storm`, `fog`, `clear`) to the URL. It changes only how the model is dressed: the header and the picks still use the real forecast. To lay any depth of snow on it, add `?snow=6` (inches). To look at it at an hour that isn't now, add `?at=16:10` (24-hour, today, by the browser's clock): the sky and the header move to that time, the picks do not.

Three things tie the model to the decision:

- **The lens.** The scene is drawn off-screen and shown through a tilt-shift blur (sharp across the middle, soft above and below), which is what makes it read as a miniature. If a device can't fill the off-screen buffer, it draws direct.
- **Routes.** In the results, a "You" marker sits where you're starting from, with an arc out to each pick and a small traveller on it, slower for the longer trips.
- **On today.** The opening screen shows the day's key events: the things a visitor would want pointed out, not every band in every bar. "Key events in Madison" at the foot of the page has three choices (kept on the device; whoever had turned the old on/off switch on gets the details, and whoever had turned it off keeps it off):
  - **Show key events**, the default: a ribbon of colours along the shore under the map, one block per event in the order of the day, each the colour of its kind. The map itself stays clear. Tapping a block (or tabbing to it and pressing Enter) takes the map to that event, stands its little scene there, names it, and opens its card under the map; tapping it again lets it go.
  - **Show key event details**: every event's scene on the map at once, and a row of them under it, as below.
  - **Don't show key events**: none of it.

  Which events count: `keyEvents` in `src/core/key.ts` takes what's left of today (dated events you could still get to, and markets on the list on their days), puts fairs and festivals out of doors first, then markets, games and shows, things for children and things outside, then music; a one-off counts for more and a band in a bar for less. One per venue, at most eight, no more than three of a kind while there are other kinds. Each stands over its venue as a small scene of its kind (`src/ui/scene-events.ts`): notes rise and dance over music (and dance nights), striped tents and shoppers for a market, a turning Ferris wheel and a tent for a fair, balloons for children's things, masks and crossed searchlights for a show, the sport's ball bouncing over a crowd doing the wave for a game (a puck under crossed sticks for hockey, a trophy when the sport isn't named; a game is what the feed calls one, anything naming a sport, or a listing that starts "vs."), a talking speech bubble for a talk or reading, a pennant for something outdoors, a star for the rest. They are drawn far bigger than the buildings and keep their size on screen as the camera moves, with a pulsing ring on the ground at the exact spot; after dark they glow, and with reduced motion they hold still. With the details, a row under the map lists the same things in the order of the day, each with the same icon, its time ("On now", "7:30 pm"), name and venue. Choosing one, in the row or by tapping it on the map (the nearest one on screen within a fingertip, so nothing small has to be hit), flies the camera to it, names it over the map, and opens a card under the row: what it is, when ("Starts at 7:30 pm tonight", "On now, until 5 pm"), the description, and Take me there, the source's page, and Save.

By season, weather and hour: leaves turn in October and come down in November; snow follows the real depth on the ground (from the forecast, in inches): a dusting lies in patches with the grass showing through and frosts the roofs; by two inches the ground is one white and the ploughed roads show grey against it; from an inch it lies on the roofs as a layer with thickness, deeper by the inch: overhanging the eaves of the houses, and as a slab on downtown's flat roofs; from there trees whiten further, conifers most, drifts appear over the open ground and grow, and from four inches the ploughs have left grey banks along the roads; past ten the roads pale and the lake ice loses its cracks. Snow that is falling adds to what is lying (flurries a dusting, snow in earnest enough to whiten the ground) and builds over a quarter of a minute rather than appearing at once, with a few flakes in the air or many to match; from December to March, when it is below 33°, the lakes freeze, the boats become ice shanties, and any snow lies on the ice; rain falls as slanting streaks, light or heavy with the forecast, darkening the streets and roughening the lakes; in a thunderstorm the sky goes to slate, the rain drives harder, the sailboats leave the water, and every several seconds a bolt comes down somewhere over town with one soft flash (none with reduced motion); in fog the haze closes in until downtown stands clear and the far shores are gone, the sun is a dim disc, and the header says "foggy"; windows, street lights and headlights come on at dusk, and fireflies come out on dry summer nights.

A few things are there to be come across (`secrets`, `src/ui/scene-secrets.ts`), and nothing announces them: plastic flamingos on Bascom Hill, sandhill cranes on two prairies from April to November (tap them and they dance), the crown and torch of Lady Liberty when Mendota is frozen, and Bozho, Mendota's serpent, who comes up for a look about once a minute while the lake is open. The model leaves people out on purpose, so anything added here should be something that can be there by itself.

The small things that follow the real day live in `src/ui/scene-life.ts`. None of them draws a person; a crowd is dots.

- **Shadows.** The sun throws real ones (one shadow map that follows the camera and covers only what is in view): long across the streets at either end of the day, short at noon, faint under the moon, and all but gone under cloud or in fog. The light rises behind the viewer's right shoulder and by evening rakes in from the left, so it never comes from in front. The balloon's and the plane's shadows cross the town for real. A device with 4 GB of memory or less goes without, and keeps a soft disc under each flier.
- **Wind.** Trees lean with it, and gusts cross the woods in bands. A flag on the square swings to the wind's real bearing, ripples harder the more it blows and hangs when it doesn't. Clouds drift the same way, boats heel, rain slants, the lakes roughen in a blow and go glassy when it's still.
- **Cold.** At freezing and below, chimneys smoke, and the smoke leans downwind.
- **The sky.** The moon is drawn at its true phase and lays a path on the water in proportion. On an evening the forecast gives a show to, the horizon burns and the clouds catch it. When the K index says so, the northern lights hang low in the north. Under a thunderstorm or tornado warning a shelf cloud stands in the west.
- **The city's calendar.** On market mornings (when the place named by `marketPlace` in the shape is open) tents ring the square and a crowd shuffles round counter-clockwise. When the events file has something on at a stadium or an arena, from two hours before until it ends, the stadium's floodlights come on, the stands fill with red and white, a stream of red walks in, and the arena's roof glows. From late November to New Year's Day coloured lights go up round the square and at Olin Park. The dome is lit every night. The Terrace chairs go indoors for the winter.
- **Always.** A freight train crosses the causeway every minute or so. The plane and the balloon throw shadows when the sun is out.
- **Snow on the ice** (`src/ui/scene-ice.ts`). The snow on the frozen lakes is a grid of depths on the CPU, made the first time the lakes freeze. A plough (a finger, or a skidding fish) shoves whatever lies under it out to its rim, mostly ahead and to the sides, so a ridge builds in front and is pushed along and berms are left either side of a bare track. Then it settles the way heaped snow does: wherever one cell stands more than a set height above its neighbour, some slides down to it, over the next frames, until every slope can stand. Snow is only moved, never made or lost, though falling snow slowly fills the hollows back in, and a thaw smooths it all for the next freeze. The ice shader reads the depths: bare where it was cleared (so the sun glints there again), whiter on the heaps, and lit or shaded on their slopes.
- **Ripples** (`src/ui/scene-water.ts`). The lakes are a grid of water heights on the graphics card, stepped sixty times a second by the wave equation, so a disturbance spreads as a ring, rings pass through each other, and they bounce off the shore. A boat lifts the water at its bow and lets it fall at its stern, which leaves a wake; tap a boat and its spinning hull throws rings; tap the lake, or let it rain, and each drop is a real one. The water's shader tilts its surface to the simulated heights, so the sky and sun reflect off the waves. A boat is a small weight on springs: when a ring from a tap reaches it (at the pace the ring really travels) it is shoved off, lifted and rolled or pitched according to which side the wave took it on, and it settles again. The lakes also carry a small chart, worked out once at load: how far each spot of water is from its shore, and how much lamplight stands near it. From the first the water is paler and greener in the shallows, with a line of foam lapping at the edge; from the second, after dark, the town's lights lie on the water in streaks drawn out toward the viewer and broken by the passing waves. One shortcut: real wakes depend on long waves outrunning short ones, which is too heavy for a phone, so there are two fields at two speeds, a slow one for wakes and a fast one for rings. It needs a device that can draw to a floating-point texture; without one, and with reduced motion, the lakes are as they were.

To look at any of these on a day that isn't having them, add `?scene=` with any of `market`, `gameday`, `arena`, `holiday`, `aurora`, `sunset`, `shelf`, `cold`, `windy`, `calm`, `full`, `new`, separated by commas. With `?debug`, the model is on the window: `model.visit(east, north)` flies the camera to a spot.

**The design studio.** To look closely at one part of the model while working on it, open `/?studio`: the model alone, filling the window, with a camera that goes anywhere. Drag to turn, shift-drag to move, scroll to zoom; the corner shows the view as text (`?studio=east,north,bearing,tilt,miles`), which brings it back. It holds still for the picture: no lens blur, haze, clouds or balloon. `?weather=`, `?snow=`, `?at=` and `?scene=` work there too. `npm run studio` takes screenshots through it, of saved views or any spot, from any side, in any season, with the aerial photograph beside for comparison:

```sh
npm run studio -- nolen zoo greenway                      # saved views (the list is in scripts/studio.ts)
npm run studio -- pier=43.0635,-89.3850,60,8,0.3          # name=lat,lng (or east,north),bearing,tilt,miles
npm run studio -- nolen --around 4 --map                  # from four sides, and the real thing from the air
npm run studio -- middleton --date 2027-01-24T12:00 --weather snow
```

Pictures go to `studio/` (ignored by git). It needs Playwright, which isn't one of the project's dependencies.

The model stops drawing while the tab is hidden or the model is scrolled out of view. It draws at the screen's own resolution (up to 2x) and, if frames keep coming at under about 25 a second, steps down to 1.5x and then 1x rather than judder.

A beacon is only as good as the coordinate behind it. Places in the list were located from memory and are right to within a few blocks, not to the door; events are placed by their venue, or by the coordinates their feed supplies. A test fails if any place or venue lands in a lake, which is how one bad coordinate was already caught. Anything beyond about 12 miles is dropped before it gets here, and the detailed part of the model reaches a little past the edge of town.

The scene knows nothing about Madison: it builds whatever `CityShape` it is handed (`src/core/types.ts`). It's decoration over a working page: everything it does is also a button below. Without WebGL the page keeps its painted sky, and with reduced motion the model holds still.

`npm run shape` rebuilds the roads, the river and the grid of houses in `shape.json` from Overpass. Each road is named in `scripts/fetch-shape.ts` with a few points along it and traced through the map's own junctions, so it comes out whole; to add one, add a line. The lakes and the airfield it leaves alone: for the lakes, fetch the polygons from Nominatim (`polygon_geojson=1`), convert to miles with `offsetMiles`, and simplify. Map data © OpenStreetMap contributors, under the Open Database License.

## How matching works

`match(request, world)` in `src/core/match.ts`, in four stages:

1. **Assess.** Hard gates decide whether this person can actually do this thing at that time: open long enough once you arrive (in the city's time zone), in season, enough daylight, weather that suits it, close enough for the time and transport you have, fine for kids if kids are along. One gate comes from the request itself: `today` (the "Local today" tile, or words like "what's on", "happening tonight", "events") keeps only what is specifically on that day, meaning dated events and markets while they are open, and rules out everything that is always there. For that request other words only lean the order, and the map tier is never used to fill seats. A request can also be for **any time today** (the start choice of that name, which the app begins with, or words like "later today"; words that name a time win, "right now" included): then the start is not fixed. Each thing is timed to when it can be done that day: a show to arrive fifteen minutes before it starts, a place to its first open window after now that leaves enough time there (`leaveFor` in `match.ts`). The card says "Open at 4 pm, until 11 pm", and the heading names the day rather than the part of it. Every rejection is recorded with a reason.
2. **Score.** Named, additive parts: `mood`, `vibe` (the optional feel chosen in the vibe picker: chill, upbeat, romantic, curious, active or offbeat, defined in `src/core/vibes.ts`; it leans the order and never rules anything out, and where a kind of place was named it outweighs what we assume of that kind: upbeat coffee is not a quiet cafe), `moment` (sunset timing, weather, seasonal peaks, one-night events), `time`, `near`, `gem` (editorial weight), `taste` and `seen`/`been`/`skipped`/`saved` from history. `taste` is half the kind of place someone has liked and half what those places are like (quiet, lively, green), so liking quiet cafes leans toward quiet restaurants too. `seen` holds back what was shown lately: hard for a day or two, then fading by half every two weeks.
   Dated events get one more part, `once`: a one-off that is also an occasion (a fair or festival, something outdoors, something for families) leans up the order, but only when it fits what was asked. An ordinary gig that happens to be on once gets none. Events take at most two of the three seats unless what's on, or a stage, was the question.
   A pick may also be a **stretch**: a knowing departure from the request. Who's coming along ("friends", "a date") is read separately from what was asked for and only shades the order; it can earn something a seat that the ask alone would not (a concert, for "outside, with friends"), and asking for outdoors does not forbid an indoor pick. But a stretch gives up 0.8 of a point (more than company can add), is never listed first, carries an "A stretch" tag, and opens its reason by saying where it departs ("Not outdoors, I know."). If every pick is a stretch, the note says so.
3. **Choose.** The best fit; then the best fit that is a *different kind of thing*; then a "left turn" drawn at random (seeded) from what still clears the bar. The draw leans toward places we'd vouch for hardest and toward the odd. When a kind was named ("food"), others of that kind may take the later seats: three restaurants is a fair answer, and otherwise the few places filed as markets get a seat every time.
   **A surprise** ("Surprise me", the balloon, or words like "you pick") is a draw instead (`drawSurprise`): all three seats come at random from whatever is open, close enough and right for the weather, each a different kind of thing. Every kind gets a fair chance however many of it are on the list, the odd gets better chances, the sights everybody knows (the `showoff` mood) far worse, and what was shown in the last two weeks a quarter of what it had. The app gives it a new seed every time, so asking twice gives two answers. Ranked like any other request, it gave the Capitol on every summer Saturday afternoon; `tests/match.test.ts` keeps any one place under a quarter of draws in the daytime.
   **"Deal three more"** passes what has already been dealt for the same question (`dealt`). Those wait until everything else that fits has had its turn; when they do come round again, the note says so. Anything turned down stays out, and replacing a single card never brings back one already dealt.
4. **Explain.** One line per pick, the sharpest true one available, tried in this order: a moment that won't keep (sunset, a seasonal peak, the weather; for an event, when it starts and how comfortably you'd make it); your own history with it (saved, liked last time); **the place's own line for what you asked** (`why` on the place, one hand-written sentence per mood the place is *for*); a lesser moment (it's morning, it's after dark); a general line for the vibe, the kind of place or the mood, used when the place is only a partial fit; the place's own lead line regardless; a fact read straight from its data; and only then a stock line per family of place. No two cards share a reason, and no line claims what the story or a field doesn't back. `tests/reasons.test.ts` sweeps about 1,500 requests over the real list and fails if any one line is on more than 15% of cards; run it with `REASONS=1` to print the table. `tests/data.test.ts` fails if a place lacks a `why` line for a mood it's for, or if two places share one.

If fewer than three things pass, it shows fewer and says why. If nothing passes, it says that, counting only what is on that day: a show next week is not "too late" for this afternoon. If they named a kind of thing ("coffee", "swimming") and none of that kind can be done then, the picks are the nearest fits and the note says why first ("Cafes are closed then, so here's what else fits."); asked for sledding or skiing, it says so when there isn't enough snow on the ground (`missedFor` in `match.ts`).

What the person types, taps or picks all goes through one parser (`src/core/intent.ts`): chips are just canned words. All tunable numbers live in `TUNING` at the top of `match.ts`.

It learns from a small on-device log (`src/core/history.ts`). Tapping Directions prompts a "Did you go?" check-in later; going and liking counts for much more than tapping.

## Right now

Beyond the hourly forecast, the app looks at what is going on outside at this moment. Every source is optional: a feed that fails is treated as unknown, and nothing is claimed or ruled out from it.

| What | Where it comes from | What it does |
| --- | --- | --- |
| Cloud by layer | Open-Meteo forecast | A sunset is only given as a reason when the forecast leaves one to see. Low cloud or a solid deck: no mention. A clear horizon with cloud above it: "the forecast leaves high cloud for it to light up". |
| Wind and gusts | Open-Meteo forecast | Boats and beaches are ruled out from 20 mph steady (or 30 in gusts), lean down the order from 12, and a still lake (5 or under) is said out loud. |
| Moon | Computed locally (`src/core/moon.ts`) | A clear night within two days of full is a reason for a view or a shoreline. |
| Weather alerts | api.weather.gov, for the city centre | Under a tornado, blizzard or ice storm warning nothing is offered at all. Under a lesser warning (severe thunderstorm, winter storm, extreme cold or heat, flash flood, high wind) nothing outdoors is, and the page says why above the picks. Watches and advisories change nothing. |
| Air quality | Open-Meteo air quality | US index 151 and up rules out the outdoors; 101 to 150 leans away from it. Either way the page says so. |
| K index | NOAA Space Weather Prediction Center | At 7 or more on a clear night, the opening screen says the northern lights may be visible. |

On the opening screen, when there is something worth knowing (`headline()` in `live.ts`: a warning, bad air, the northern lights, rain or storms due within four hours, a sunset worth going to, snow falling, a fine day, a flat lake, or a moonlit night, in that order), the weather line under the wordmark becomes a banner: a glowing dot, a two- or three-word tag ("Good sunset", "Winter storm warning"), and the time and temperature. It breathes and catches the light until it has been opened once. Tapping it unfolds the detail and a button that asks for exactly that, through the same parser as everything else; tapping again folds it away. On an ordinary day it is the plain weather line.

The last forecast is kept in local storage (it is the city's weather, not the person's). A reload within fifteen minutes doesn't ask again, a failed request is retried once, and if that fails too a forecast up to six hours old is used.

`npm run explain -- "…" --weather` fetches all of this and prints the "right now" line and any alert alongside the picks.

## Trust in the data

Past versions were wrong quietly. The rules now:

- **Time is always city time.** `src/core/time.ts` is the only place wall-clock time is computed, and tests run under several process time zones and both DST changes.
- **Hours carry a trust level.** `hoursTrust: 'solid'` only for hours that come from a rule (city parks, 4 am to 10 pm) or were checked by hand. Everything else shows as "Usually open until…". **Most places are currently `unverified`: see below.**
- **Unknown is not yes.** No weather means no sledding suggestion; a stale or malformed events file is ignored, not shown.
- **A holiday is not an ordinary Thursday.** (`src/core/holidays.ts`) On Christmas Day and Thanksgiving nothing indoors counts as open unless the place has said so for that day (`dates` in its review). On Christmas Eve, New Year's Eve and Day, Memorial Day, July 4 and Labor Day, checked hours drop back to "usually" and the note above the picks says to check.
- **Malformed data fails loudly.** Bad hours strings throw; `tests/data.test.ts` checks every place.

### Known gaps

- Many places were written from general knowledge of Madison, not verified on the ground. Hours, a few specifics in the nudges, and whether each business is still operating need a hand check. Checks go in `reviews.json` (see Scheduled review). On December 10 and 23, 2026, 55 of the 98 unchecked places were settled, all but one from their own websites. Of the 43 still due (`npm run review-queue`), five have been looked at and are marked `unsure`, a few turn away automated readers (Olbrich, A Room of One's Own, Ama Kitchen), and most have no site of their own, or one without hours on it. Those need a phone call or a visit. On December 23, 2026, 23 coffee, play and art & ideas places were added, 20 of them with hours from their own pages. The other three (Fair Trade Coffee House, Roll Play, Ledger) still say "usually"; `reviews.json` says why. On December 25, ten landmarks from the model got listings of their own; four of those (State Street, the Edgewater, the Overture galleries, Winnequah Park) say "usually". The Nevin fish hatchery was left out: the DNR had it closed to walk-in visitors.
- Coffee in the evening is thin because the city's is: few cafes with hours we've confirmed are open past 6 pm. Don't pad it with places that are shut.
- Every building and park drawn by name in the model is listed in `tests/events.test.ts` with what the event calendars call it, or as having no public events. A new landmark fails that test until it's added.
- Coordinates are approximate (good to a few blocks). They're only used for travel estimates; directions search by name.
- Travel times are straight-line estimates with a detour factor, not routing.
- The target is 200+ places. Add them slowly.
- Not built yet: itineraries, group decisions.
- Live conditions cover the sky, the wind, the air and official warnings. Still missing: beach closures (the county's algae reports), lake ice, and whether the Terrace is actually open on a given day. Each needs a source scraped by the morning job, as events are.
- The lakes' ice on the model is still a guess from the month and the temperature.

## Being found

The app draws everything with script, so a search engine that doesn't run it would see an empty page, and one that does sees a map. What a search for "things to do in Madison" can find:

- **The guide**, `/things-to-do/`: every place on the list, grouped the way the tiles are (outside, art and ideas, markets, music and shows, play, something odd, coffee, food, drinks), each with what it is, where, its story and its nudge, and the day's key events with their times and links back to the calendars. Plain HTML with no script, written by `scripts/pages.ts` after `vite build` from the same places and the same `keyEvents` the app uses, so it is rebuilt with each morning's deploy. It lists the whole day it was built on, dated ("On Thursday, December 10"), so a mid-afternoon deploy doesn't drop the morning, and a missed morning shows yesterday's date rather than claiming today. The app's footer links to it.
- **The app's page**: its title, description and canonical address name it for what it does; Open Graph and Twitter tags give a shared link a picture (`public/og.jpg`, the model at golden hour, 1200 × 630) and a line; structured data names the site. The build also writes the day's list and a link to every section of the guide into `#app`, for whatever reads the page without running script. With script, the inline script in the head marks the page, that copy stays hidden, and `main.tsx` clears it before the app draws. Without script, the loading screen is hidden instead and the copy is the page.
- **`robots.txt`** (in `public/`) allows everything and names the sitemap. (Before it existed, Cloudflare answered for the missing file with a robots.txt of comments only.) **`sitemap.xml`** lists both pages, dated the day of the build.

Things only the owner of the domain can do:

1. **Google Search Console**: add `dosomethingmadison.com` as a Domain property, verify it with the TXT record it gives (in Cloudflare: DNS → Add record), then Sitemaps → submit `https://dosomethingmadison.com/sitemap.xml`, and URL inspection → Request indexing for `/` and `/things-to-do/`.
2. **Bing Webmaster Tools**: import the site from Search Console. Bing also feeds DuckDuckGo and several AI search tools.
3. **Cloudflare**: SSL/TLS → Edge Certificates → turn on *Always Use HTTPS*. Plain `http://` is served as-is today rather than redirected; the canonical tags keep the two from counting as two sites, but a redirect is cleaner.
4. **Links in**: a ranking for a phrase this crowded comes mostly from other sites linking to this one. Local subreddits, neighbourhood newsletters and "things to do" roundups are where to ask.

## The events process

`npm run events` (run by the deploy workflow every morning; add `-- --dry` to look without writing):

1. **Fetch** each calendar. Today: the Isthmus calendar (RSS); UW–Madison's whole public calendar (JSON, read page by page until it passes the week; it carries the Badgers' home games and the Wisconsin Union's films and concerts); and the own programs of the Madison Children's Museum and the Aldo Leopold Nature Center (JSON). Since December 26, 2026 also:
   - **The UW Cinematheque.** Its list of films has no dates, so each film posted in the last five months is opened (about sixty pages, unhurried). The end time comes from the running time in the credits, because the one in its data is made up.
   - **Madison Parks**: skating nights, candlelight walks, movies in the park (HTML).
   - **Groundswell Conservancy**, **Dane Buy Local** and **Visit Middleton** (JSON). They give a street address and no coordinates. A listing that would be kept if we knew where it was has its address looked up with the US Census Bureau's public geocoder.
   - **Willy Street Co-op**: its cooking classes only, marked *Sign up ahead*.
   - **Madison Public Library**: only what is put on for children or for families. Its site has no feed, so each branch's own page is read (the next nine things on, with times and rooms), then the page of each program we would show, two seconds apart (asked for several at once, it turns us away). Its `robots.txt` asks that no address with a `?` be opened, which rules out its event search. The pages don't say who a program is for, so the title or the children's room has to.
2. **Parse** with one small pure function per calendar in `src/core/sources.ts`.
3. **Judge** every listing in `src/core/events.ts`. It's kept only if we know where it is (a venue in `src/cities/madison/venues.ts`, or coordinates from the feed within 12 miles), can tell what kind of thing it is, and it isn't filler, sold out, cancelled or an all-day notice. The run prints how many were dropped and why. On a place's own calendar (`own`), only the title is read for filler: the nature center's hike says "no registration needed" and "bring your own snowshoes", words that mark a class on a city-wide calendar.
   Along the way each listing is tagged, from where it is and from its own words:
   - **Outdoors** (`setting: 'out'`, and a `nature` mood so it answers "outside") if its venue is marked `outdoor` in `venues.ts` (a park, the Square; from April to October only, since a park's winter listing is as likely in the shelter), if the listing says so ("outdoor", "on the Square", "weather permitting", "bring a lawn chair"), or if it is an outing or a spectacle by nature (a hike, a ski, a parade, fireworks). "Indoor" in the listing settles it the other way. An outdoor event then faces the same weather gates as a park: it isn't offered in the rain.
   - **For families** (`kids: 2`, and a `kids` mood) only if the listing says so in so many words ("family-friendly", "for kids", "children's concert", "all ages welcome"). A film *about* children doesn't count. "21+" makes it adults only; a bar that says nothing is too.
   - **Turn up any time** (`dropIn`) for open mics, jams, DJ nights, fairs, and music in a bar; concerts want you there at the start.
   - **Everyday** (`everyday`) for what is part of the ordinary week: the library's children's programs and the co-op's classes. An everyday thing never takes a key event's seat from anything else (it can only fill an empty one, at most three of a kind), is never called "for one day only", and one for children is offered only when children are coming. **Give this to any new calendar of routine programs**: without it, three libraries took 51 of 112 key-event seats in a two-week test; with it, 3 of 396, all of them empty before.
   - **Sign up ahead** (`signUp`) when the calendar says you have to register.
4. **Dedupe**: same start time at the same spot is one event, and so are two calendars' listings within the hour there under much the same name (doors at one, the band at the other, or a walk pinned a few blocks apart); the earlier calendar wins. Then **mark one-offs**: the Isthmus feed is read fifteen days ahead (eight are published), and anything that appears on one day only (not a run, not a weekly night) is `oneOff`.
5. **Write** `public/events.json`. The app re-validates it and ignores it entirely if it's more than four days old.

A calendar that fails is skipped and reported; the others still publish. The quickest way to get more events through is to add venues to `venues.ts`. Run `npm run events -- --dry --venues` to see every venue whose listings were dropped this week, busiest first, with the address and coordinates from its listing page, in a form that pastes straight into the file. About 180 venues are on file. In a week in November 2026, 164 of 322 Isthmus listings got through: most of the rest were filler (trivia, bingo, meetings), and the unknown venues left were mostly past 12 miles, churches or meditation centres. In the week of December 10, 2026: 301 of 562 Isthmus listings, 11 of 72 from UW–Madison (it was 3 when read by tag), and 23 of 24 from the Children's Museum. The rest are at venues left out on purpose (schools, churches, private homes, towns more than 12 miles out) or are filler.

To add a calendar: write a parser in `sources.ts`, test it against a real sample, name it in `SOURCES`, add it to `CALENDARS` with a link people can read it at, and list it in `scripts/fetch-events.ts`.

**City Cast Madison** is a good local list with no hours in it, so it works differently (`parseCityCast`, `src/core/when.ts`, `src/core/robots.ts`). It is read last. For each thing on it that no other calendar gave us, the organizer's own page is opened, once, if that site's `robots.txt` allows, and the event is kept only if the page ties an hour to that very day. Two different hours, only a door time, or a weekly "Mondays at 7" count as no answer: a wrong hour is worse than a missing event. We take facts from the list, none of its writing, and the card links to the organizer. Facebook, Eventbrite and Meetup links are not followed. Most of what it lists we already have, or never show (bingo, yoga): expect a few new events a week.

What the list and another calendar both have is marked `picked`: a local newsroom chose it too. That settles close calls among the key events (`rank` in `src/core/key.ts`): a pick moves up among its own kind only, by half of what being on today only is worth, so the mix of kinds on the map doesn't change, and a weekly night in a bar gets nothing. Over 34 line-ups in a two-week test it changed 16 of 266 seats. As a plain addition to the score, it put a comedy night where the Badgers' hockey was. Suggestions don't use it.

**When a site checks for humans.** A "prove you're human" page is often a web host's default that the site's owner has never seen, so it is not taken as a no by itself. It may be got past if that doesn't break the site's terms: read the terms and `robots.txt` first, and write down in the code what you found and when. Keep the fetcher's own name on the request, and go slowly. A site whose terms say no is left alone. So far this covers Dane Buy Local and the Aldo Leopold Nature Center, whose hosts stop Node's `fetch` but not `curl`, so they are read with `curl`. (The nature center's was refused on every morning run we looked back at, December 23 to 26, 2026, while working fine from anywhere else: a `FAILED` line in the job's log is worth reading.)

**Thanks.** Every event shown is someone else's work. "With thanks" at the foot of the app, the guide and the plain copy of the page names each calendar, links to it, and thanks the people who keep it, in two short sentences (the words are `thanks()` in `src/core/events.ts`, so every page says the same). A test fails if a source in `SOURCES` has no entry in `CALENDARS`, so a new calendar can't arrive without its thanks.

Looked at and not used (December 2026): Visit Madison's feed has dates but no times, so we can't honestly say when to turn up; the Wisconsin Union's own feed has titles only; Madtown Life and the Barrymore mostly repeat Isthmus; Olbrich Gardens and Overture turn away automated readers, and we don't get around that; the zoo's export lists only Zoo Lights as one month-long event; MMoCA and Monona Terrace have no feed to read; the Madison Symphony lists most concerts without times; Forward Madison FC's calendar is empty until spring, so look again then; roller derby, the bird alliance's field trips and running races are readable but too niche, and people who want them know where to look; Eventbrite closed its public search, and neither its rules nor Meetup's on automated reading could be confirmed. The Sun Prairie, Verona, Monona, Oregon and Waunakee libraries share a platform (LibraryMarket) with a good feed, whose parser is written and tested (`parseLibraryMarket`), but the platform's stock `robots.txt` lets in only named search engines: each library would have to be asked. 608today is very broad (about half of it gym classes), but its terms say no part of it may be used or reproduced without written consent, so it would take asking 6AM City first.

## What people type

The "or say it" box is where the app finds out what it doesn't understand, so what's typed there can be collected. It is the only thing the app itself ever sends anywhere, and it is off until the collector is set up.

- **What is sent:** the words (200 characters at most), the phrases the app understood, whether it understood none, how many picks came back, and the time the person had. **What is kept with it:** the hour it arrived. **What is never sent or kept:** location, IP address, cookies, any identifier, the exact minute, and anything about taps on tiles.
- **When it is on,** the footer says so in plain words. A browser that asks not to be tracked (Global Privacy Control, or Do Not Track) sends nothing.
- **The collector** is `worker/say-log.js`, a Cloudflare Worker with one table. It accepts writes only from the site's own addresses, stops writing in a flood, and hands the rows over only to whoever holds the export token. Setting it up takes about ten minutes: `worker/README.md`. The site learns the collector's address from the `SAY_LOG_URL` repository variable at build time; deleting the variable turns logging off.
- **Reading it:** `npm run says` (with `SAY_EXPORT_URL` and `SAY_EXPORT_TOKEN` set) prints the share of typed requests the app understood none of, understood only in part, or answered with no picks; the phrases it is lost on; and the words it steps over, commonest first. Every phrase is read again with the parser as it is today, so a fix shows up as phrases "lost when typed, understood now".
- **Improving it:** the words it steps over are the vocabulary `src/core/intent.ts` is missing. Add them to the lexicon with a test in `tests/intent.test.ts`. The phrases are things strangers typed: never copy them into the repository or anywhere public. A test should use a phrase of your own that makes the same point.

## Widget API

`worker/widget.ts` is a second, separate Cloudflare Worker for iPhone Home Screen widgets. Two endpoints take `{ "lat", "lng" }` and answer with three picks from that point:

- `POST /date-night`: tonight's date night, asked as the app asks when someone chooses "A date" and the "Romantic" feel.
- `POST /local-today`: what's on today, asked as the app asks for the "Local today" tile (only events and markets, any time from now until midnight).

Both call the same `match()` over the same places, events, map tier, forecast and live conditions. A local-today pick links to `#/e/<id>`, which opens the card the map opens for that event (`keyEventFor` in `src/core/key.ts`), even when it isn't one of the day's key events; a shared link (`#/p/<id>`) opens the "A friend thought you'd like this" card, which also links to the event's source. Setting it up, the request and the answer are in `worker/README.md`.

What it does with a location:

- **Used for that one answer and nothing else.** It is rounded to two decimals (about half a mile) as it arrives, and only travel times are worked out from it.
- **Never stored, logged or sent on.** The Worker has no database and no logging, and shares nothing with the "say it" collector: nothing from it reaches the `says` table. The weather and alerts are asked for the city centre, so the location never reaches a weather service.
- **Never in a URL.** It goes in the request body only; the address carries nothing about the caller.
- **The rate limit** counts requests by IP address in memory for a minute, and keeps nothing.

## Counting visits

Visits and page views over time come from Cloudflare Web Analytics, set up on the domain with Cloudflare's automatic setup: Cloudflare adds its cookieless beacon to the page as it serves it, so there is nothing for it in this repository. Read the numbers in the Cloudflare dashboard under Web Analytics. The app is one page that never reloads, so a visit there is one page view; watch visits. The guide at `/things-to-do/` is a page of its own. Don't add a beacon snippet to the page as well, or visits are counted twice.

## The tagging review

How well loaded events are tagged is measured, and the measure may only go up.

- `tagging/golden.json` is the answer key: real listings, each labelled by hand with what it should come out as. A quarter are held out for judging.
- `npm run tagging` grades the tagger against the key (keep or drop, kind, indoors or out, kids, turn-up, and moods by precision and recall) and profiles the week's listings: coverage, how evenly the moods are spread, which moods no event carries, and what share of events each tile, companion and vibe can reach.
- `tagging/baseline.json` is the floor, and the answer-key items it was set on. `npm test` fails below it on those items, so new listings can't fail it until the floor is set again. `npm run tagging -- --compare main` grades the old rules and the new on the same listings: the fair before-and-after.
- `tagging/history.jsonl` keeps every recorded run.
- `tagging/PLAYBOOK.md` is the process: grow the key, find the biggest pattern in the misses, fix it, measure, write it up, open a pull request. A scheduled Claude Code session runs it weekly.

## Scheduled review (for a reviewing agent)

Some facts can only be settled by reading a place's own website: its real hours, whether it still exists. That work is meant to be done on a schedule by a reviewer (a person, or an agent with repo write access) and has its own file so the reviewer never edits the prose:

- **Queue:** `npm run review-queue -- --json` lists what's never been checked or is coming due, most overdue first.
- **Write:** one entry per place in `src/cities/madison/reviews.json`:

  ```json
  { "bradburys": { "checked": "2026-11-20", "source": "https://…/hours", "hours": "mo-fr 07:00-15:00; sa,su 08:00-15:00" } }
  ```

  Omit `hours` to confirm the existing ones; use `[{ "season": "04-15..10-20", "hours": "…" }]` for seasonal hours; set `"closed": true` if it's gone for good; `note` is free text for a human.

  `dates` is for days that differ, as the source gives them: `[{ "on": "2026-12-19..2027-01-10" }, { "on": "2026-12-24", "hours": "daily 10:00-15:00" }]`. No `hours` means closed. These are always taken as fact.

  `"unsure": true` is for a source that doesn't settle the weekly hours (it gives times but no days, say). What it does give is used, still shown as "usually", and the place stays in the queue. Only the place's own page or announcement settles hours, or a person who has checked: directories and listings disagree with each other too often.
- **Gate:** `npm test` must pass. An unknown id, a missing `https` source, a bad date or unparseable hours fails the build, so a bad review can't ship.
- **Effect:** a reviewed place shows firm hours ("Open until 9 pm") for 180 days, then drops back to "Usually" and re-enters the queue.

Anything outside this contract (rewriting a story or nudge, adding a place) should come as a pull request for a person to read.

## Adding a place

Copy an entry in `places.ts`. Write the **story** (why it's distinct) and the **nudge** (exactly what to do there): specific, opinionated, practical, never promotional. Write a **why** line for each mood the place is *for*: one sentence that could only be about this place, saying nothing the story and nudge don't. Mark moods with `!` for what the place is *for*, and `?` for what it only somewhat is (`lively?`: a bit upbeat, behind the places that are). Run `npm test`.

## Another city

Add `src/cities/<city>/` with a `City` (name, time zone, center), places and venues. Nothing in `src/core` knows about Madison.
