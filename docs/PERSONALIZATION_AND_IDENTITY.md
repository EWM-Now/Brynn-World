# Personalization and an original visual identity: audit and plan

*Decision (15 December 2026): **Direction D, Pocket Planets** (see Part 4b). Written 15 December 2026, in answer to the two briefs "Expand Planet and Citizen Personalization" and "Establish an Original Visual Identity". Nothing here has been built yet. As both briefs ask, this is the audit and the plan to agree on first. The three art directions are drawn side by side on a separate design canvas.*

**Key:** ✅ **Exists**: built and reusable · 🔧 **Extend**: exists, needs more · 🆕 **New**

---

## Part 1: What already exists (personalization audit)

| Brief item | Today | Status |
|---|---|---|
| Planet Studio with private drafts, preview, publish | `/studio/<planet>`: autosaved drafts, private preview, publish in one transaction (`server/studio.js`) | ✅ |
| Only owners and editors can edit | `planet_members` roles, checked on every request (`server/roles.js`) | ✅ |
| Server-side validation of every change | `cleanDraft()` re-checks names, word filter, building types, plots, limits | ✅ |
| Real-time 3D preview | The Studio rebuilds the planet live as you edit | ✅ |
| Rotation | 45° steps (↺ ↻) | 🔧 finer steps, or drag to turn |
| Placement | 23 preset **plots**; big buildings need big plots | 🔧 drag-and-drop onto the planet, still on server-checked spots |
| Undo / redo | Only "Undo all" (back to the published planet) | 🆕 step-by-step undo/redo (in the browser, cheap) |
| Saved layouts, restoring old versions | Not kept: publishing overwrites | 🆕 save each publish as a version + named layouts |
| Themes | 11 **styles** (dreamy, earth, candy, frost, lava, alien, woodland, tropical, gothic, celestial, cyberpunk). Each is a **palette only** (`src/world/palettes.js`) | 🔧 the brief wants real environments, not recolours |
| Terrain | On/off toggles: oceans, mountains, forests, meadows, snow, deserts, plus a random seed | 🔧 colours, materials, amounts |
| Sky | Clouds, rings, one moon (on/off) and an atmosphere glow | 🔧 colours, ring styles, several moons, weather, day/night |
| Buildings | 10 models (theatre, library, town hall, clock tower, cottage, post office, merch shop, town square, lighthouse, windmill) + 6 extras. **Function and look are the same thing**: a type *is* its model | 🔧 split "what it does" from "what it looks like" |
| Rename buildings | ✅ in the Studio | ✅ |
| Floating building names | Already **off** by default (step 6 of Phase 1) | ✅ (signs on the buildings are still to come) |
| Planet name, description, links, visibility, shareable URL | ✅ name, tagline, about, socials, Twitch/Discord, public/private, `/p/<address>` | ✅ |
| Interests | ✅ just built (Phase 2 step 1) | ✅ |
| Planet icon, cover image, welcome message, arrival spot | Not yet | 🆕 (images need upload storage + moderation) |
| Citizen profile | Username, display name, one of 12 **emoji** avatars | 🔧 |
| Avatars, pets, spaceships, inventory | None | 🆕 |
| Stardust | Only a counter in the browser, never saved | 🆕 must be rebuilt server-side (append-only ledger) before anything can be earned or spent |
| Solar systems, moons as places | None | 🆕 |

**Storage that's already ready to grow:** `planets.appearance_published` and `planets.draft` are JSON, `buildings` rows already have `config_published`/`config_draft` JSON columns and a `slot`, and `building_types` is a table. So most of the planet-level work is *new fields inside these*, plus a few new tables. No existing data needs to move.

---

## Part 2: How the personalization system would fit in

One idea runs through all of it: **a catalog of items, a saved configuration that points at items, and a server that checks both.**

1. **Asset catalog (in code, next to the art).** Today `src/world/catalog.js` lists styles, terrain and things. It grows into one registry where every customizable piece has an id, a category, the code that draws it, its allowed options (colours, variants), a size/footprint and an **unlock rule** (`free`, `achievement:x`, `stardust:120`...). It stays in code rather than the database because an item is useless without the code that draws it, and the two must ship together. *The rule: ids are never reused or renamed, so saved planets never break.*
2. **Theme presets** = a named bundle of catalog choices (palette, terrain set, vegetation set, building style, sky, weather, sounds). Picking a theme fills in the configuration; after that everything can be changed and mixed. The 11 existing styles become the first presets, so every existing planet still loads exactly as it looks today.
3. **Configurations (in the database).** A planet's look stays one versioned JSON document (it already is: `appearance_published` with `v: 1`). A small migration function upgrades v1 to v2 *when read*, so nothing in the database has to be rewritten up front. Buildings keep their own rows and gain an `appearance` part in their config (style, colours, sign text).
4. **Versions and layouts (new table `planet_versions`).** Every publish saves a copy. "Restore" loads an old copy into the draft (never straight to live). Named layouts are versions with a name. Old copies are kept, never overwritten. A limit (e.g. the last 30 + 10 named) keeps it small.
5. **Inventory (new tables, later).** `inventory_items` (who owns which catalog item, how they got it). Unlock checks happen on the server at **save** time: a draft that uses an item you don't own is refused. Free items need no rows. This waits for the server-side Stardust ledger (Phase 3); **no real-money purchases**, as your Project Vision says.
6. **Avatars, pets and ships** reuse the same pattern: a configuration JSON per citizen (`avatar`, `pets`, `ship`), checked against the catalog and the inventory, stored on the account so they travel with the citizen across the universe.

What the server checks on every save: who you are (owner/editor), that every id exists in the catalog, that you own every non-free item, that placements are on the planet's allowed spots and don't overlap, and size limits (number of objects, text lengths). It's the same approach as today's `cleanDraft()`, just with more fields.

**Performance guardrails:** a cap on placed objects per planet (e.g. 24 buildings + 120 decorations), decorations drawn with instancing (one draw call per kind), and the "lite" mode we already have for older phones.

---

## Part 3: Visual identity audit (honest)

Things that look generic, or "AI-template", today:

- **Fonts:** Fredoka (titles) + Nunito (everything). Rounded friendly sans everywhere, one voice for every job.
- **Colour:** deep purple-navy backgrounds with pink `#ec6fb7`, mint and peach accents, **11 gradients**, glow on buttons.
- **Shapes:** pill buttons and chips everywhere (**22** fully rounded shapes), rounded "glass" cards with **backdrop blur (9 places)**.
- **Emoji as icons:** building icons, tabs, interests (including the interest list I just made), avatars, Mission Control. The brief says this is exactly what to avoid.
- **Layouts:** admin and Mission Control are a classic sidebar dashboard; the account page is stacked cards; the Studio is a tabbed side panel.
- **Inconsistencies:** the homepage, Builder, Studio, admin, account, Mission Control and the legal pages each have their own CSS file and slightly different buttons, spacing and headings.

What already has personality and should be kept: the planets themselves (hand-built from simple shapes, seeded terrain, Brynn's flower flag), the idea of buildings *being* the website's sections, and the Cottage/Post Office/Theatre naming.

**Brynn.World's own planet keeps its look.** A universe identity changes the frame around planets (navigation, panels, the map, typography), not Brynn's pink "dreamy" world. Every planet keeps its own palette inside the shared frame, which is what the brief asks for.

---

## Part 4: Three art directions (see the design canvas)

| | A · The Celestial Atlas | B · The Tabletop Workshop | C · The Interstellar Travel Bureau |
|---|---|---|---|
| Idea | An astronomer's atlas still being drawn; planets are hand-inked plates | Handmade miniatures on a workbench: clay, felt, painted card | A retro space-age tourism office: posters, tickets, visas |
| Colours | Night ink, plate ivory, brass, sealing wax, verdigris, star silver | Terracotta, felt green, ochre, card cream, pond blue, charcoal | Press black, newsprint, mustard, burgundy, atomic teal, coral |
| Type | Cormorant (names, signs), Alegreya (journals), Alegreya Sans SC (controls), Courier Prime (system, registrations) | Fraunces soft/wonky (names), Kalam (signs, visitor notes), Atkinson Hyperlegible (controls) | Big Shoulders Display (names, signs), Libre Franklin (text), Martian Mono (tickets, stamps) |
| Navigation | A brass compass rose opens a fold-out index | Tools on a pegboard | A split-flap departures board |
| Universe | Engraved star chart, course lines drawn as you travel | A dark studio, planets hung like a mobile | A transit map between galaxies |

All fonts are free (SIL Open Font License) and would be served from the site itself.

**Recommendation: A, the Celestial Atlas.** Almost every diegetic idea in your brief (Star Atlas, Cosmic Passport, letters and postcards, stamps, noticeboards, travel documents, weathered maps, registration numbers) is a paper object, and this direction gives them one shared language. It's the most recognisable from a screenshot, and it suits "mysterious and nearly limitless" at the universe scale. To stop it feeling stuffy, the planets stay colourful and playful: they are the tinted plates inside the ink frame. B's workshop ideas still fit inside A: the Planet Workshop can be the astronomer's own workbench.

### Part 4b: The chosen direction, D · Pocket Planets

The owner asked for something more fun, with the feeling of classic space-platformer games like Super Mario Galaxy. Pocket Planets keeps that **feeling** with all-new art: tiny round worlds you can go all the way around, toy-bright colours, glossy surfaces, puffy clouds, swooping travel between planets and cheerful sound. It deliberately uses **no characters, logos, music, level designs or signature objects from any existing game**, and nothing is copied or traced.

- **Colours:** deep space `#101A3F` (flat, not a purple gradient), comet yellow `#FFCC33`, berry red `#FF5A4E`, clover green `#47C46B`, splash blue `#45C8F0`, Brynn pink `#FF9AD1`, cream `#FFF6E0`.
- **Type:** Bagel Fat One (planet and galaxy names), Grandstander (signs, speech bubbles), Figtree (everything you read and tap). All are free (Open Font License) and will be served from the site.
- **Shapes:** thick cream outlines, chunky "pressable" buttons with a solid shadow underneath, and panels that pop out like speech bubbles from the place you tapped.
- **Icons:** a small drawn icon set, replacing emoji in the interface.
- **Planets:** more shape variety (round, egg, ring, cube), glossy toy materials, soft rim light. Your own avatar running around planets comes later (Avatars step).
- **Fits what's already built:** Brynn.World is already a tiny round 3D planet with buildings on it, so this direction builds on the current planets instead of replacing them.
- **From the identity brief, still applies:** motion and sound switches, readable text (4.5:1 contrast), and no glow or bounce that gets in the way.

---

## Part 5: Suggested order

The two briefs and the Phase 2 plan touch the same screens. The universe map and planet portraits (Phase 2 steps 2 and 4) would have to be drawn twice if they came before an art direction, and before planets have more ways to look different. So I suggest:

| # | Step | Brief |
|---|---|---|
| D1 ✓ | **Pick the art direction** (on the canvas) | Identity 12.1–12.6 |
| D2 ✓ | **Design system foundations**: tokens (colour, type, spacing), self-hosted fonts, a drawn icon set to replace emoji, shared CSS for every page, sound/motion/performance controls | Identity 12.7, 9 |
| D3 ✓ | **Re-skin the existing pages** in the new system (no features change): homepage HUD, building panels, Studio → "Planet Workshop", account → "Cosmic Passport", Mission Control | Identity 6 |
| P1 ✓ | **Workshop basics** (done): undo/redo, finer rotation, drag-to-place on server-checked spots, version history + restore, named layouts | Personalization 1 |
| P2 ✓ | **Themes as real environments** (done: Cherry Blossom, Autumn Hollow, Desert Frontier, Oceanic): catalog registry + theme presets; the 11 styles become presets; add the first new ones (e.g. Cherry Blossom, Autumn Hollow, Desert Frontier, Oceanic) with their own vegetation and props, not just colours | Personalization 2 |
| P3 ✓ | **Terrain, water and sky** (done, except ambient sound, kept for later): colours, ring styles, up to 3 moons, cloud amount, weather (snow, rain, petals), time of day, ambient sound | Personalization 3 |
| P4 ✓ | **Building looks** (done): split function from appearance; 3 styles per building (Classic, Storybook, Starlight), 8 colour sets, painted name signs | Personalization 4 |
| P5 ✓ | **Decorations** (done): 12 kinds (trees, pines, bushes, flower gardens, lamps, benches, stepping stones, fences, boulders, crystals, mushrooms, lanterns), tap to place, eraser, up to 120 per planet, one draw call per colour of each kind | Personalization 5 |
| P6 ✓ | **Planet identity** (done): icon drawn from the planet (plus an optional symbol), welcome message, arrival spot; cover images later, with upload moderation | Personalization 7 |
| — | Then Phase 2 again: **portraits, discovery, the universe map** in the new style, now that planets really differ | Phase 2 steps 2–10 |
| Later | Avatars, the server-side Stardust ledger + inventory, pets, ships, solar systems, moons as places | Personalization 8–10 |

Each step ships on its own and leaves Brynn.World working exactly as before.

## Decisions needed

1. ~~Art direction~~: decided, D · Pocket Planets.
2. **Order:** design first (D1–D3), then personalization (P1–P6), then back to Phase 2 discovery. Or keep Phase 2 discovery first.
3. ~~Placement~~: decided with P1, more spots + drag (38 server-checked spots; tap or drag onto one). Was: keep a fixed set of spots that planets can use (simple and fair, easy to check) but let people drag between them and add many more spots; or fully free placement (more freedom, harder to keep tidy and to check on the server). Recommended: more spots + drag.
