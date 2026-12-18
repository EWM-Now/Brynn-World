# Brynn.World

Brynn's streamer site with an admin panel where the Twitch and Discord API credentials are entered. Built on Node.js 20+ and Express, with no database: settings are kept in `settings.json` inside `DATA_DIR` (default `data/`), and only the server can read it.

![The planet](docs/preview-globe.png)

## Run it

```bash
npm install
cp .env.example .env      # then set ADMIN_PASSWORD and SESSION_SECRET
npm start                 # builds, then serves http://localhost:3000   admin: /admin
npm run dev               # rebuilds on save and restarts the server
```

`npm start` runs the build automatically (`prestart`), so hosts like Railway need no extra build step.

## Project layout

```
server/            Express backend
  index.js         routes, security headers, gzip, static files
  config.js        env vars (.env is loaded automatically)
  settings.js      load/validate/save settings.json, secret masking
  auth.js          admin login cookie + rate limiting
  cache.js         60-second API cache shared by all visitors
  twitch.js        Twitch Helix calls
  discord.js       Discord invite/widget/bot/webhook calls
  announcer.js     posts "I'm live!" to Discord once per stream
src/               browser code, bundled by esbuild into public/dist/
  world/           the 3D planet engine, shared by the homepage and the Planet Builder
    catalog.js     every style, terrain and building (also used by the server to check planets)
    engine.js      renderer, camera, lights, shadows, glow, clicking, auto quality
    terrain.js     seeded continents, oceans, mountains, trees, rocks, flowers
    planet.js      atmosphere, clouds, rings, moon
    sky.js         nebula, twinkling stars, shooting stars
    buildings.js   the buildings · props.js: rocket, crystals, flag, balloon, stardust…
  site/            homepage: panels.js (popups + Twitch/Discord data) and main.js
  build/main.js    the Planet Builder page
  admin/main.js    admin panel
  shared/dom.js    small DOM helpers
public/            static files: index.html, build/, admin/, css/, img/
build.mjs          esbuild config (minified, the 3D engine shared between pages)
```

## The homepage: a tiny planet

The homepage is a 3D planet built with Three.js (`src/world/`). Visitors drag to spin it, scroll or pinch to zoom, and click anything on it.

| On the planet | Click it to |
|---|---|
| 🎭 The Theatre | open the live Twitch stream (spotlights and a LIVE tag appear while Brynn is live) |
| 📚 The Library | browse past streams and top clips |
| 🏛️ Town Hall | see the Discord: member and online counts, online avatars, events, join button |
| 🕰️ Clock Tower | see the stream schedule (the clock shows the visitor's real time) |
| 🏡 Brynn's Cottage | read the About text |
| 📮 Post Office | find all of Brynn's links and socials |
| 🛍️ Merch Shop | browse merch products and the store link |
| ⛲ Town Square | zoom in on the town (the fountain splashes) |
| 🗼 Lighthouse · 🌾 Windmill · 🎈 Balloon · 🌙 Moon | flash the beam · whirl the blades · puff the burner · spin the moon |
| 🚀 🍄 💎 🌸 🌳 | Easter eggs: the rocket launches, mushrooms bounce, crystals glow, the flower flag flutters, trees wobble |
| ✨ floating stardust | collect it; a counter appears in the corner |

The bar at the bottom reaches the same places with a click or the keyboard. Browsers without WebGL get that bar as a plain menu instead of the planet. To move a building, change its `lat`/`lon` in `src/world/catalog.js`.

## The look ("Pocket Planets")

Every page shares one design kit, so a change in one place shows up everywhere:

- **Colours, shapes and buttons:** `public/css/base.css` (deep-space blue, cream outlines, yellow buttons with a chunky shadow). Old colour names still work and point at the new colours.
- **Icons:** `src/shared/icons.js`, a set of original line drawings (`icon('planet')`). The site uses these instead of emoji.
- **Fonts:** Bagel Fat One (titles), Grandstander (labels) and Figtree (reading text), served from `public/fonts/` with their open licences beside them. Nothing is loaded from Google.
- A single planet's own colours (Brynn's pink and purple glow, for example) come from its planet style, not from the kit.

## The planet

The planet is generated from a small config (style, a random seed, and checkboxes), so it costs nothing to download: continents, oceans, beaches, mountains, snowy poles, forests and flower meadows are all grown in the browser from noise. Every building gets a flat patch of land so it sits neatly on the ground. Shadows, soft glow and twinkling space are on by default; on slow devices the page quietly turns off glow, then lowers resolution, then turns off shadows to stay smooth.

Six styles: **Dreamy** (Brynn's pink, turquoise and yellow), **Earth**, **Candy**, **Frost**, **Lava** and **Alien**.

### Planet Builder (`/build/`)

![The Planet Builder](docs/preview-builder.png)

Anyone can make their own planet: name it, pick a style, reroll the land shapes, and check boxes for terrain (oceans, mountains, forests, meadows, snowy poles, deserts, clouds, rings, moon), buildings and extras. **Share my planet** copies a link with the whole planet in it (`/build/#style.seed.terrain.things.name`), so nothing is stored on the server. Friends who open the link see the planet and can remix it.

When the admin is signed in, the builder also shows **Use on Brynn.World**, which saves the planet as the homepage planet. The admin page's 🪐 Planet tab links there and can reset to the original.

To add something new to the builder, add it to the end of the lists in `src/world/catalog.js` (never in the middle: share links store the checkboxes by position) and give it a model in `buildings.js` or `props.js`.

## What the admin panel controls (`/admin`)

The gear button in the top-left corner of the site opens it. An Overview tab shows what is set up and what isn't.

| Section | Fields | What it powers on the site |
|---|---|---|
| Site | Name, tagline, about text, YouTube/TikTok/Instagram/X links | Hero, About section, social buttons |
| Twitch | Channel name, Client ID, Client Secret | Live badge, embedded player, viewers, follower count, past broadcasts, clips, stream schedule |
| Discord | Invite link, Server ID, Bot token (optional), Webhook URL (optional) | Member/online counts, online avatars, Discord scheduled events, automatic "I'm live!" posts |
| Merch | Store link, up to 24 products (name, price, image, link) | The Merch Shop popup |

Every integration has a **Test** button. Secrets (Twitch Client Secret, Discord bot token and webhook) are never sent back to the browser; the panel shows only their last 4 characters.

## Are APIs available? Yes, both are free.

**Twitch: Helix API** (dev.twitch.tv/docs/api)
- Register an app at dev.twitch.tv/console to get a Client ID and Secret. The server uses an *app access token* (client-credentials), so Brynn never has to log in through the site.
- Used here: `users`, `streams` (live/title/game/viewers), `channels/followers` (total count), `videos` (VODs), `clips`, `schedule`.
- The embedded player (`player.twitch.tv`) needs no key; it only needs the site's domain as `parent`, which the page adds automatically.
- To get notified the moment a stream starts instead of polling, there's EventSub (`stream.online` webhooks). It's a good upgrade once the site is on a public HTTPS domain.

**Discord: REST API** (discord.com/developers/docs)
- **No key needed:** the invite lookup (`/invites/{code}?with_counts=true`) gives member and online counts; the Server Widget (`/guilds/{id}/widget.json`) gives an online-member sample once it's turned on in Server Settings → Widget.
- **Bot token (optional):** exact counts, server icon, and the server's scheduled events. The bot needs no permissions; it only has to be in the server.
- **Webhook (optional):** the server checks Twitch every 2 minutes and posts the go-live message to a Discord channel, once per stream.

## Deploying

This runs on any Node host (Render, Railway, Fly.io, a VPS). Set `ADMIN_PASSWORD` and `SESSION_SECRET` as environment variables and serve it over HTTPS. Put settings on a persistent disk so they survive redeploys: on Railway, attach a volume at `/data` and set `DATA_DIR=/data`. `GET /healthz` returns `ok` for health checks.

**Backups and storage:** the admin page's 🛟 Backup tab shows whether settings are on a volume (Railway sets `RAILWAY_VOLUME_MOUNT_PATH`), whether the database connects, and has *Download backup* / *Restore* buttons. Backups leave out keys, tokens and webhooks.

**Database (for the multi-planet universe, see `docs/UNIVERSE_PLAN.md`):** set `DATABASE_URL` to a PostgreSQL connection string. On start the server applies new migrations from `migrations/` (numbered `.up.sql` files with matching `.down.sql` undo files; `npm run migrate`, `migrate:down`, `migrate:status`), then copies Brynn.World from `settings.json` into the database as the planet `brynn`, and again after every admin save. Keys, tokens and webhooks are not copied. The homepage reads Brynn.World from the database copy whenever that copy is up to date, and otherwise from `settings.json` (set `PLANET_SOURCE=file` to always use the file). If the database is missing or down, Brynn.World carries on from `settings.json`.

**Accounts (`/account`, needs the database):** visitors sign in with Twitch, Discord, or email + password, and confirm they're 13 or older. Twitch sign-in reuses the Twitch app keys from the admin page; Discord sign-in needs its own Client ID/Secret (admin → Accounts). Each provider's developer console must list the return address shown on the Accounts tab (`https://<site>/auth/twitch/callback`, `/auth/discord/callback`). Set `PUBLIC_URL` to force that base address. Only the basic identity is requested; Twitch/Discord tokens are used once and thrown away. Passwords are stored as scrypt hashes, sessions as SHA-256 hashes of a random cookie token (30 days, HttpOnly, SameSite=Lax). The first time the Twitch account named in the admin page signs in, it's connected to the account that owns Brynn.World.

**Building panels (`src/panels/`):** each kind of building opens a panel module (`theatre`, `library`, `community`, `events`, `home`, `links`, `market`); `registry.js` maps building types to panels. A module's `create(ctx)` builds its section from the planet's data and gets `update(data)` whenever Twitch/Discord data arrives (plus `open`/`close`, e.g. the stream player). Modules are separate files loaded only for the buildings a planet has. A renamed building shows its own name as the panel title.

**Making a planet (`/create`):** a 4-step wizard (name + address, style, land & buildings, links + publish) that reuses the Planet Builder's controls (`src/build/controls.js`). Anyone can design; publishing needs an account. `server/create.js` checks the address (`GET /api/studio/check-slug`), reserved and blocked words, one personal planet per citizen, and makes the planet, its owner membership, settings, public Twitch/Discord links and buildings in one transaction (`POST /api/studio`). Admin → Accounts can pause new planets.

**Owners and editors:** a planet's team lives in `planet_members`. `/studio/brynn` is the admin page for Brynn's signed-in account (owner) and any editors she adds on the Team tab; `/admin` with the admin password still works and counts as the owner. Editors can change the site text, links, merch and planet; keys, sign-in settings, backups and the team are owner-only (checked on the server, see `server/roles.js`). Team and settings changes are written to `audit_log`.

**Planet Studio (`/studio/<planet>`):** where owners and editors change a planet after it's made (Brynn.World keeps its admin page). Tabs for the look, the buildings (rename, move between the preset spots in `PLOTS` in `catalog.js`, turn, add, take away; big buildings need a ★ spot), about & links, the shop, and settings (who can visit, the team). Every change is autosaved as a private draft in `planets.draft` (migration `003_drafts`); visitors keep seeing the published planet until someone presses Publish. `/p/<planet>?preview` shows the draft to the team only. Publishing copies the draft into the planet's settings, public Twitch/Discord links and buildings in one transaction; removed buildings are switched off, never deleted. Owners can hide a planet (private = a 404 for everyone else) straight away. All checks are repeated on the server (`server/studio.js`, shared rules in `server/validate.js`) and publishes, discards and visibility changes go to `audit_log`.

**Mission Control (`/mission-control`):** the staff page. Staff are accounts with `users.is_platform_admin` (Brynn's account) or anyone signed in with the admin password. Tabs: reports (visitors send them with the 🚩 Report button on other people's planets: no sign-in needed, 5 an hour per visitor, only a one-way hash of their address is kept), planets (take one down in one click: visitors get a 404, its team can't edit it, its open reports close; put it back any time), citizens (pause: signed out everywhere and can't sign in; optionally their planets too; emails are never shown), reserved names (on top of the built-in ones in `server/create.js` and `server/accounts.js`), and the activity log (`audit_log`). Brynn.World and staff accounts can't be taken down from here. Nothing is deleted. Code: `server/mission.js`, `server/reserved.js`, migration `004_moderation`.

**Workshop basics (Personalization P1):** in the Studio, Undo / Redo (buttons, or Ctrl+Z / Ctrl+Shift+Z outside text boxes) step back through changes in the browser; typing in one box counts as one step. Buildings turn in 15° steps. The ✥ move button shows glowing spots on the planet: tap one, or drag the building onto one (yellow = free, pink = where it is now, grey = taken or too small). Spots are still the preset `PLOTS` in `catalog.js` (38 now) and the server still checks every one. Each publish keeps a copy in `planet_versions` (migration `006_versions`); the Settings tab lists the last 30 publishes and up to 10 named layouts. Loading one only puts it in the draft (checked again with today's rules), never straight to live. Publish copies are never deleted; named layouts can be.

**Planet themes (Personalization P2):** every style is a theme preset: its colours in `src/world/palettes.js`, and what grows and stands on it in `src/world/themes.js` (tree shapes and how often each grows, scattered props like lanterns or shells, and how high the sea sits). P2 added four themes with their own trees and props: Cherry Blossom (blossom trees, stone lanterns), Autumn Hollow (tall amber trees, pumpkins, leaf piles), Desert Frontier (cactuses, flat-top trees, red rock towers) and Oceanic (a higher sea, palm islands, shells, coral). The first 11 styles are marked "classic" and grow exactly what they grew before, so no existing planet changed. To add a theme: a palette, a `THEMES` entry, and a line at the end of `STYLES` in `catalog.js`; new tree shapes go in `CROWNS` and new props in `PROP_KINDS` in `terrain.js`.

**Sky, water and weather (Personalization P3):** each planet can choose a time of day (day, sunset, night), weather (snow, rain, petals, leaves, fireflies), cloud amount, 1–3 moons, and colours for space, water and rings, on the Studio's Look tab or in the Planet Builder. The choices are listed in `LOOK` in `catalog.js` (only add options to the end of a list: share links store them by position, after a comma) and stored as `world.look`, which is left out entirely while everything is the usual, so planets made before P3 are stored and drawn exactly as before. Colours are in `palettes.js` (`lookPalette`), weather in `src/world/weather.js`, lighting in `setTime` in `engine.js`. Ambient sound is not in yet (it needs a volume control, and browsers only allow sound after a tap).

**Building looks (Personalization P4):** on the Studio's Buildings tab, the brush button under each building opens its look: a style (Classic, Storybook with round roofs and domes, Starlight with tall spires, glowing trims and stars), a colour set, and a painted name sign out front. What a building does (its panel, its spot) never changes with its look. The choices are in `BUILDING_LOOK` in `catalog.js`; a building's `look` is left out while it's the usual one, so buildings made before P4 are stored and drawn exactly as before. Published looks are kept in the `look` column of `buildings` (migration 007, which only adds that column). The shapes are in `src/world/buildings.js` (`looksOf`, `gable`, `peak`, `nameSign`). Only real buildings have looks, not the floating extras, and Brynn's own planet isn't affected.

**Decorations (Personalization P5):** on the Studio's Decor tab an owner picks a kind (trees, bushes, flower gardens, lamps, benches, stepping stones, fences, boulders, crystals, mushrooms, lanterns) and taps the planet to place it; the eraser takes one away, and Undo works. Decorations only go on land, not on top of a building, and not on top of each other. They're stored in the planet's look as `world.decor` (a list of `{ k, lat, lon, r }`), left out while empty, so no database change was needed; `normalizeDecor` in `catalog.js` cleans the list on the server (known kinds only, at most `MAX_DECOR` = 120). The models are in `src/world/decor.js`; each kind is drawn with instancing (one draw call per colour of each kind), and the Studio redraws only the decorations when one is added (`world.setDecor`). Kinds are stored by id: never rename or reuse one.

**Planet identity (Personalization P6):** on the Studio's About tab, under "Planet identity": the planet's icon is drawn from the planet itself (its style's colours, water and ring choices, land shapes from its seed, rings, moon) by `src/world/icon.js`, plus an optional symbol (`MARKS` in `catalog.js`). The icon is the browser-tab icon on the planet's page and in the Studio, and shows next to each planet on the account page. The welcome message (up to 140 characters, checked for blocked words on the server) greets visitors in a card on arrival, and the arrival spot makes the opening fly-in end facing one of the planet's standing buildings. All three are stored in the planet's look as `world.identity`, left out while unset, so no database change was needed; an arrival spot that isn't one of the planet's standing buildings is dropped on save. The raw colour lists moved to `src/world/colours.js` (no 3D code) so the icon can be drawn on pages without the 3D engine. Cover images wait for upload moderation.

**Planet portraits (Phase 2, step 2):** `planetPortrait(world, { size, buildings })` in `src/world/portrait.js` draws any planet as a small flat picture on a 2D canvas, from the same land maths as the 3D planet (`src/world/shape.js`, shared with `terrain.js`), so the portrait shows the planet's real continents and seas. It adds lighting, time of day, clouds, rings, moons, building lights and the owner's symbol. It needs no 3D engine and takes about 1 ms at 64 px, so the universe map can show many planets. The planet icon (`icon.js`) is now a small portrait. Portraits show in Mission Control's planet list (staff) and on the account page.

**Discovery and visit counts (Phase 2, step 3):** `server/universe.js` serves the lists the universe map will use: `GET /api/universe/planets?list=featured|new|trending|random|all` with optional `galaxy`, `interest` and `q` (name search), plus `GET /api/universe/galaxies`. Lists only ever include published, public planets and are cached for 30 seconds. Each planet page sends one anonymous "someone visited" ping a few seconds after it opens. The server counts each visitor once a day using a scrambled code kept only in memory, and saves nothing but daily totals per planet (`planet_visit_days`). Trending is the last 7 days of visits, and owners see that number in Studio → Settings.

**The universe map (Phase 2, step 4):** `/universe` (code in `src/universe/`) shows every galaxy as a swirl with a few of its planets orbiting it. Click one to fly in and see its planets, then click a planet for its card and "🚀 Travel there", which plays a short warp and opens the planet. `/universe/list` shows the same planets as cards, with Featured, Trending, New, Random and All, galaxy and interest filters, and search. "🎲 Surprise me" warps to a random planet. Every planet page has an "Explore the universe" button that leads back. It's all ordinary links and buttons drawn without 3D, so it's quick on phones and works with a keyboard. People whose device asks for less motion get no zooming or warp.

**Galaxies and interests:** every planet can be in one galaxy (a neighbourhood of the universe) and pick up to 5 interests. Owners choose both on the Studio's About tab; visitors see them in the planet's Cottage. Staff add and edit galaxies on Mission Control's Galaxies tab, and on the Planets tab can ★ feature a planet or move it into any galaxy, including *official* ones that owners can't pick themselves. The interest list lives in `src/shared/interests.js` (add to the end, never reuse an id). Code: `server/galaxies.js`, migration `005_discovery`.

**Terms, Privacy and your data:** `/terms` and `/privacy` (templates in `server/legal/`, filled in with the contact email from Admin → Accounts → Terms & Privacy; change `LEGAL_UPDATED` in `server/index.js` when the wording changes). The account page has "Download my data" (`GET /api/me/export`: profile, sign-ins, sessions, planets, reports and activity, no password hashes or tokens) and "Delete my account" (`POST /api/me/delete`: type your username, plus your password if you have one; deletes the account, sign-ins, sessions, memberships and the personal planets it owns; reports and the activity log keep the event without the name). Brynn's account and owners of official planets can't be deleted there. Sign-up and publishing say that people agree to the Terms. The pages are a plain-language starting point: have them checked by someone who knows the law where you operate.

**Buildings:** `THINGS` in `src/world/catalog.js` are the building *types* (model, emoji, ground needed, usual spot). Each planet has its own *list* of buildings, `{ id, type, name, lat, lon, rotation }`, served with the planet as `buildings` (from the `buildings` table, active and public rows, in `sort` order). Planets without a list (the Planet Builder, share links, the `settings.json` fallback) get one from their checkboxes via `buildingsFromWorld`. Every list goes through `normalizeBuildings` (known types only, positions clamped, at most 64). To add a building type: add it to the end of `THINGS` and give it a model in `buildings.js` or `props.js`.

**Display settings:** glow, shadows, floating labels and extra sharpness are off by default because one of them made the planet flash on real phones and computers. For testing, add `?glow`, `?shadow`, `?labels` or `?hd` to the address to switch one back on; `?nosky`/`?nowater` turn those off, `?lite` turns everything optional off, and `?debug` shows a small info box. The bottom bar of places only appears when the device can't show the 3D planet.

**Planet addresses:** every planet is at `/p/<slug>` (data at `/api/planets/<slug>`, feeds at `/api/planets/<slug>/twitch` and `/discord`). Only published, public planets are shown; anything else is a 404 with a friendly page. The homepage `/` shows the planet the domain belongs to: `brynn.online` and `www.brynn.online` are written into the code as Brynn.World, other verified domains come from the `planet_domains` table, and any other address shows Brynn.World until the universe has its own homepage. The old `/api/public/*` endpoints still work.

**Staging:** the `staging` branch is meant for a separate Railway environment, so changes can be tried at a test address before they reach `main` and brynn.online.
