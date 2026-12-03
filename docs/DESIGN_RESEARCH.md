# Launcher / client design research (kept for future work)

Sources read on 2026-12-02: Lunar Client store + news, Badlion wiki, Modrinth App changelog/blog, client comparison articles, and the Dawn Client screenshots supplied by the owner.

## What the best clients do
- **Lunar Client store**: categories (Cloaks, Wings, Pets, Auras, Headwear, Bodywear, Emotes, Bundles), search, a *Trending* and *Recently added* row, coins as a cheaper way to pay, "scalable" wings, cloaks with pulsing animation, a pet that curls up and sleeps when the player is idle, vault sales that bring old items back, limited-time collections.
- **Badlion**: seven cosmetic types, per-item colour and position settings, the same menu reachable in-game and in the launcher, cosmetics only visible to client users (said clearly on the page).
- **Modrinth App**: instance-first layout, skin selector with live preview, import from other launchers, shared instances, very low RAM (about 150 MB), offline mode.
- **Dawn (owner's reference)**: near-black canvas, one icon family at one size, orange accent for the active icon and primary calls to action, pixel-texture buttons, rarity frames (blue / purple / pink) on item cards, collection banners with a "leaves the store in" countdown, coin balance as a gold pill, preview panel with Reset / Cancel / Save loadout, a "Java only" notice on the store.

## Rules adopted for PvpRac
1. Black base, panels one step lighter, a single accent. No busy full-window backgrounds behind content.
2. Icons: one family, 21-22 px, thin stroke, grey until active; active = accent colour on a dark rounded tile with a 1 px border.
3. Cards: rarity colour as a 2 px frame + soft glow, art centred on a dark radial pool, name, price with coin icon, one clear button.
4. Every cosmetic is animated (float / pulse / sparkle / flap) with `prefers-reduced-motion` respected.
5. Store and Wardrobe share one catalogue so what is bought is what can be equipped.
6. Be honest about reach: cosmetics are visible only to PvpRac users until the server exists.


## Design system pass (0.9.1) - what was researched and applied
Sources: Material Design 3 (spacing / state layers), Apple Human Interface Guidelines (alignment, hit targets), Refactoring UI, Nielsen Norman Group (consistency, proximity), and a colour sample of the reference launcher's screenshots.

**Alignment: when and how**
- Align to as few vertical lines as possible: every page uses the same left/right margin (40 px) and top margin (32 px), so titles, cards and toolbars start on one edge.
- Align text to a shared left edge; align numbers to the right edge; align icon + label pairs on the label baseline. Centre only things that stand alone (empty states, dialog headline icon).
- Related things sit closer (8-12 px) than unrelated things (24-32 px) - proximity does the grouping, borders only where proximity is not enough.
- Build on an 8-px grid (4 px for small inner gaps); control heights 40 / 48; card padding 16-24.

**Colour and state**
- Surfaces are neutral greys that step up by lightness (app #0a0a0a, card #141414, dialog #171717, control #262626); tinted blacks looked muddy next to the red accent.
- One accent, used sparingly: primary action and selected state. Hover never uses the accent; it lightens the surface and border one step (#262626 -> #303030, border #404040 -> #525252). Pressed is one step darker. Disabled is 45 % opacity.
- Focus is a neutral 2 px ring so keyboard users still see it but it does not read as "error red".

**Reference launcher samples** (pixel samples, rounded): dialog #171717, button fill #262626 + border #404040, cards #222-#2a2a2a, tab-group border #262626. PvpRac uses the same neutral greys but keeps its own red accent, radii and layout.

**What the owner likes most** - the Versions cards and the New Version dialog - so cards everywhere now copy their surface, border and hover.

## 0.9.2 - the owner's direction: grey interface
- Buttons: fill #303030, border #525252 (sampled from the owner's screenshot), hover #3a3a3a / #6b6b6b, pressed #2a2a2a. One button colour for everything; hierarchy comes from position, size and label, not from colour.
- Selected state: lighter border (#a3a3a3), brighter fill and white text. Active navigation icon: white. Inactive icons stay mid grey.
- Red is reserved for errors and destructive confirmations. Item-rarity colours (blue / purple / pink) and the 3D character are content, not interface chrome, and are unchanged.
- Fewer moving parts: no rising particles on Home, no page-name label in the title bar (the page heading and the highlighted side-rail icon already say where you are).

## 0.9.3 - consistency pass on controls
- Controls that look like buttons (dropdowns, tabs, pills, search boxes) share the button grey, so the whole launcher has one resting colour (#303030 on #525252) and one hover step (#3a3a3a on #6b6b6b). Text fields where you type longer input (dialogs) stay darker so they read as fields.
- Two deliberate exceptions, both requested by the owner: the title-bar account chip and the account-dialog tabs are darker, and the "Equipped" state is green (the only green in the interface chrome, so it reads as a status, not a button style).
- Selected tabs are lighter than resting tabs (#454545 vs #303030) and get a bright border, so selection does not depend on colour hue.
- A search icon is sized from the text (1.15em) and centred with flexbox, never positioned with a fixed offset.
- Home is a single screen: a launcher dashboard that scrolls hides its main action. The flexible element (the hero) absorbs height changes; fixed elements keep their size.

## 0.9.4 - coins, quests, banner settings
- Coin: a 16x16 pixel icon, drawn on a hard pixel grid and shown with `image-rendering: pixelated` so it stays crisp at any size. The gold is the only warm colour in the interface chrome; it marks currency, the way red marks errors.
- Quests reward what the launcher can really observe (launching, play time, mods, versions, cosmetics) instead of asking players to press "I did it". A finished quest waits for a Claim press, so the reward feels earned.
- Daily reward: seven tiles, today's tile highlighted, past tiles dimmed with a tick, day seven larger. Missing a day resets the streak, and the page says so before it happens.
- Settings: banner tiles carry the current value ("4.0 GB memory"), so a player can check most settings without opening them. A category is a page with a banner header; the other categories stay one click away as chips.

## 0.9.5 - profile and ownership
- A profile page answers "what have I done here": numbers first (play time, launches, launch speed), then what is worn and owned. Stat cards use one icon, one label, one value and one small line, so six numbers scan in a row.
- Ownership follows the account the player proves they have: a Microsoft account is already an identity; an offline name is not, so it is tied to a Discord account the player already runs on the PC. The gate explains this once, on the screen that needs it, instead of in a dialog.
- A name tag that opens the profile needs no label: it is a button with the player's name, and its hover state matches the other grey buttons.

## 0.9.6 - Home
- Home answers three questions in order: who am I (name tag, stat chips), what can I do now (Play, last played), what is waiting for me (daily reward, nearest quests, news). The right column used to hold news only and was mostly empty; the reward and the closest quests are worth more there.
- Data follows one key: the Discord id once linked. The player never has to know which account made the coins; moving to another account only changes the label.
- Pages use the full width so the content edge lines up with the rail on every page.

## 0.9.7 - Asking before a destructive step
- A confirmation should make the safe answer the easy one: the red "keep it" button takes focus first, the destructive one is named by its verb ("Yes, unlink"), and the dialog says what will happen to the data (unlinking empties this account of its coins and cosmetics; relinking brings them back).
- Home stays one screen. Content that does not fit is dropped by priority (news, then the third quest) rather than scrolled or clipped.

## 0.9.8 - Rewards, Clips, sharing
- A daily reward that resets at midnight punishes people for playing at night; a timer from the last claim is fairer. The streak keeps a grace of 48 hours so one late day does not erase it, and the amount is capped so it cannot inflate the store.
- A launch cover that hides the launcher hides the thing the person is waiting for. Progress belongs on the button that was pressed.
- A button that is disabled while the game runs hides a useful action; turning Play into "Launch another" keeps it one press away.
- Sharing without a server: the honest model is a lock and a manifest in a folder the players already sync. The launcher shows whose PC runs the server and says plainly that permissions are enforced by the launcher, not by the files.
