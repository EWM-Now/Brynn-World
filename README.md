# Brynn.World

Brynn's streamer site with an admin panel where the Twitch and Discord API credentials are entered. Built on Node.js and Express, with no database: settings are kept in `data/settings.json`, which is readable only by the server.

## Run it

```bash
npm install
cp .env.example .env      # then set ADMIN_PASSWORD and SESSION_SECRET
npm start                 # http://localhost:3000   admin: http://localhost:3000/admin
```

## The homepage: a tiny planet

The homepage is a 3D planet built with Three.js (`public/world.js`). Visitors drag to spin it, scroll or pinch to zoom, and click anything on it.

| On the planet | Click it to |
|---|---|
| 🎭 The Theatre | open the live Twitch stream (spotlights and a LIVE tag appear while Brynn is live) |
| 📚 The Library | browse past streams and top clips |
| 🏛️ Town Hall | see the Discord: member and online counts, online avatars, events, join button |
| 🕰️ Clock Tower | see the stream schedule (the clock shows the visitor's real time) |
| 🏡 Brynn's Cottage | read the About text |
| 📮 Post Office | find all of Brynn's links and socials |
| 🏡 The Town | zoom in on the town |
| 🚀 🍄 💎 🚩 ⛲ 🌳 | Easter eggs: the rocket launches, mushrooms bounce, crystals glow, the flag waves, the fountain splashes |
| ✨ floating stardust | collect it; a counter appears in the corner |

The bar at the bottom reaches the same places with a click or the keyboard. Browsers without WebGL get that bar as a plain menu instead of the planet. To move a building, change its `lat`/`lon` in `world.js`.

## What the admin panel controls (`/admin`)

| Section | Fields | What it powers on the site |
|---|---|---|
| Site | Name, tagline, about text, YouTube/TikTok/Instagram/X links | Hero, About section, social buttons |
| Twitch | Channel name, Client ID, Client Secret | Live badge, embedded player, viewers, follower count, past broadcasts, clips, stream schedule |
| Discord | Invite link, Server ID, Bot token (optional), Webhook URL (optional) | Member/online counts, online avatars, Discord scheduled events, automatic "I'm live!" posts |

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

This runs on any Node host (Render, Railway, Fly.io, a VPS). Set `ADMIN_PASSWORD` and `SESSION_SECRET` as environment variables, serve it over HTTPS, and point `brynn.world` at the host. Keep `data/` on a persistent disk so saved settings survive redeploys.
