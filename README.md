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
  shared/dom.js    small DOM helpers used by both pages
  site/            homepage: panels.js (popups + data) and world/ (the 3D planet)
  admin/main.js    admin panel
public/            static files: index.html, admin/index.html, css/
build.mjs          esbuild config (minified bundles, Three.js included)
```

## The homepage: a tiny planet

The homepage is a 3D planet built with Three.js (`src/site/world/`). Visitors drag to spin it, scroll or pinch to zoom, and click anything on it.

| On the planet | Click it to |
|---|---|
| 🎭 The Theatre | open the live Twitch stream (spotlights and a LIVE tag appear while Brynn is live) |
| 📚 The Library | browse past streams and top clips |
| 🏛️ Town Hall | see the Discord: member and online counts, online avatars, events, join button |
| 🕰️ Clock Tower | see the stream schedule (the clock shows the visitor's real time) |
| 🏡 Brynn's Cottage | read the About text |
| 📮 Post Office | find all of Brynn's links and socials |
| 🛍️ Merch Shop | browse merch products and the store link |
| 🏡 The Town | zoom in on the town |
| 🚀 🍄 💎 🌸 ⛲ 🌳 | Easter eggs: the rocket launches, mushrooms bounce, crystals glow, the flower flag flutters, the fountain splashes |
| ✨ floating stardust | collect it; a counter appears in the corner |

The bar at the bottom reaches the same places with a click or the keyboard. Browsers without WebGL get that bar as a plain menu instead of the planet. To move a building, change its `lat`/`lon` in `src/site/world/buildings.js`.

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
