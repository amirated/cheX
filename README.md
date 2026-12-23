# Voltchess: V1 frontend prototype

Mobile-first procedural chess built with React, Vite, TypeScript and PixiJS v8. It loads no image assets and does not use chess.js.

```bash
npm install
npm run dev        # http://localhost:5173 (also exposed on LAN for phone testing)
npm test           # perft and rules tests
npm run build
```

## Online multiplayer

Start the Rust server from `cheX-BE` (`cargo run`, which listens on :4000), then tap **Play online** and pick a time control (six presets, Custom, or No clock). The game creates a room and moves you to `?room=CODE`. Tap **Invite** to share the link. The first player to join is White, the second is Black, and anyone after that spectates. The board is flipped for Black. Your seat is saved in `localStorage`, so refreshing the page or losing the connection gives you the same colour back. Set `VITE_SERVER_URL` if the server isn't on `<page host>:4000` (see `.env.example`).

Online games show a player bar with each clock above and below the board. The server owns the clocks; the page only renders them, counting down locally between updates. Clocks turn amber when time is low and red, with tenths of a second, when it's critical. You can resign (tap twice), and the rematch keeps the same time control.

Without `?room=`, the game runs fully offline as local pass-and-play, exactly as before.

## Landing page and search

First-time visitors see a landing page; everyone else goes straight to the game.

- The landing page is plain HTML inside `index.html` (not React), so search engines and link previews read it without running any script. A tiny inline script shows it only on a first visit with no room link (`localStorage` key `voltchess:seen`), or when the URL has `?about`. React mounts only once the player taps Play (`main.tsx` waits for the `voltchess:play` event), so the landing page loads fast.
- `index.html` also carries the search metadata: title, description, canonical URL, Open Graph and Twitter cards (`public/og-image.png`, 1200×630), and schema.org JSON-LD (`WebSite` with the alternate name "Volt Chess", `VideoGame`, and `FAQPage` matching the visible FAQ). Keep the FAQ text and the JSON-LD in step.
- Content pages for search, plain HTML in `public/` sharing `public/site.css`: `/chess-variants/` (a guide to 14 chess variants, aimed at searches like "chess variant") and `/rules/` (the full Voltchess rules). Each has its own title, description, canonical URL and JSON-LD (Article, BreadcrumbList), and they link to each other and to the game. Keep `/rules/` in step with `variants/catalog.ts` and `variants/codex.ts`.
- `public/robots.txt` and `public/sitemap.xml` (update `lastmod` when the landing page changes), PNG icons for browsers that skip SVG (`favicon-48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`).
- A first-time player starts with the **Camel Knight already plugged in** (`variants/starter.ts`). On their first move the knights pulse and the new leap is drawn on the board with one line of text (`components/mods/StarterHint.tsx`); nothing is blocked, and it goes away once they move or close it. After a finished local game the result card offers a second cartridge, once. Each is remembered per device (`voltchess:tour`, `voltchess:second`). Players from before this change keep whatever was in their bay.

## Study page (/study/)

A separate page for stepping through classical chess lines with the arrow keys (← → step, Home/End or ↑/↓ jump, F flips the board). Standard chess only, no cartridges. Built as a second Vite entry (`study/index.html` → `src/study/`), so it shares the board renderer with the game but loads none of the game's code.

**Unified format** (`src/study/schema.ts`): every line, whatever its source, is a `StudyLine` with an id, category (`opening` | `middlegame` | `endgame`), name, optional ECO / family / variation (openings) or rating / themes (puzzles), `startFen`, `orientation`, and `moves[]`. Each move has `ply`, `uci`, `san`, the `fen` after it, and a `role`: `theory`, `setup` (the opponent's move that creates a puzzle), `solution`, `reply` or `tablebase`. Collections live in `public/study-data/{openings,middlegames,endgames}.json` as `StudyCollection`s (version, provenance, count, lines).

**Importers** (`scripts/study/`, pure helpers in `lib.ts`, tested in `tests/study.test.ts`):

- `npm run study:openings`: downloads `a.tsv`–`e.tsv` from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0), validates every line with chess.js, and writes ~3,900 openings. `--dir <folder>` reads local copies instead.
- `npm run study:puzzles`: streams the [Lichess puzzle database](https://database.lichess.org/#puzzles) (`lichess_db_puzzle.csv.zst`, CC0) and keeps 300 puzzles per theme (`middlegame`, `endgame`, `rookEndgame`, `pawnEndgame`; Lichess has no fianchetto puzzle theme, so fianchetto lines come from the openings), spread evenly over five rating bands, only well-rated ones (popularity ≥ 80, ≥ 300 plays, rating deviation ≤ 90). It stops reading as soon as every theme is full, so it doesn't download the whole file. Puzzles with an endgame theme go to `endgames.json`, the rest to `middlegames.json`. Ctrl+C stops early and saves what it has picked so far. Options: `--file <local .csv or .csv.zst>`, `--per-theme N`, `--themes a,b,c`. Needs Node 22.15+ (built-in zstd) or the `zstd` command.

**Endgame tablebase** (`src/study/tablebase.ts`): `probeTablebase(fen)` asks [tablebase.lichess.ovh](https://tablebase.lichess.ovh) about any position with up to 7 pieces and returns the result category, DTZ/DTM and every legal move, best first (`null` above 7 pieces). `tablebaseLine(fen, maxPlies)` plays the best move repeatedly and returns the continuation as study moves. Results are cached per FEN and a rate-limit answer (429) is retried once. On the page, any position with 7 or fewer pieces shows the verdict and best move, and at the end of a line "Continue with perfect play" extends it from the tablebase.

## Accounts and profile

Players can sign in with Google (Firebase Auth) or continue as a guest; the choice is offered once, on the first visit. A signed-in player must pick a unique, permanent username (3–16 letters, digits or `_`, checked live) before playing: the screen stays up until they do, and the only way past it is signing out to play as a guest. The server enforces the same rule. The profile button in the header opens the profile: won / lost / drawn totals, the match log, and a move-by-move replay of the most recent game (only that one is kept with its moves). Online player bars show usernames; guests show as "Guest".

- `src/account/account.ts`: sign-in state, ID tokens, and the server's account API (`/api/me`, `/api/me/username`, `/api/usernames/{name}`, `/api/profile/{username}`). The Firebase SDK is loaded on demand, only for players who sign in, so guests never download it.
- The Firebase ID token rides along on `room:join` and `match:find` as `idToken`; the server verifies it (cheX-BE `auth.rs`) and records finished games for signed-in players, house players included. Guest games aren't recorded.
- `src/account/replayMatch.ts` rebuilds the latest game from its starting ruleset and moves through the same reducer, and `useReview` steps through it.
- Configure with the `VITE_FIREBASE_*` variables (see `.env.example`). Without them the build is guest-only and none of the account UI shows.

## Blog

Posts are Markdown files in `content/blog/` (the file name becomes the URL: `fianchetto.md` → `/blog/fianchetto/`). `scripts/blog/build.ts` turns them into the blog index, one page per post, an RSS feed (`/blog/feed.xml`) and a sitemap (`/sitemap-blog.xml`, listed in `robots.txt`). Those are generated and gitignored, so edit only `content/blog/`.

- **When it runs:** whenever Vite starts (`npm run dev`, `npm run build`, `vite build`), so nothing extra is needed to deploy. In development, saving a post rebuilds the blog and reloads the page. `npm run blog` builds it on its own.
- **Front matter:** `title`, `description` (search results and link previews), `published` (`2026-12-19`), and optionally `updated`, `author` (shown as "By …"; posts are signed "the VoltChess team" when it's left out) and `draft: true` (left out of the build).
- **Study links:** `[King's Indian](study:opening:E60:king-s-indian-defense-fianchetto-variation)` links to that line in Study. The build fails if the id doesn't exist, so links can't silently break. Line ids are in `public/study-data/*.json`.
- **Board diagrams:** a fenced code block with the language `board`, drawn with the game's own pieces:
  ```
  moves: g3 d5 Bg2          (or fen: <FEN>)
  highlight: f3 e4 d5       (cyan squares)
  mark: f2 g3 h2            (yellow outlines)
  arrow: g2-d5              (several allowed, space-separated)
  flip: true                (Black at the bottom)
  caption: What the reader should notice.
  ```
  An illegal move fails the build.
- **Search engines:** each post has a canonical URL, Open Graph tags, `BlogPosting` structured data with its published and updated dates, and an entry in the blog sitemap.

## Accounts on the device

The signed-in player's account (id, username, results) is kept in localStorage (`voltchess:me`) once they have a username. On the next load the game shows it at once and confirms it with Firebase and the server in the background; sign-out clears it. The "choose a username" box never covers a live online game: it waits until the game is over.

## Analytics

PostHog records the steps visitors take and keeps session recordings, so drop-off points are visible. All of it lives in `src/analytics/`, and nothing else imports PostHog. `events.ts` lists every event in the `AnalyticsEvent` enum, with the properties each one carries in `EventProps`, so `track()` rejects an unknown event or a wrong property at compile time. To add an event, add it to both.

- **Setup:** set `VITE_POSTHOG_KEY` (and `VITE_POSTHOG_HOST` for an EU project) in `.env.production`. Without a key, or on localhost, analytics is off and PostHog is never downloaded. It's loaded after the page opens, as its own chunk.
- **Privacy** (policy at `/privacy/`):
  - **GDPR regions** (EU/EEA, UK, Switzerland and their territories; list in `src/analytics/region.ts`) **and unknown countries:** PostHog runs cookieless (`cookieless_mode: 'always'`), so nothing is stored in the browser, there's no session recording and accounts are never linked. The country comes from Cloudflare's `/cdn-cgi/trace` (`loc=`), then the browser time zone, and is treated as strict if neither works.
  - **Everywhere else:** an anonymous id in localStorage (no cookies), session recordings, and signed-in players linked to their account id and username.
  - **The board in recordings:** it's a canvas, so it only shows if canvas capture is switched on in the PostHog project settings. The app sets the rate to two frames a second (`captureCanvas` in `src/analytics/index.ts`).
  - **Everywhere:** recordings mask every text field and anything marked `data-private` (usernames, emails), Do Not Track is respected, and PostHog discards IP addresses (project setting).
  - **Switching off:** the button on `/privacy/` (or `?notrack=1`) turns analytics off for that browser and deletes PostHog's data from it.
  - **Testing:** `?privacy_region=eu` or `?privacy_region=other` forces a region for the rest of the tab; `off` clears it.
- **Your own devices:** open any page with `?notrack=1` once to stop tracking that browser (`?notrack=0` undoes it).
- **Events:** every event carries `device` (phone, tablet or desktop), `app_page`, `privacy_region` (strict or standard) and, in the game, `layout` and `signed_in`.

The event names below are the enum's string values, which are what PostHog shows.

| Step | Events |
| --- | --- |
| Landing page | `landing_viewed`, `play_clicked` (`cta`: hero, nav or bottom), `app_opened` (`entry`: landing, returning, room_link, quick_match_link) |
| Welcome dialog | `welcome_shown`, `welcome_answered` (`choice`) |
| Board | `board_drawn` (`ms`, `renderer`, `late`), `board_failed` (not drawn after 8 seconds on a visible page: `waited_ms`, `error`) |
| First-game hint | `hint_shown`, `hint_finished` (`how`: moved or closed, `used_cartridge`) |
| Second cartridge | `cartridge_offer_shown`, `cartridge_offer_answered` (`accepted`) |
| Cartridges and panels | `cartridge_plugged`, `cartridge_ejected` (`mod`, `source`: player or offer), `panel_opened` (library, settings, profile) |
| Games | `game_started` (first move), `move_made` (`move`; moves 1–5, then every fifth), `cartridge_used` (`mod`, `move`), `game_finished` (`ending`, `result`, `moves`, `minutes`), `game_abandoned` (page left mid-game: `reason`, `moves`, `idle_s`), `board_reset`, `resigned`, `rematch_clicked`, `room_entered` (`kind`) |
| Online | `quick_match_started`, `quick_match_found` (`waited_s`), `quick_match_cancelled`, `quick_match_failed`, `friend_room_created`, `friend_room_failed` |
| Accounts | `sign_in_started`, `signed_in`, `sign_in_cancelled`, `sign_in_failed`, `sign_in_redirected`, `username_claimed`, `username_rejected`, `account_load_failed`, `signed_out` |
| Study and content pages | `study_category_viewed`, `study_line_opened`, `content_link_clicked` (Rules, Chess variants and Privacy pages) |

PostHog also records page views, page leaves and clicks on its own.

## Start-up speed and offline cache

- **Caching:** `public/_headers` tells Cloudflare to serve `/assets/*` with `Cache-Control: public, max-age=31536000, immutable`. Vite puts a content hash in those file names, so browsers keep them for a year and never re-check them. Pages, `sw.js` and the files in `public/` keep Cloudflare's default (re-checked every visit).
- **Preloading the board:** PixiJS loads its WebGL renderer only when the board starts. `build/offline.ts` lists those files as `<link rel="modulepreload">` on the game and Study pages so they download alongside the app.
- **Offline cache:** `build/offline.ts` writes `/sw.js` from `build/sw-template.js` with this release's file list. Once the page has started, `src/offline.ts` registers it (production only; `VITE_SW_ON_LOCALHOST=1` allows it on localhost for testing).
  - On install it fetches the game's start-up files (about 325 KB compressed) and the game page.
  - Hashed files are served from the cache and kept for three releases, so open tabs can still load them.
  - Pages are always fetched from the network when there is one, so a new release shows on the next load; the cached copy is used offline.
  - Other sites (game server, sign-in, analytics) and `/cdn-cgi/` are never touched.
- **Waiting for the first frame:** the board fires `voltchess:board-drawn` after its first frame (`src/startup.ts`). The offline cache waits for it (or, on pages without a board, for the browser to be idle), so it never competes with the board on a slow phone. PostHog loads straight away, so visitors who leave within seconds still count.
- **Board density** (`src/render/density.ts`, `BOARD_DENSITY`): the board's first frame is drawn at 2× (phones report 3×, which is 2.25× the pixels). Once the board is up and the browser is idle, it moves to the screen's own density (at most `MAX`), unless data saving is on or the device has under `MIN_CORES` cores or `MIN_MEMORY_GB` of memory (where the browser reports it). Set `MAX` to `START` to stay at 2× everywhere.
- **Waking the game server** (`src/components/ServerWait.tsx`): the free Render server sleeps when idle and takes up to a minute to start. If a quick match search or a room link waits more than 2 s, a card over the board says the server is waking up and shows a chess fact every 7 s (`src/content/chessFacts.ts`). During a search it offers to keep playing on this device while the search goes on. Connection failures in the first 90 s (`WAKE_GRACE_MS`) count as waking, not as errors.

## Layout and fullscreen

- **Portrait** (phones, narrow windows): everything is stacked and the board is as wide as the screen. The mod bay sits on its top edge, and in online games the player bars hug the board above and below.
- **Landscape** (computers, tablets or phones on their side, any window at least 700px wide and 5:4 or wider): the board fills the full height on the left, the mod bay runs down its left edge, and the HUD, players, mod status and the full move list sit in a side panel.
- The board takes the largest whole-pixel size that fits (`useBoardSize`). Both layouts share one DOM order and CSS grid areas place the pieces, so rotating a device never reloads the board.
- **Fullscreen:** the corner button in the header, or the F key (Esc to leave), with the screen kept awake while fullscreen. iPhone Safari has no fullscreen button; there, "Add to Home Screen" opens CheX as a full-screen app (`public/manifest.webmanifest`).

## Captured pieces, move review and online feel

- **Captured pieces** sit next to the side that took them, with a `+N` material lead: rows above and below the board in portrait, a column beside it in landscape (`CapturedTray`, drawn with the board's own piece shapes via `PieceIcon`).
- **Move review:** the arrows under the board (portrait) or above the move list (landscape), the ← → / Home / End keys, or a click on any move in the landscape list. Positions are rebuilt from the move history (`engine/replay.ts`). A new ply, such as the opponent moving, returns the board to the live position in the same frame. Tapping the board while reviewing also returns to live.
- **Optimistic moves online:** `SocketTransport` plays your move through the same reducer the server runs as soon as you make it (clock included), so nothing waits on the network. The server's confirmation replaces that state silently. If the server refuses the move, the board rolls back and resyncs.

## Themes

There are two cyber themes, **Neon grid** and **Night city** (the default), and each can show pieces **filled** or as **outlines**. Players pick these in the settings panel (the sliders icon in the header). The choice is saved per device in `localStorage` and never sent to the server, so each player sees their own look.

- **Pixi side:** `src/render/theme.ts` holds board, highlight and piece colours for every theme and piece-style pair. The glow is a wide, faint stroke drawn once, with no filters, so it costs nothing per frame.
- **UI side:** `src/index.css` defines matching CSS tokens under `[data-theme="…"]`. Night city's cut corners use `clip-path`; Neon grid's glow uses `box-shadow`.
- **Adding a theme:** add an entry to `THEMES`, add a `[data-theme]` block in the CSS, and it appears in the settings panel automatically.

## Mods (game variants)

A mod changes one rule and can be switched on or off per game; classic chess is simply a game with no mods. Four are in the game, one per bay slot, each chosen from the cheX-research self-play study: **NC-01 Camel Knight** (knights may also make a (3,1) camel leap), **RS-01 Slipping Rook** (rooks may also step one square diagonally), **BS-01 Shifting Bishop** (bishops may also step one square orthogonally, changing colour) and **PR-01 Battering Ram** (pawns may also capture the piece directly in front of them).

- **In the app:** mods are cartridges. The **mod bay** on top of the board has one slot per piece: knight, rook, bishop and pawn (`SLOT_PIECES` in `variants/catalog.ts`). Plugging a cartridge into a filled slot swaps it; a slot with no cartridge available shows "in lab". Tap an empty slot (or the cartridge icon in the header) to open the **mod library**, which shows each mod's description, rules, a move diagram and lab notes from the cheX-research study. Plugging or ejecting a cartridge restarts a local game with the new rules. Quick match and "Play a friend" use whatever is in the bay; online rooms lock their mods for the whole room, rematches included. Pieces changed by a mod carry a small chip in the cartridge colour, and moves that only exist because of a mod are drawn as diamonds in that colour.
- **Levels, charges, cooldown:** each enhanced piece may use its mod as many times per game as its level (1–3), with a one-turn cooldown after every use. A spent or cooling piece moves and threatens only normally. Levels will come from player progression; for now everyone is level 1 (`src/variants/progression.ts`), and online games use the lower of the two players' levels (decided by the server). The library's **Rules** tab explains all this and the **Codex** tab holds the lore; both live in `src/variants/codex.ts`.
- **In the engine:** a mod is a rule modifier with an `extraMovement(kind, color)` hook (`src/engine/rules/modifiers.ts`). Charges and cooldown are generic (`src/engine/rules/charges.ts`): move generation adds a piece's enhanced moves only while it has a charge and is off cooldown, flags them `mod:<id>`, and applying such a move records the use in the modifier's `data` (`{ level, uses: { pieceId: [count, lastPly] } }`). Attacks, check, mate and the insufficient-material rule all use the same availability, judged at the owner's next move. `rulesetFor(ids, levelOf)` in `src/variants/catalog.ts` builds the canonical ruleset.
- **On screen, for any piece mod:** chips on each enhanced piece show its charges (bright, dim while cooling, hollow when spent); moves that spend a charge are drawn as diamonds in the cartridge colour; selecting the piece shows a status line under the board; ◆ marks charged moves in the log; firing a charge plays its own sound and a burst in the cartridge colour.
- **Combos:** several mods in one ruleset just stack their extra movement. The bay shows one cartridge per mod.
- **Adding a mod** (charges, cooldown, levels, chips, highlights, status line and rules text then work on their own):
  1. Define it in `src/variants/` (an `extraMovement` for its piece kind) and register it in `src/engine/setup.ts`.
  2. Add its library entry (code, rules, diagram, shell colour) to `MODS` in `src/variants/catalog.ts`.
  3. Add the same id to the Rust registry in `cheX-BE/src/engine/registry.rs`, and to the bot's search board if it should play it (`cheX-BE/src/bot/position.rs`).
  4. Record a parity game: `npx vite-node scripts/mod-parity-fixture.ts` (adapt the script for the new mod) and keep the Rust parity test green.

## Folder structure

```
src/
├── types/clock.ts             # clock types, presets, local countdown + formatting
├── types/game.ts              # Serializable schema (BoardState, Piece, TileModifier, Move, MoveAction, GameEvent…)
├── engine/                    # Pure TS rules engine with no React or Pixi imports, ready to port to Rust
│   ├── board.ts               # coords, indexing, cloning helpers
│   ├── pieces/
│   │   ├── types.ts           # PieceDefinition + MovementRule DSL (slide / leap / special)
│   │   ├── registry.ts        # registerPiece(), vector helpers (symmetric, ORTHOGONAL…)
│   │   └── standard.ts        # the 6 standard pieces, as data
│   ├── rules/
│   │   ├── specialRegistry.ts # pluggable special moves
│   │   ├── standardSpecials.ts# double-step, en passant, castling
│   │   └── modifiers.ts       # relic / rule-modifier hooks (transformMoves, afterMove)
│   ├── tiles.ts               # tile-modifier registry (blocksOccupation / blocksSliding)
│   ├── movegen.ts             # data-driven pseudo-legal generation + promotion expansion
│   ├── attacks.ts             # attack maps & check detection (royal pieces)
│   ├── effects.ts             # applyEffects(): the only board mutation
│   ├── legal.ts               # king-safety filter + modifier hooks
│   ├── game.ts                # createGameState, gameReducer(state, action), SAN, status
│   ├── fen.ts                 # FEN import (tests/puzzles)
│   └── setup.ts / index.ts    # registry bootstrap + public API
├── account/                   # sign-in (Firebase, loaded on demand), account API, replayMatch for the profile replay
├── prefs/preferences.ts       # per-device theme + piece style (localStorage)
├── render/                    # Pixi drawing functions (no React)
│   ├── theme.ts               # Neon grid / Night city, filled + outline piece looks
│   ├── board.ts               # tiles, highlights, pixel<->coord
│   └── pieces/{shapes,drawPiece}.ts  # piece silhouettes as vector data → PIXI.Graphics
├── components/                # React + @pixi/react
│   ├── GameCanvas.tsx         # <Application>, DPR-aware, resizes renderer
│   ├── BoardView.tsx          # board, labels, highlights, input
│   ├── PieceView.tsx          # per-piece ticker animation (slide, Z-lift, shadow)
│   ├── Hud.tsx
│   ├── OnlineBar.tsx          # room code, seat, opponent presence, invite/leave
│   ├── PlayerBar.tsx          # player identity + clock
│   ├── SettingsPanel.tsx      # theme, piece style, sound, haptics
│   ├── mods/                  # ModBay (cartridge slots on the board), ModLibrary, Cartridge art, MoveDiagram
│   ├── account/               # Onboarding, UsernamePicker, ProfilePanel (+ ProfileButton)
│   └── TimeControlPicker.tsx  # presets / custom / no clock
├── hooks/                     # useChessGame (transport → React), useBoardSize
├── net/                       # GameTransport seam: LocalTransport (offline), SocketTransport (cheX-BE server), matchmaking
├── variants/                  # mod catalog (library text, rulesetFor), loadout (this device's bay), knightCamel, rookSlip, bishopShift, pawnRam
└── App.tsx / main.tsx / index.css
tests/engine.test.ts           # perft: start d4, Kiwipete d3, positions 3/4/5, reducer tests, mods
tests/account.test.ts          # profile replay of server-stored moves (classic and modded)
scripts/mod-parity-fixture.ts  # records a modded game for the Rust parity tests (mods, level, seed are arguments)
```

## Extending

- **Fairy piece:** call `registerPiece({...movement rules})` and optionally `registerPieceShape(kind, shapes)`. If you skip the shape, the piece is drawn as a generic medallion.
- **Tile effect:** call `registerTileModifier`, then put `{ kind, ... }` into `board.tiles[i].modifiers`.
- **Relic:** call `registerRuleModifier({ transformMoves?, afterMove? })` and add `{ id, owner }` to `state.ruleset.modifiers`.
- **Rules changes:** the server runs a Rust port of `src/engine`. Change both, then run the parity test in `cheX-BE` (see its README).
