# Brynn.World → The Universe: Assessment and Phase 1 Plan

*Phase 1 is complete. The review after Phase 1 and the Phase 2 plan are in [UNIVERSE_REVIEW_2.md](UNIVERSE_REVIEW_2.md).*

*Status: step 0 ✅ (volume, backups, Postgres connected) · step 1 ✅ (`migrations/001_foundation`) · step 2 ✅ (Brynn.World copied to the database and kept in sync) · step 3 ✅ (`/p/<slug>` pages, domain → planet lookup with brynn.online fixed in code, Brynn.World read from the database with `settings.json` fallback) · step 4 ✅ (planets render from their own building list: any spot, turn, name, duplicates; Brynn.World pixel-compared unchanged) · step 5 ✅ (`/account`: sign in with Twitch (main button), Discord or email + password; 13+ confirmation; database sessions; Brynn's Twitch account opens the account that owns Brynn.World; admin → Accounts tab; sign-ups open, can be paused there) · step 6 ✅ (owners and editors from `planet_members`; Brynn's account owns `brynn`; `/studio/brynn` opens the admin page for her account, `/admin` + password still work; Team tab; editors can't touch keys, sign-in settings, backups or the team; `/api/studio` checks every request on the server) · step 7 ✅ (one module per panel in `src/panels/` (theatre, library, community, events, home, links, market), loaded only for buildings a planet has; each building opens its own panel with its own name; the no-3D menu lists the planet's real buildings; Brynn's panels screenshot-compared unchanged) · step 8 ✅ (`/create` wizard: name + address with live check, style, land & buildings, optional tagline/Twitch/Discord, publish to `/p/<slug>`; design without an account, sign in only to publish; reserved and blocked words; one planet each; admin switch to pause new planets; 5 new styles: woodland, tropical, gothic, celestial, cyberpunk; Builder → "Make it a real planet") · step 9 ✅ (`/studio/<slug>` Planet Studio: private autosaved draft (`migrations/003_drafts`), preview at `/p/<slug>?preview` for the team only, publish / undo all; rename, move (23 preset plots, big buildings on ★ plots), turn, add and remove buildings; about, links, shop; owner can hide the planet; editors can do everything but visibility and the team; removed buildings are switched off, not deleted) · step 10 ✅ (`/mission-control` for staff (Brynn's account or the admin password): reports from a 🚩 Report button on other planets (no sign-in, rate-limited, hashed addresses only), take a planet down / put it back in one click, pause / unpause citizens (signed out everywhere, optionally their planets too), reserved names, activity log; `migrations/004_moderation`) · step 11 ✅ (`/terms` and `/privacy` in plain language with a contact email set on the admin page; "Download my data" and "Delete my account" on the account page; sign-up and publishing link to the Terms). **Phase 1 complete.**

Legend used throughout:
**✅ Exists**: already built and reusable as-is · **🔧 Modify**: exists, needs generalizing · **🆕 New**: build from scratch

---

## 1. Current architecture (what's actually there today)

Brynn.World is a small, tidy, **single-tenant** app: one site, one owner, one planet.

| Layer | Today | Notes |
|---|---|---|
| Hosting | One Railway service, auto-deploys from `main`. Domain `brynn.online` | Single process, no staging environment |
| Server | Node 20 + Express (`server/index.js`, ~130 lines) | Strict CSP, security headers, compression, JSON-only errors |
| "Database" | **One JSON file**: `data/settings.json` (`server/settings.js`) | Atomic writes. Only persists if Railway has a volume mounted at `DATA_DIR`. **Must verify.** |
| Accounts | **None.** One admin password (`ADMIN_PASSWORD`) → signed HMAC cookie (`server/auth.js`) | Lockout after 10 bad tries. No users, no roles |
| Integrations | Twitch (app token, client-credentials; reads any public channel), Discord (invite / widget / bot token / webhook), go-live announcer polling every 2 min | Secrets stored in the JSON file, masked to the browser, never sent in full |
| Caching | In-memory, per-process (`server/cache.js`) | Shares in-flight calls, serves stale data on outage |
| Front end | Vanilla JS + esbuild; 3 bundles (site, builder, admin) sharing chunks | No framework; small and fast |
| 3D planet | Three.js engine (`src/world/`) | **Config-driven**: any `{style, seed, terrain, things}` renders a whole planet |
| Planet Builder | `/build/`: anyone designs a planet; saved in the URL (share code) + browser storage | Nothing saved on the server, no ownership |
| Buildings | 10 buildings + 6 extras in `catalog.js`, each a hard-coded 3D model function with **fixed lat/lon** | Panels are hard-coded HTML sections for Brynn (`index.html`, `panels.js`) |
| Stardust | Floating pickups; a **client-only counter** that resets on reload | Not an economy; nothing stored |

**Overall:** the visual layer (engine, terrain, styles, builder) is already built to be data-driven and generalizes well. Everything about *ownership* (data storage, accounts, permissions, content, integrations) is single-tenant and must be rebuilt. That's normal for where the project is.

---

## 2. What can be reused

| Component | Verdict | Why |
|---|---|---|
| 3D engine (`engine.js`, terrain, sky, atmosphere, moon, rings, clouds) | ✅ Reuse | Already renders any planet config. Perf work from this week (no glow on phones, budgeted pixels, no reload loops) carries over |
| Planet styles + terrain toggles (`catalog.js`, `palettes.js`) | ✅ Reuse, extend | New environments (woodland, cyberpunk, gothic, tropical…) are mostly new palettes + a few props |
| World config + share codes (`encodeWorld`/`decodeWorld`) | ✅ Reuse | Becomes a planet's "appearance". Share codes stay useful for "try before you sign up" |
| Planet Builder UI (`/build/`) | 🔧 Modify | Becomes step 4–6 of onboarding and the owner's "Planet Studio" |
| Building 3D models (`buildings.js`, `props.js`) | 🔧 Modify | Models are good; they need to accept a position + config instead of fixed catalog coordinates |
| Panels (`panels.js` + sections in `index.html`) | 🔧 Modify | Become per-building-type panel modules fed by that planet's data |
| Twitch module | 🔧 Modify | App token can read **any** public channel, so users never need their own developer keys. Needs per-planet channel + EventSub instead of polling |
| Discord module | 🔧 Modify | Invite-link mode works for anyone. Bot/webhook features need per-planet storage + an OAuth "add bot" flow |
| Security headers, CSP, JSON errors, lockout, atomic writes | ✅ Reuse | Good foundations; CSP needs small additions (uploads/CDN) |
| Cache helper | ✅ Reuse (single instance) | Swap for Redis only when running multiple server instances |
| Admin page | 🔧 Modify | Splits into **Planet Studio** (owners) and **Mission Control** (platform staff: moderation) |
| Admin password login | 🔧 Keep as bootstrap | Becomes the emergency platform-admin login until real accounts exist |
| JSON settings file | 🔧 Migrate | Imported into the database as Brynn's planet. The file is kept untouched as a backup |
| Stardust pickups | 🔧 Keep cosmetic | Real currency is server-side (Phase 3). Pickups later become server-issued collectibles |

---

## 3. What has to change for many independently owned planets

1. **A real database** (🆕): the JSON file can't do multi-user writes, ownership, queries or ledgers.
2. **Accounts, sessions, roles** (🆕): global identity; per-planet roles (owner, editor, member).
3. **Planet as a record, not the site** (🔧): everything Brynn-specific moves out of code and HTML into Brynn's planet record.
4. **Building types vs. building instances** (🔧): a registry of types (code) and per-planet instances (data, with position + config).
5. **Request → planet resolution** (🆕): `/p/brynn`, `brynn.online` and future custom domains all resolve to a planet.
6. **Per-planet integrations** (🔧): channel names and invites per planet. Secrets are encrypted per planet, or avoided entirely by using platform-level app credentials.
7. **Draft vs. published** (🆕): owners preview changes before visitors see them.
8. **Visibility enforced on the server** (🆕): public / friends-only / private.
9. **Moderation and safety basics** (🆕): reports, takedowns, reserved names, rate limits, age gate.

---

## 4. Proposed database architecture

**Recommendation:** PostgreSQL (Railway's Postgres add-on), plain SQL migration files run with a small migration tool (e.g. `node-pg-migrate`), and the `pg` driver. Every migration is additive and reversible ("expand → migrate → contract"). Nothing is deleted in the same release that stops using it.

### Phase 1 tables
```
users            id, email (unique, citext), password_hash (scrypt) | null, created_at,
                 status (active|suspended), is_platform_admin, birth_year_ok (13+ check, no DOB stored)
auth_identities  id, user_id → users, provider (discord|twitch|google), provider_user_id, UNIQUE(provider, provider_user_id)
sessions         id (random, hashed in DB), user_id, created_at, expires_at, ip_hash, user_agent
profiles         user_id PK → users, username (unique, citext), display_name, avatar (preset id or asset id),
                 bio, interests text[], title_id null, visibility
planets          id, slug (unique), name, owner_user_id → users, kind (personal|community|official),
                 visibility (public|friends|private), status (draft|published|suspended),
                 appearance_published jsonb, appearance_draft jsonb, published_at, created_at, updated_at
planet_members   planet_id, user_id, role (owner|editor|member), PK(planet_id, user_id)
planet_domains   host (PK, e.g. 'brynn.online'), planet_id, verified_at
planet_settings  planet_id PK, tagline, about, socials jsonb, theme_extras jsonb
building_types   id (e.g. 'theatre'), version, enabled, min_role_to_add   ← mirrors code registry; lets staff disable a type
buildings        id, planet_id, type_id → building_types, name, lat, lon, rotation,
                 config_published jsonb, config_draft jsonb, visibility, sort, created_at
integrations     id, planet_id, provider (twitch|discord|youtube…), public_config jsonb (channel, invite),
                 secret_ciphertext bytea null (AES-256-GCM, key from env), connected_by_user_id, status
assets           id, owner_user_id, planet_id null, kind (image|audio), storage_key, mime, bytes, width, height,
                 moderation_status, created_at
reports          id, reporter_user_id null, target_type, target_id, reason, details, status, created_at
audit_log        id, actor_user_id, planet_id null, action, target, meta jsonb, created_at
```

### Later phases (designed now, built later)
```
galaxies, solar_systems, planet_system_links            (Phase 2)
friendships(user_a, user_b, status), follows(follower, followee), favorites(user, planet)
planet_visits(planet_id, visitor_user_id null, day)     — aggregated, never shown as a public visitor list
guestbook_entries(planet_id, author_user_id, body, status) — moderation status
passport_stamps(user_id, planet_id, earned_at)
currency_accounts(user_id, balance CHECK ≥ 0)           (Phase 3)
currency_transactions(id, user_id, amount, reason, source_type, source_id,
                      idempotency_key UNIQUE, created_at) — append-only ledger
xp_events(...) mirroring the ledger; items, inventories(user_id, item_id, qty)
achievements, user_achievements(UNIQUE user+achievement), quests, quest_claims(UNIQUE user+quest+period)
events, event_rsvps, notifications(user_id, kind, payload, read_at)
blocks(blocker, blocked)
```

**Brynn's data migration:** a one-time, idempotent script reads `settings.json` and creates:
- Brynn's user (linked to the existing admin password until she sets up a login)
- planet `brynn` (kind `official`) with the current world as both draft and published appearance
- her 7 places as building instances at their current coordinates, so she looks identical
- her Twitch/Discord settings as integrations, with secrets encrypted

The file is never modified or deleted.

---

## 5. Routing and domain structure

One deployment serves both the universe and individual planet domains. The server looks at the incoming hostname first:

```
Host = brynn.online / www.brynn.online   → planet_domains lookup → serve Brynn's planet at "/"
Host = <universe domain> (TBD)           → universe routes below
Host = localhost / *.up.railway.app       → universe routes (dev/staging)
```

**Universe routes**
```
/                       Universe home: space scene, featured planets, "Create your planet"
/p/:slug                A planet (the same page Brynn's domain shows)
/p/:slug/b/:buildingId  Deep link that opens a building panel
/@:username             Citizen profile (passport, planets)
/create                 Onboarding wizard (account → avatar → planet → environment → buildings → connect → publish)
/studio/:slug           Planet Studio for owners/editors (edit draft, preview, publish, visibility, integrations)
/build                  Keep: anonymous "try it" builder; "Save" leads into sign-up
/explore                Universe map / discovery (Phase 2)
/mission-control        Platform staff: reports, suspensions, reserved names
/admin                  Kept working: redirects into /studio/brynn for Brynn
```

**API** (JSON, versioned by path):
```
GET  /api/planets/:slug               public planet (published appearance + buildings + public settings), respects visibility
GET  /api/planets/:slug/feeds/twitch  cached per planet
GET  /api/planets/:slug/feeds/discord
GET  /api/me, POST /api/auth/(signup|login|logout|oauth/:provider/callback)
GET/PUT /api/studio/:slug/(draft|settings|buildings|integrations)   ← owner/editor only
POST /api/studio/:slug/publish
POST /api/reports
```

**Keeping `brynn.online` safe:** today's `/api/public/*` endpoints stay as aliases for Brynn's planet until the new pages fully replace them. The Twitch player's `parent=` parameter and the CSP must list each host the player is shown on. For brynn.online this is automatic because it uses the page's own hostname.

**Custom domains later:** Railway allows several custom domains on one service. A user adds a domain in Studio → we show a DNS record → verify → insert into `planet_domains`.

---

## 6. Reusable planet and building component architecture

### Building types live in code; instances live in data
```
src/buildings/
  registry.js              ← list of type ids; nothing else imports types directly
  theatre/
    meta.js                ← SERVER-SAFE: id, name, emoji, category, configSchema, defaults,
                              requiredIntegrations, maxPerPlanet, footprint radius, permissions
    model.js               ← Three.js model(ctx, instance) — lazy-loaded
    panel.js               ← panel UI (open(instance, data)) — lazy-loaded when clicked
  home/ library/ community-center/ marketplace/ gallery/ record-store/ arcade/ post-office/ …
```
- **meta.js** is imported by the server to validate instance config (one schema, used in both browser and server), and by the builder to show options.
- **model.js** and **panel.js** are dynamically imported, so a planet only downloads the buildings it actually has. That keeps load fast as the catalog grows.
- Adding a new building type = adding one folder + one line in the registry. No other code changes.
- Each type declares a `version`. If config shape changes, the type ships a `migrate(oldConfig)` function, so old planets keep working.

### Planet rendering
`createWorld(container, { planet, buildings, mode })`: the engine already takes a config. The change is that it takes a **list of building instances** (`type, lat, lon, rotation, name`) instead of reading fixed coordinates from the catalog. The terrain "site flattening" already accepts a list of sites, so it works with arbitrary positions.

### Panels
One shared dialog shell (today's `#placeDialog`). Each type's `panel.js` renders into it from:
- the instance's published config (e.g. Marketplace items, Home bio)
- per-planet feed endpoints (Twitch, Discord)

Brynn's hard-coded HTML sections become the first panel modules.

### Mapping Brynn's places to generic types
| Brynn today | Generic type | Feeds |
|---|---|---|
| 🎭 Theatre (live) | Theatre | Twitch live + player |
| 📚 Library (VODs/clips) | Theatre "archive" tab, or Library | Twitch VODs/clips |
| 🏛️ Town Hall | Community Center | Discord |
| 🕰️ Clock Tower | Event Center | Twitch schedule, Discord events |
| 🏡 Cottage | Personal Home | Profile/bio |
| 📮 Post Office | Post Office (links now; mail later) | Social links |
| 🛍️ Merch Shop | Marketplace | Items + store link |

Her planet keeps the same names, models and positions, so nothing visibly changes for her.

### Universe-scale rendering
Only **one** planet is ever rendered in full 3D. Maps and discovery lists use a **thumbnail image** of each planet, captured from the canvas when the owner publishes, and cheap sprite "planets" in the universe scene. Travel = a short ship animation over a starfield → load the next planet.

---

## 7. Security, scalability and performance

**Security**
- Every studio route goes through `requirePlanetRole(slug, 'editor'|'owner')`. Every query is scoped by `planet_id` taken from the membership check, never from the request body.
- Visibility is checked on the server for every planet, building and feed request. Private planets return 404, not 403, so their existence isn't revealed.
- Sessions:
  - random tokens, stored hashed in the database
  - cookies are `HttpOnly`, `Secure`, `SameSite=Lax`
  - every write request also gets an Origin check (CSRF)
- Passwords: scrypt (built into Node), plus rate-limited login and sign-up. Offer "Sign in with Discord / Twitch", which suits creators and avoids password resets.
- Secrets:
  - prefer platform-level app credentials, so users never paste keys
  - per-planet tokens are AES-256-GCM encrypted with a key from an environment variable, never returned to the browser
- User content:
  - rendered with `textContent` only (the current `el()` helper already does this), never `innerHTML`
  - URLs filtered to `https:`
  - uploads are images only, re-encoded, size-capped, stored in object storage (Cloudflare R2/S3), and served from a separate domain
- Safety:
  - age gate (13+), plus reserved and blocked words for usernames and slugs
  - report button on every planet, building and profile; suspend tools in Mission Control
  - audit log of owner and staff actions
- Privacy: visit tracking is aggregated per day; no public "who visited" lists; no email or real name anywhere public.
- Economy (Phase 3, designed now):
  - append-only ledger with a unique idempotency key per reward
  - database constraints so a balance can't go below zero and a quest can't be claimed twice
  - rewards are only granted by the server (e.g. collectibles are server-issued one-time tokens); the browser never reports "I earned X"
  - daily caps and new-account limits against bots

**Scalability**
- Stateless web server (sessions in Postgres), so Railway can run 2+ instances when needed.
- Public planet JSON cached with ETags/short TTL; a CDN in front for assets.
- Twitch **EventSub webhooks** instead of polling per planet; a small job queue (`pg-boss`, also on Postgres) for announcements, thumbnails and cleanup.
- Indexes on `planets(slug)`, `planet_domains(host)`, `buildings(planet_id)`, `planet_members(user_id)`.

**Performance**
- Keep this week's mobile safeguards:
  - no glow on phones, budgeted resolution
  - no reload on graphics loss
  - older-browser build
  - `?debug` overlay
- Lazy-load building models and panels; the builder/studio is its own bundle.
- "Lite mode" toggle (the existing no-WebGL menu) for low-power devices and reduced motion.

---

## 8. Prioritized Phase 1 implementation plan

Each step ships separately, and Brynn.World stays live and unchanged at every step.

| # | Step | Type | Done when |
|---|---|---|---|
| 0 | **Safety net**: confirm Railway volume + back up `settings.json`; add a Railway **staging** environment; add Postgres add-on | 🔧/🆕 | Backup downloaded; staging URL works |
| 1 | DB + migration runner + base tables (users, planets, planet_settings, buildings, integrations, planet_domains, audit_log) | 🆕 | `npm run migrate` up/down works on staging |
| 2 | Import Brynn: idempotent script `settings.json → planet 'brynn'`; site reads from DB behind a flag (`PLANET_SOURCE=file|db`), file stays as fallback | 🔧 | brynn.online renders pixel-identical from DB |
| 3 | Host → planet routing; `/p/:slug`; old `/api/public/*` aliased | 🆕 | `/p/brynn` and brynn.online show the same planet |
| 4 | Building registry refactor: 16 catalog things → typed modules; engine takes instances | 🔧 | Screenshot comparison of Brynn's planet unchanged |
| 5 | Accounts: sign-up/login (email + password, Discord/Twitch OAuth), sessions, profiles (username, preset avatars), 13+ gate | 🆕 | Can create an account, log in/out, rate limits tested |
| 6 | Roles + ownership: planet_members; Brynn's account set as owner of `brynn`; `/admin` → `/studio/brynn` | 🆕 | Only owners/editors can change a planet (tested) |
| 7 | Generic panels for Brynn's 7 types (Home, Theatre, Community Center, Event Center, Post Office/links, Marketplace, Library) | 🔧 | Brynn's panels work via the new modules |
| 8 | Onboarding wizard `/create` (reuses Builder), slug picker with reserved words, starter environments (current 6 + woodland, tropical, gothic, celestial, cyberpunk) | 🔧/🆕 | A new user publishes a planet at `/p/their-name` |
| 9 | Planet Studio: draft vs publish, preview, visibility, rename/add/remove buildings, choose position from preset "plots", connect Twitch/Discord (public channel/invite only) | 🆕 | Owner edits privately, then publishes |
| 10 | Mission Control basics: reports, suspend planet/user, reserved names, audit log viewer | 🆕 | Staff can take a planet down in one click |
| 11 | Legal/privacy pages (Terms, Privacy, deletion request), account deletion | 🆕 | Required before opening sign-ups publicly |

**Deliberately not in Phase 1:** Stardust economy, friends, guestbooks, universe map, drag-anywhere building placement, uploads beyond avatars/planet thumbnails, multiplayer.

---

## 9. Risks to the existing Brynn.World

| Risk | Impact | Mitigation |
|---|---|---|
| **No Railway volume** → `settings.json` resets on every deploy (unknown today) | Lost settings | Step 0: check, back up, then move to Postgres |
| Migration changes how her planet looks | Visible regressions | Import keeps exact coordinates; screenshot comparisons before each release |
| Domain routing bug sends brynn.online to the universe home | Her site "disappears" | Host mapping has a hard-coded fallback for brynn.online; tested on staging with a hosts override |
| Twitch/Discord secrets mishandled in migration | Leaked or broken integrations | Encrypt at import; masked in UI; rotate after migration |
| Deploying straight to production | Outages | Staging environment; feature flags; migrations backward-compatible for one release |
| Twitch player breaks on new hostnames | No stream | `parent=` uses the current hostname; CSP lists player domains |
| Open sign-ups → spam/abuse/minors | Safety + legal exposure | Age gate, rate limits, reserved words, reporting, takedown tooling **before** public launch |
| Scope creep | Nothing ships | Ship Phase 1 in the order above; each step is independently useful |
| Cost | Monthly bill | Postgres + object storage on Railway/Cloudflare ≈ $5–20/mo at small scale |

---

## Decisions needed before building

1. **Universe domain name.** brynn.online stays Brynn's planet; the universe needs its own domain (can start on the Railway URL).
2. **Sign-in options.** Recommended: Discord + Twitch login plus email/password.
3. **Minimum age.** Recommended: 13+.
4. **OK to add Railway Postgres** (small monthly cost) and a staging environment.
5. **Who besides Brynn gets accounts first:** invite-only beta (recommended) or open sign-up.
