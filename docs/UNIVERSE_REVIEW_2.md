# Brynn.World → The Universe: Review after Phase 1, and the Phase 2 plan

*Written 15 December 2026, after Phase 1 (steps 0–11) shipped. The first assessment and the Phase 1 plan are in [UNIVERSE_PLAN.md](UNIVERSE_PLAN.md). Status: step 0 checked and step 1 built (interests + galaxies). The rest is still a plan.*

**Key:** ✅ **Exists**: built and reusable as-is · 🔧 **Modify**: exists but needs generalizing · 🆕 **New**: build from scratch

---

## 1. The architecture today

One Node/Express server on Railway, one Postgres database, one persistent volume.

| Layer | What's there now |
|---|---|
| Server | Express (ES modules), about 2,700 lines across `server/*.js`: public planet API, accounts, sign-in with Twitch/Discord, roles, planet creation, Planet Studio, Mission Control, legal pages. Security headers + CSP, same-site checks on every change, JSON-only writes, rate limits. |
| Database | Postgres, 4 reversible migrations: users, profiles, auth identities, sessions, planets (with drafts, visibility, suspension), planet members, planet domains, planet settings, building types, buildings, integrations, assets (unused yet), reports, audit log, reserved names. |
| Brynn.World | Official planet `brynn`. **`settings.json` on the volume is still its source of truth**; the database copy is synced on start and after every admin save, and the homepage reads the database when the copy is known to be current (with the file as automatic fallback). |
| Other planets | Live only in the database. Made at `/create`, edited in `/studio/<slug>` (draft → preview → publish), shown at `/p/<slug>`. |
| 3D | Three.js engine renders any planet from `{ world, buildings }`: 11 styles, terrain switches, 16 building/extra types placed on 23 preset plots. Steady-by-default settings (no glow/shadows/labels) after the flashing fixes; no-3D fallback menu. |
| Front end | esbuild bundles per page (site, build, create, studio, account, admin, mission) with shared chunks; panels are lazy-loaded per building type. |
| Accounts | Global citizen accounts: email + password, Twitch, Discord. 13+ confirmation. Database sessions (hashed tokens). Download-my-data and delete-my-account. |
| Moderation | 🚩 reports, take planets down, pause citizens, reserved names, activity log (Mission Control). |
| Not yet live | Twitch/Discord sign-in keys (on hold), contact email on the legal pages, apex `brynn.online` forwarding. |

**Stardust today:** a counter inside the 3D page. Collecting the floating ✨ adds to a number in the visitor's browser that disappears when they leave. Nothing is stored and nothing is checked by the server. That's fine for a toy, and it's why it must be rebuilt (not extended) for a real economy.

---

## 2. What can be reused

| Component | Status | Notes for what's next |
|---|---|---|
| Global accounts, sessions, profiles | ✅ | Every Phase 2 feature (favorites, passport, friends, guestbook) hangs off `users`/`profiles`. `profiles.interests` and `profiles.bio` already exist, unused. |
| Roles (`planet_members`, `onPlanet`, `requireFlagship`) | ✅ | Same checks protect guestbook moderation and planet settings. |
| Visibility (`public` / `private`) | 🔧 | The column already allows `friends`; it needs friendships to mean anything. |
| Planet data + public API (`/api/planets/:slug`) | ✅ | Discovery lists reuse the same "published + public + not suspended" rule. |
| 3D engine | ✅ for one planet · 🔧 for many | Great for the planet you're on. The universe map must **not** build 3D planets for every card: it needs a cheap 2D "portrait" of each planet drawn from its style palette and seed. |
| Palettes + catalog (`STYLES`, `THINGS`, `PLOTS`) | ✅ | Portraits, passport stamps and galaxy colors come straight from the palettes. |
| Panels registry (`src/panels`) | ✅ | New building types (Guestbook, Observatory, Spaceport) are new modules + a registry line. |
| Planet Studio | ✅ | Gets a few new settings (interests, guestbook on/off/approval, which galaxy). |
| Reports / Mission Control / audit log | 🔧 | Reports need new target types (guestbook entries, profiles), and Mission Control a queue for them. |
| Rate limits, origin checks, blocked-word filter | ✅ / 🔧 | Rate limits live in memory: fine on one server, must move to Postgres (or Redis) before running two. |
| Twitch feed (`server/twitch.js`) | 🔧 | "Who's live now" needs a batched lookup (up to 100 channels per Twitch call) with a short cache, instead of one call per planet. |
| `assets` table | 🔧 | Designed for uploads; still unused. Not needed for Phase 2 (portraits are drawn, not uploaded). |
| Stardust counter | 🆕 later | Rebuilt server-side in Phase 3 (see §8, "Looking ahead"). |

---

## 3. What has to change for the universe (Phase 2's part of it)

1. **A home for the universe.** Today every address that isn't a known planet domain shows Brynn.World. The universe needs its own front door (the universe map), served on its own domain; `brynn.online` keeps showing Brynn's planet.
2. **Discovery needs data the planets don't have yet:** interests/tags, a galaxy, visit counts, favorite counts, "featured" flags, and whether the owner is live.
3. **Relationships between citizens and planets:** favorites, follows, friendships, blocks, and visit history (for the passport).
4. **The first citizen-to-citizen content: guestbooks.** This is the first place one person's words appear on someone else's planet, so blocking, filtering, approval and reporting must ship *with* it, not after.
5. **"Friends-only" planets** become real once friendships exist; every planet read (page, feeds, preview, discovery) must use one shared access check.
6. **Travel:** moving between planets becomes an experience (a short warp transition), and the planet page gets a way back to the map.

---

## 4. Proposed database additions (Phase 2)

All additive, in reversible migrations like 001–004. Nothing existing is renamed or removed.

```
galaxies            id, slug, name, description, theme (palette id), sort, is_official, created_at
                    -- staff-curated at first: "Streamers", "Art & Making", "Gaming", "Music", "Cozy Corners", …
planets             + galaxy_id (nullable), + interests text[], + featured_at, + guestbook_mode ('off'|'approval'|'open')
                    + visits_7d int, + favorites_count int  (cached counters, refreshed by a background job)
interests           id (slug), label, emoji            -- a fixed list, so search and matching stay clean
planet_visit_days   planet_id, day, visits             -- anonymous totals only (deduped per visitor per day, nothing stored per visitor)
passport_visits     user_id, planet_id, first_at, last_at, visits   -- signed-in citizens only; private to them
passport_stamps     user_id, stamp_id, earned_at        -- "first visit to an official planet", "visited 10 planets", …
favorites           user_id, planet_id, created_at      -- unique pair
follows             follower_id, followee_id, created_at
friendships         requester_id, addressee_id, status ('pending'|'accepted'|'declined'), created_at, responded_at
blocks              blocker_id, blocked_id, created_at  -- hides each from the other everywhere
guestbook_entries   id, planet_id, author_id, body (≤ 280 chars), status ('pending'|'shown'|'hidden'), created_at
notifications       id, user_id, kind, data jsonb, created_at, read_at   -- in-app only
profiles            + friends_visibility ('everyone'|'friends'|'nobody'), + passport_visibility ('friends'|'nobody')
reports             target_type gains 'guestbook' and 'profile' (already allowed: 'profile')
```

Indexes: trigram index on planet name/slug for search; `(planet_id, day)` on visit days; `(user_id)` on every relationship table; `(planet_id, status, created_at)` on guestbook entries.

**Privacy rules baked into the design:**
- Owners see **how many** visitors, never **who**.
- Passports are private unless the citizen opts in.
- Anonymous visitors are counted without storing anything about them.

---

## 5. Routing and domains

| Address | What it shows | Status |
|---|---|---|
| `www.brynn.online`, `brynn.online` | Brynn.World, hard-wired in code (unchanged) | ✅ |
| `/p/<slug>` | any planet (now with a "🚀 Back to the universe" button) | 🔧 |
| `/studio/<slug>`, `/create`, `/account`, `/mission-control`, `/terms`, `/privacy` | as today | ✅ |
| `/universe` (and the universe domain's `/`) | the universe map: galaxies, featured, live now, new, random | 🆕 |
| `/universe/g/<galaxy>` | one galaxy's planets (`/universe/open`: planets in no galaxy; `/universe/list`: the list view) | 🆕 |
| `/u/<username>` | a citizen's public card: display name, picture, planets, public stamps (nothing private) | 🆕 |
| `/passport` | your Cosmic Passport (signed in) | 🆕 |
| `/friends` | requests, friends, blocked | 🆕 |
| `/api/universe/*` | discovery lists and search (public, cached 30–60 s) | 🆕 |
| `/api/me/*` | favorites, follows, friends, blocks, passport, notifications | 🆕 |

**Universe domain:** still to be decided (the first plan's open question #1). Until there is one, the universe lives at `/universe` on the existing addresses, and Brynn's homepage gets a small "🌌 Explore the universe" link. When a domain is chosen, `planetForHost` sends that domain's `/` to the universe map, and nothing about `brynn.online` changes.

---

## 6. Planet and building components (what Phase 2 adds)

- **Planet portrait** (🆕, `src/world/portrait.js`): a small 2D canvas drawing of any planet from its style palette, seed and buildings: a lit sphere, land blobs, rings/moon if on. It costs about 1 ms per planet and needs no WebGL, so the map can show hundreds of planets; only the planet you fly to is built in 3D.
- **Universe map** (🆕, `src/universe/`): a lightweight 2D/2.5D star map (canvas plus DOM for accessibility).
  - Galaxies are glowing clusters, and planets are portraits orbiting inside them.
  - Pan and zoom, keyboard navigation, and a plain list view for screen readers, reduced motion and low-power devices.
- **Travel transition** (🆕): a short warp effect between the map and a planet (skipped with reduced motion). Same page-load as today underneath, so it can't break planet pages.
- **New building types** (🆕, each = catalog entry + model + panel module, exactly the Phase 1 pattern):
  - **Guestbook** (signing and reading, with owner moderation)
  - **Observatory** (this planet's favorites and neighbors)
  - **Spaceport** (a travel menu: back to the universe, a random planet, friends' planets)
- **Owner settings in the Studio** (🔧): interests (pick up to 5), galaxy (pick one), guestbook mode.

---

## 7. Security, scalability and performance

**Security and safety (must ship with the features, not after):**
- Every new write: signed-in, same-site, JSON, server-checked ownership, rate-limited per account *and* per address, audit-logged.
- **Guestbook:**
  - Signed-in citizens only, and only accounts older than 24 hours.
  - 280 characters, plain text only (no links at first), blocked-word filter.
  - **Owner approval on by default**; owners can hide entries, delete them or turn the guestbook off.
  - Anyone can report an entry. Blocked people can't sign or see.
- **Friends:** requests are rate-limited; a decline is silent. Blocking removes friendship and follows and hides each person from the other. There are **no private messages in Phase 2**: direct messaging waits for Phase 4 with age-appropriate safeguards.
- **Privacy:** visit history, friends lists and passports are private by default; public pages never show who visited or anything a citizen hasn't chosen to show.
- **Discovery:** only published, public, unsuspended planets; staff can un-feature or take a planet down from Mission Control (gains "feature", "move galaxy" and a guestbook queue).

**Scalability:**
- One server is fine for now. Before running two, move the in-memory pieces (rate limits, caches, the Twitch live cache) into Postgres or Redis.
- Visit counting writes one row per planet per day (counts are added up in memory and written every minute), not one row per page view.
- Cached counters (`visits_7d`, `favorites_count`) keep discovery queries cheap.

**Performance:**
- Discovery API responses are small (no building lists) and cached 30–60 s.
- The map draws portraits in 2D, loads more as you pan, and never builds more than one 3D planet at a time.
- Planet pages stay exactly as fast as now: the "Back to universe" button and the transition are tiny.

---

## 8. Prioritized Phase 2 plan

Each step ships on its own; Brynn.World stays live and unchanged after every step.

| # | Step | Type | Done when |
|---|---|---|---|
| 0 | **Housekeeping from Phase 1**: contact email on the legal pages, legal review, decide on Twitch sign-in keys, apex `brynn.online` forwarding, confirm the Railway staging environment | 🔧 | The pages show a contact address; staging deploys from the `staging` branch |
| 1 | ✅ **Planet details for discovery**: interests list, galaxies table (staff-curated), Studio pickers, Mission Control "feature" + "galaxy" controls. *Built: interests are a fixed list in code (`src/shared/interests.js`, up to 5, stored as `planets.interests`) instead of a table, so there's nothing to keep in sync; migration `005_discovery`.* | 🆕/🔧 | Owners pick interests/galaxy; staff can feature a planet |
| 2 | ✅ **Planet portraits**: a 2D drawing of any planet from its look. *Built: `src/world/portrait.js` samples the planet's real land and sea from the same maths as the 3D planet (moved into `src/world/shape.js`, no 3D code), lit like a ball, with time of day, clouds, rings, moons, building lights and the owner's symbol. About 1.1 ms at 64 px, 1.9 ms at 128 px. Shown in Mission Control's planet list, on the account page and as each planet's tab icon.* | 🆕 | Every planet has a recognizable portrait drawn in ~1 ms |
| 3 | ✅ **Discovery API + search**: featured, new, trending (7-day visits), random, by interest, by galaxy, name search; anonymous visit counting. *Built: `server/universe.js`, `GET /api/universe/planets?list=featured|new|trending|random|all&galaxy=&interest=&q=` (max 48 a page) and `GET /api/universe/galaxies`, cached 30 s and timed with a `Server-Timing` header (under 1 ms of database time locally). Only published, public planets; official planets appear only in Featured or their galaxy. Each card carries the planet's look (no welcome text or decorations) and building spots so the portrait can be drawn. Visits: the planet page sends one ping after 4 s; the server keeps a scrambled code (made from the day, planet, IP and browser with a server secret) in memory just long enough to count each visitor once a day, then stores only per-day totals (`planet_visit_days`, migration `008_visits`). Trending uses `planets.visits_7d`, refreshed every 10 minutes. Owners see their 7-day count in Studio → Settings.* | 🆕 | Lists are fast (< 50 ms server time) and only show public planets |
| 4 | ✅ **The universe map** at `/universe` (+ list view), "Explore the universe" link on planets, warp transition. *Built: `src/universe/` (one page, no 3D: plain links and buttons over a 2D star canvas, planets drawn with `planetPortrait`). `/universe` shows each galaxy with planets as a turning swirl with a peek at up to 5 of them, plus "Open space" for planets in no galaxy (`GET /api/universe/galaxies` now carries those peeks; `?open=1` on the planets list). `/universe/g/<slug>` and `/universe/open` lay up to 48 planets out like sunflower seeds, sized from the real gaps so nothing overlaps on any screen; a planet opens a card with "Travel there". `/universe/list` has Featured/Trending/New/Random/All, galaxy and interest filters, search and "Show more". Moving between views zooms; travelling plays a 0.75 s star-streak warp, and the planet page fades the flash out with CSS (`#warp` in the address, so it's there from the first frame). Reduced motion: no zooms, no warp, no twinkle. Planets get a "🌌 Explore the universe" button (bottom corner on phones) that leads back to the galaxy you came from. The lists' cache is cleared whenever a planet is published, hidden, taken down, featured, moved or deleted.* | 🆕 | Anyone can wander from galaxy to planet and back, on phone and desktop, with reduced motion respected |
| 5 | **Live now**: batched Twitch lookup for planets with a channel, 60 s cache | 🔧 | Live planets glow on the map and appear in "Live now" (needs the Twitch app keys) |
| 6 | **Favorites + follows** and the citizen card `/u/<username>` | 🆕 | ⭐ a planet, follow its owner, see your favorites on the map |
| 7 | **Cosmic Passport**: private visit history, first stamps, `/passport` page | 🆕 | Visiting planets fills your passport; nobody else can see it unless you allow it |
| 8 | **Friends + blocking**, then "friends-only" planet visibility | 🆕/🔧 | Request/accept/decline/remove/block work; friends-only planets show to friends only (tested on every read path) |
| 9 | **Guestbooks** (building + Studio moderation + reports + Mission Control queue) | 🆕 | A friend signs, the owner approves, a stranger can't spam, a report reaches staff |
| 10 | **Notifications** (in-app): friend requests, guestbook entries waiting, favorites milestones | 🆕 | A bell shows new things; nothing is emailed |

**Looking ahead (not in Phase 2, but shaping it):**
- **Phase 3, the economy:** an append-only `currency_transactions` ledger (balance = sum, never a counter that can be edited).
  - Every reward has a unique claim key (person + source + period), so it can't be claimed twice.
  - Collectibles come from tokens the server issues and checks.
  - XP is a separate ledger. Inventory changes happen only through server transactions.
  - Today's floating ✨ becomes the first server-checked reward.
- **Phase 4:** multiplayer presence, messaging, gifting, shared solar systems.
- **Phase 5:** moons, galaxies made by users, advanced editing, premium.

---

## 9. Risks to the existing Brynn.World

| Risk | Impact | Mitigation |
|---|---|---|
| Universe domain routing sends `brynn.online` somewhere else | Her site "disappears" | `brynn.online` stays hard-wired to `brynn` in code (as today); tested before every release |
| Friends-only access check misses a read path (feeds, preview, discovery) | A private planet leaks | One shared `canView(viewer, planet)` used by every read; a test for each path |
| Guestbook abuse on Brynn's planet (it's the most visited) | Harassment on the flagship | Approval-by-default; Brynn's guestbook stays **off** until she turns it on |
| Visit counting slows the homepage | Slower Brynn.World | Counted in memory, written once a minute, never on the page's critical path |
| Map/transition code breaks planet pages | Broken site | The map is a separate page/bundle; planet pages only gain a link |
| Discovery shows Brynn's planet in ways she doesn't want | Unwanted exposure | Official planets are placed and featured by staff only |
| `settings.json` still being Brynn's source of truth | Two places to keep in step | Keep the sync (it's tested); move Brynn fully to the database only once the admin page edits the database directly (a later, separate step) |
| Twitch rate limits from "Live now" | Theatre stops showing her stream | One batched call per minute for all planets, shared cache, Brynn's own feed unaffected |

---

## Decisions needed before Phase 2

1. **Universe domain**: a name for the universe's own address (it can start at `/universe` on brynn.online).
2. **Galaxy list**: the first 5–8 galaxies (e.g. Streamers, Art & Making, Gaming, Music, Cozy Corners, Learning, Official).
3. **Guestbook default**: owner approval on (recommended) or open.
4. **"Live now"** needs the Twitch app keys on the server. Are they already entered for Brynn's Theatre? If yes, nothing else is needed.
