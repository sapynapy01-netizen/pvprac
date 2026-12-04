# PvpRac Launcher – UI repair (branch `repair`, private test build)

## Changed
- Exact approved red-moon background, with a separate adjustable black overlay (Settings > Appearance > Background darkness, default 55%).
- 3D player (Home + Wardrobe): reliable drag rotation (ref-based pointer capture), vertical angle, wheel zoom, double-click / button reset,
  Classic/Slim arms (automatic from the account skin, manual override), base + outer skin layers, pose blending (eases to rest before the next pose),
  spin/jump on their own layer so they compose with the drag angle, cape toggle.
- Poses and cape keep playing with reduced-motion / "Animations off"; only decorative drift, fog and particles stop.
- Rebuilt to the Nocturne layout: Home, Versions, Instance (header, left card, tabs), Mods & Packs (toolbar tabs, filter panel, compact rows),
  Account dialog, Create version / Copy worlds, Notifications. Servers and Settings re-skinned (structure kept).
- Escape now closes dialogs. Themed checkboxes. Rail tooltips fixed.
- Game-launch overlay driven by the real launch state (label + progress); does not touch launching itself.
- Banners: base releases use the supplied art; every other release/patch/snapshot gets its own generated voxel-skyline picture.
- Practice / Quests / In-game / Client mods / HUD editor hidden (code kept).
- Updater: installer download is verified against GitHub's SHA-256 digest (fails closed). Not a signed-update scheme.

## Verified (headless Chromium, mocked backend, CI job "UI test")
- App renders, no JS errors on Home / Versions / Servers / Mods / Wardrobe / Settings / dialogs at 1280x800 and 1000x600.
- Drag rotation changes yaw; Idle/Walk/Run/Wave/Spin/Jump change computed transforms; poses still play under prefers-reduced-motion.
- Screenshots reviewed by eye for Home, Versions, Instance, Mods, Wardrobe, Settings, Account and Create dialogs.

## NOT verified (no Windows / real backend here)
- Installed Windows build, WebView2 rendering, display scaling, real Microsoft sign-in, real launch + overlay, real mod installs, servers.
- Updater upgrade from v0.5.0/v0.6.0. Persistence across restarts. Performance/CPU/GPU numbers.
- Servers page and Settings content were re-skinned, not rebuilt; old Tailwind styling may remain in nested sub-panels.

## 0.6.2 (private test build)
- PvpRac hexagon logo used in the top bar and launch overlay.
- Steve is the default skin and the default avatar; the top-bar account button shows your skin's head.
- Search box removed; notifications use a bell icon.
- Home: one full scene with the character centred, name tag above, account / version / Play bar at the bottom. No marketing text, no version chip. Last played rows use the version banner as a dark-tinted background.
- Custom modern dropdown replaces every native select.
- Red rail icons (no side bar / outline on the active item).
- Versions page: tabs with counts, search, large banner cards, wide Play now + gear, last-played time.
- Banners: bundled artwork (incl. the Nether picture) chosen per exact version with its own crop; generated skylines removed.
- Mods & Packs filters rebuilt with chips; page subtitles removed.
- Character: tighter overlay layers, Steve default, smoother wave.
- Console: launch time and playtime fall back to the game log when live stats are missing; Home playtime includes the running session.
- Not verified on Windows/WebView2; only the browser-based CI render was checked.

## 0.6.3 (private test build)
- Home restored to the familiar layout (hero, side panels, launch bar, last played, action buttons) and stretched to fill the window; bigger buttons; character scales with the hero.
- Scrolling over the skin no longer zooms it.
- Wave rebuilt: arm raised outward like the Dawn reference.
- Banners: art always matches the game generation (1.18 Deep Dark, 1.19 The Wild, 1.21 Trial Chambers…); each exact version gets its own crop, zoom, colour grade and glow.
- Mods filter overlap fixed (a CSS class clashed with Tailwind's "fixed").
- Versions: sort menu, played time on cards, "New version" card.

## 0.6.4
- Home: smaller text-free hero with the character centred and a name tag; no play bar, no playtime panel; Latest news column replaces the side panels; Last played shown as large Dawn-style cards.
- Versions page uses the same wide cards (no dashed new-version tile).
- Oldest version offered anywhere is 1.8.9 (list is newest first and ends at 1.8.9).
- Rail: larger icons, neutral until the page is open (then red); the hover label disappears when you press the icon.

## 0.6.5
- Update no longer opens a command-prompt window (the updater combined two process flags that made cmd open its own console; it now runs fully hidden).
- Sizing pass modelled on Dawn: larger text, 40–46 px buttons, 42 px inputs and tabs, bigger titles.
- Versions page: portrait cards with a tall banner, your logo as a tilted sticker in the corner, name, loader line, Play now + gear, last played / played time. Your logo replaces the Mojang art on every version.
- Home: no title; taller hero; shorter Last played rows.
- New version dialog: Vanilla / Fabric cards, version picker, name, copy worlds; all dialogs share the new header and footer.
- Rail labels disappear when you press an icon (global tooltip no longer reappears).
- Bell shows a dot when there is Minecraft news you have not opened.

## 0.6.6
- Home: character a little smaller and the hero capped at half the window height, with a taller newest-version row so the page stays filled.

## 0.6.7
- Home: the hero scene is now the fireplace video (looped, muted, pauses when the window is hidden).
- New version is a three-step wizard: Vanilla / Modded, version (big banner + "Other versions"), name and worlds. No plus icon, no snapshots switch.
- Mods & Packs rows are larger (64px icons, 19px titles, 42px Install button).
- Copy worlds list laid out properly (checkbox, name, version line, size).
- Settings gear redrawn; Home icon redrawn; active rail icon is orange on a grey tile.
- Default character repainted (black hair, white hoodie, black ripped pants).
- Player model: the sleeve layer now pivots exactly like the arm, so it no longer detaches while the arm moves.

## 0.6.8
- Active rail icons are red again; the app backdrop video is darker.

## 0.6.9
- Wardrobe rebuilt: Skins / Capes cards, skin grid with Add skin, search, Preview panel (Reset view, Cancel, Apply skin). Scene collection and the extra options are gone. Capes tab only for Microsoft accounts.
- New version: Modded now asks "Add PvpRac?" (With PvpRac recommended / Without).
- Rail icons: one icon family, one size, one stroke weight.
- Home character stands still (fixed pose, no rotation).

## 0.6.10
- Home character: relaxed standing pose (arms and feet slightly apart).

## 0.6.11
- Home character: straight-on view, camera at body height (no top of head), arms and feet splayed like the reference.

## 0.7.0
- New Store page and 36 animated cosmetics (12 categories x 3); Wardrobe rebuilt as Inventory / Skins / Capes with a loadout preview.
- Plain black background, smaller rail icons with an orange active state, Latest news cleared, wider leg stance.

## 0.7.1
- Real animated capes (4 textures) rendered in 3D on the player and as animated store cards; legs have a clear gap.

## 0.8.0
- Cosmetica block models (hats, auras, bags, arms) are rendered in 3D and attached to the player; pixel cosmetics are mounted on the body too.
- Home character waves and can be rotated; equipped cosmetics show on Home. Wardrobe preview uses the Home skin. Red ring removed.

## 0.8.1
- Removed all cosmetics except glasses and emotes; store item page with 3D preview on your own skin (Steve for offline); legs default; real Steve skin (legacy layout converted); rail icons red on grey, no tooltip overlay; no default cape on Home; Home welcome strip.

## 0.9.23 - Group chats, files, GIFs, emoji, voice; one PvpRac account per Minecraft account; update popup
- PvpRac sign-in is now per Minecraft account: each account (or none) has its own PvpRac session, so different accounts get different PvpRac IDs. An account with no PvpRac account offers "Create an account".
- PvpRac account window: plain rows (no banners), cleaner layout.
- Social: group chats (create, add people, leave with confirmation, max 12 people), emoji picker, file attachments (5 MB), GIFs (.gif files), pasted images, voice messages (microphone permission needed).
- Files go sealed (end-to-end encrypted) through the relay, which keeps them only a few hours; they are cached on this PC once opened.
- Updates: a new update while PvpRac is running asks "Do you want to update" (Yes / No). Opening PvpRac with an update waiting installs it without asking.
- Not verified on real devices: relay limits, microphone, update install.

## 0.9.22 - Account banners, confirm-to-switch, Social follows the account in use
- Account cards use the new picture with a black tilt; Add account is laid out like Create version with Online and Offline picture cards.
- Pressing an account card asks "Do you want to use this account?" and everything (top bar, Wardrobe, Social) follows at once.
- Social and chat now belong to the Minecraft account in use, online or offline, with no PvpRac sign-in needed. Friends and chats are kept per account.
- Only the PvpRac account window moves the account to another name (with confirmation). A name owned by another PvpRac account offers "Use another PvpRac account".
- The PvpRac account window and sign-in use banner cards.

## 0.9.21 - Accounts redesign, slim scrollbar, chat without a database
- Accounts page redesigned: search, cards with a generated banner and tilted head, selected tick, Skins button (opens Wardrobe > Skins with a back button) and a ... menu; Add account card opens the Microsoft/Offline window.
- PvpRac account settings are back in the account window, with confirmations (sign out, remove account).
- One slim scrollbar on every page: just a small rounded thumb on the right, no outline.
- Social no longer uses any database: friend requests and chat are end-to-end encrypted (ECDH + AES-GCM) and pass through the public ntfy.sh relay (`relay:post` / `relay:poll` in Rust).
  Messages wait on the relay for about 12 hours; history is kept on each PC.

## 0.9.20 - Social and Accounts pages, friend requests, real chat
- New **Social** page (rail + Home "Friends" button): Chats, Friends and **Requests** tabs, search, add by UID, unread badges (tab + rail), conversation view
  (Enter sends, Shift+Enter new line, 1000 characters, "Sending…", Not sent with Retry/Delete, newest message kept in view, day separators).
- Requests tab lists everyone who sent you a request (Accept / Decline) and the ones you sent (Cancel). Removing a friend asks "Are you sure" first.
- New **Accounts** page (rail + top-bar account chip + signed-in PvpRac button): PvpRac account (Sign out asks first), Minecraft accounts with
  Use this account / Transfer to this IGN / Remove (Remove asks first), Add Microsoft / Offline. The old account popup and Friends popup are gone.
- Friends, requests and chat go through the PvpRac Supabase project with the player's own sign-in (no server of ours). Run `supabase/social.sql` once.
  Network calls go through the Rust side (`pvapi:rest`, only `/rest/v1/` on the project's own address); the access token is refreshed automatically.

## 0.9.19 - PvpRac account owns your coins; friends by UID; sign-in fixes
- **Coins, cosmetics and rewards live on your PvpRac account**, not on the Minecraft name. Without a PvpRac account the Store, Rewards and Wardrobe ask you to sign in. Whatever a name already had (its Microsoft id, or an old Discord link) moves to the account the first time you sign in on it.
- **One IGN per PvpRac account.** The account is linked to one Minecraft name at a time. On another name it is locked with a **Transfer to this IGN** button (also in the PvpRac account window, which lists your names and shows which one is linked). A name can belong to only one PvpRac account on this PC. It is kept on this PC, since there is no server yet.
- **Discord link removed** from the Profile page (the PvpRac account replaces it).
- **Friends by UID**: paste a friend's UID (the Minecraft UUID on their Profile page; your own is shown and copyable at the top of the Social window). Premium players show their real name and skin from Mojang. Offline players are added by UID plus their name (checked against the UID). Saved on this PC.
- **Plain text** instead of the lettering picture in the top bar, Settings title and sign-in window; the sign-in window shows the PvpRac logo.
- **Animation options removed** from Settings and from Customize Home.
- **Sign-in**: a fixed return port (53682-53691) so the exact return address can be allowed in Supabase, a **Copy link** / **Open again** / **Cancel** row while the browser is open (for people who close the tab), and clearer errors.

## 0.9.18 - Friends, account button, wordmark, rounder Home buttons
- **Home buttons** are fully curved pills with a clear gap under the Last played card, and a new **Friends** button sits below them. The scene is a little shorter (400px) to make room. The customize pencil is the same grey as the other buttons, a square with a small curve.
- **Friends / Social window** (Chats and Friends tabs, search, + to add by Minecraft name, remove, make bigger, minus to close). It opens from the Friends button on Home. Friends are saved on this device only until PvpRac servers launch; Chats says that chat is not live yet.
- **Create account** button in the top bar opens the PvpRac account screen with **Google** and **Discord** (the only two sign-in options), plus a Sign in / Create switch. Sign-in goes through your Supabase project in the system browser (PKCE, no secret in the launcher). Once signed in the button shows your name and the dialog has Sign out. Discord starts working as soon as its client id and secret are added in Supabase.
- **PvpRac wordmark** (your filled lettering with the crossed swords) replaces the plain "PvpRac" text in the top bar, the sign-in screen and the Settings title.

## 0.9.17 - Home: scene + news column, tall Last played card
- **No big Play button in the scene any more** (and no version switcher): the scene is just the character, name tag and the customize pencil, over your cave picture. It is narrower now and leaves room on the right.
- **Latest news column** on the right (Dawn style). It shows an empty message until PvpRac has its own news; the Mojang feed stays off (`SHOW_NEWS` in `src/lib/news.ts`).
- **Last played** under the scene is a tall card (like Dawn): big icon, big name, the version and when it was played, a grey Play button (same grey as every other button), a Stop button while the game runs, and the version settings button. Before anything has been played it shows the selected version. Under it: Manage all versions, New version, Add mods.
- **Coins removed from Home** for now (the balance is on the Rewards and Store pages).

## 0.9.16 - Home mixed from Fast Client and Dawn, cave banner
- **Home**: the Play control is a big Launch block right under the character (like Fast Client): a large Play button that shows the version's name, an arrow that opens a list to switch version, and the version settings button (Stop appears while the game runs). Under the scene: **Last played** (one big row, like Dawn's library) and three buttons: Manage all versions, New version, Add mods. Nothing else, so the page stays clean.
- **Background**: your cave picture (full resolution, high-quality WebP). It drifts very slowly while Animations are on.
- **Banners removed** from the Versions, Clips and Store pages (they are plain titles again).
- Removed from Home: the right column, the chip row, the shield/daily/memory/tune-up cards (the daily reward is on Rewards, memory in Settings, the mod warning still pops up by itself).

## 0.9.15 - Home redesign
- **New Home background**: the fireplace video is gone. Home now uses the Minecraft cinema picture (the crowd of characters in the red seats). It drifts very slowly while animations are on and is still otherwise. No version uses this picture as its banner any more (1.12 got another one).
- **Whole Home layout redone**: the right column is removed. The character stands in the middle, with the name tag above and a slim version dock at the bottom centre (version icon, name, last played, Play, settings). Customize Home is the pencil in the bottom-right corner, the coin balance is top-right.
- **Last played**: under the scene there is one card, the version you played last, with its own Play button. "Manage all versions" and "New version" sit in its header. (The mod shield, daily reward, memory slider and PvP tune-up cards are no longer on Home; the shield warning still pops up on its own, the daily reward is on the Rewards page and memory is in Settings.)

## 0.9.14 - instant warning, harder scanner, new Home and art
- **Instant warning**: every profile's mods are checked when the launcher opens and whenever you come back to it, so a cheat jar you dropped in while it was closed is switched off and the warning is on screen straight away. No need to open the Mods page. They are checked once more right before the game starts.
- **Scanner**: looks inside jars that sit inside a jar (Fabric's jar-in-jar folder, or a payload hidden under a data-looking name), reports an archive that lists one file name twice (a trick that shows scanners different code than the game loads), and follows sub-folders of `mods`. Links in `mods` are ignored.
- **Launch arguments**: `-javaagent`, `-agentpath`, `-agentlib`, `-Xbootclasspath`, `-Dfabric.addMods` and similar arguments from the custom Java arguments are removed (with a notice). `JAVA_TOOL_OPTIONS`, `_JAVA_OPTIONS`, `JDK_JAVA_OPTIONS` and `JAVA_OPTS` are removed from the game's environment, and on Java 21+ the game starts with `-XX:-EnableDynamicAgentLoading`, so nothing can attach itself to the running game as an agent.
- **Fewer false alarms**: a mod that only looks odd (never a cheat client) is checked against Modrinth by its file hash (only the hash is sent; Settings > Performance > Mod safety turns it off). Published mods are left alone.
- **Home**: the selected version is now one big Play block in the hero (name, version, last played, playtime, Play / Launch another / Stop, settings). Other versions are a row of small cards with their own Play button. A "Mod shield" card shows what the last check covered. The character moved right so nothing covers it.
- **Faster open**: the window is shown as soon as the first screen has painted (with a safety net), so it opens drawn instead of empty.
- **Game memory** card on Home: one slider for the selected version (its own setting if it has one, otherwise the launcher-wide one), with a plain note (low / good for PvP / very high).
- **PvP tune-up** card on Home (only shown when there is something to say): reads the version's `options.txt` and points out VSync on, a frame cap under 120 and raw mouse input off, each with a Fix button. Changes are made only while the game is closed, and Undo restores the original values.
- **New generated art** (no third-party images, made by `tools/genart.py`): a night landscape banner with a portal and a square moon at the top of Versions (with the total playtime), and a spotlit pedestal stage behind the character in the Wardrobe preview. Version art now also shows softly inside the Home Play block and cards.
- Research behind this release: `reports/Launcher UI and anticheat hardening.md`.

## 0.9.13 - scanner knows the cheat-framework vocabulary
- Cheat clients share a set of telltale names in their code (module settings, friend lists, silent rotation, movement prediction, crystal placing). Five or more of them in one jar now count as a cheat framework, even when every class is renamed.

## 0.9.12 - scanner reads the code, not only the names
- The mod scanner now reads the compiled code of each jar (strings and library calls in its class files). Obfuscated cheats and loaders are found by what they do (Java-agent plus class-loading, a list of combat module names), not by what their classes are called.
- Obfuscated class names alone no longer count against a mod; they only back up other evidence.

## 0.9.11 - scanner reads jars the way Java does
- The mod scanner could not open some jars (made with odd extra fields in the zip header, which Java accepts) and skipped them, so a loader like Doomsday slipped through. It now falls back to a tolerant reader that follows the central directory like the JVM, and reports a file that starts like a zip but cannot be read at all.

## 0.9.10 - cheat client scanner
- Mod jars are scanned when a profile's mod list is opened and before every launch. Cheat clients (known ones, renamed ones, disguised ones, Java-agent loaders) are switched off (`.jar.disabled`, nothing is deleted) and a warning names them.
- `pvprac-launcher/blocklist.json` can add `ids`, `packages`, `sha256` to block and `allow` (sha256) for jars that are fine.

## 0.9.9 - launch state fix, sharing removed
- Fixed: after a normal (not Instant Launch) start the game stayed on "Starting" for ever, so "Launch another", the profile numbers (launches, sessions) and the play time never updated. The step that marks the game as playing was skipped for these launches.
- Server sharing is removed again (it was too risky). Servers are back to local-only.
- Clip player opens over the whole window and its volume slider has the right size.

## 0.9.8 - one launcher, Rewards, Clips, shared servers
- Only one PvpRac launcher can be open. Pressing "Allow" on the browser's "open PvpRac" prompt (or starting it again) brings the open window to the front instead of starting a second one.
- The "Launching ..." cover is gone. Starting the game no longer hides the launcher; the Play button shows the progress.
- While a game is running, the Play button becomes "Launch another" and starts one more copy (Stop stays next to it).
- Home: removed the stat chips (Played, Launches, Avg launch, Day streak), the This-week card and the quests card.
- Profile stats (launches, sessions, average launch, playtime) are now recorded by the launcher itself at the moment the game is really running and at exit, and pushed to the page live. Playtime no longer counts the time a hidden pre-launch waited.
- Mod and pack cards change colour when hovered instead of getting a border or underline.
- Quests are removed. The page is now **Rewards** with one daily reward on a 24-hour timer counted from the last claim (not midnight). The streak survives up to 48 hours. 20 coins on day 1, rising to 40 on day 15, and never more than 40 after.
- New **Clips** page: lists the videos in the game's clips folder; the player has play/pause, seek, volume (remembered), mute, non-destructive trim, delete (asks first) and a share link (`pvprac://clip/...`, placeholder until the mod is linked).
- Servers can be shared: the owner picks a synced folder (OneDrive, Dropbox, ...), accepts join requests and sets seven permissions per player (start, stop, restart, console, commands, files, backups). Whoever starts the server runs it on their own PC; stop/restart from another PC is sent to the PC that runs it. Names are unique inside a share.

## 0.9.7 - confirmations, calmer Home, faster start
- Unlinking Discord and removing an account now ask first: a centred dialog with a red cross "No, keep it" (focused first, so Enter never destroys anything) and a green tick "Yes, ...". Escape, a click outside, and Tab (kept inside the dialog) all behave.
- Home: the greeting and tagline are gone. Coins sit in the hero, a "This week" card shows real per-day play time, the quest list is the same one as the Quests page, and the right column hides rows by window height instead of clipping.
- Narrow windows (under 1180px wide) stack the Home columns instead of squeezing them.
- Launch: the jar scan is cached per file (size + time), the Microsoft login is warmed in the background when an account is selected, and a background asset download can no longer overwrite the "Running" state. The launch quest is counted when the game really runs, not when Play is pressed.
- The Home clock ticks every second only while "x seconds ago" is visible, otherwise every 20 seconds.

## 0.9.6 - Discord id owns the data, Home redesign, full-width pages
- Coins, cosmetics, quests and the daily streak are saved by Discord id whenever a Discord account is linked, for Microsoft and offline accounts alike. Linking a Microsoft account moves what it had to its Discord id; unlinking takes everything off the account (an offline account is locked again, a Microsoft account starts empty) and it all comes back when that Discord account is linked again. One Discord account can be linked to one account on this PC.
- Pages fill the window: the centred 1250px column that left a gap beside the rail is gone; every page starts next to the rail and reaches the right edge (capped at 1880px on very wide screens).
- Home redesigned: a greeting row, three stat chips on the hero (play time, launches, day streak), the account type under the name, and a right column with the daily reward (seven tiles, claim button), the next three quests with progress (a finished one can be claimed right there) and the latest news. An offline account without Discord sees a "Link Discord" card instead.
- Name tag background is a light, see-through black with a blur, so the scene shows through.
- The gear on the Last played card is the standard settings icon (the hand-drawn one looked broken). The subtitle no longer says "Not played yet" next to a play time.
- The arrow on the account chip in the title bar is removed.

## 0.9.5 - profile, per-account coins and cosmetics
- The name tag on Home is one line, sits higher above the head and opens the player profile. It carries no hint text; the button label says what it does for screen readers.
- The coin pill on Home is a button that opens Quests. The coin icon is a plain gold coin with no letter.
- New Profile page: the account's 3D skin, name, account type, Discord link, UUID, play time, launches, average / fastest launch time, sessions, longest session, a launch-time chart, most played versions, wardrobe and coin summaries.
- Coins, owned cosmetics, quests and the daily streak now belong to an identity: a Microsoft account (by UUID) or the Discord account linked to an offline account. An offline account without a link sees "Link Discord" instead of coins, and the Store, Quests and Wardrobe inventory ask for the link. Another offline account on the same PC never sees what a linked one unlocked, and one Discord account can be linked to only one offline account.
- Limits: everything is stored on this device only. The link reads the Discord app signed in on this PC; it shows which Discord account is on this PC and is not proof of who is at the keyboard. Launch and session statistics count from this version on; play time is the launcher's existing per-version total.

## 0.9.4 - coins, Quests, Home backgrounds, banner Settings
- **Glasses are gone.** The Glasses category and every pair of glasses were removed from the Wardrobe, the Store and the 3D character. Saved loadouts that had glasses equipped are cleaned up on load.
- **Customize Home has a Background tab again** (Character / Background). The PvpRac fireplace scene is the default and stays the default: it is the first card, selected, and "Reset to Default" returns to it. Your own Image and Animated (WebP / GIF) backgrounds are optional extras, saved on this PC.
- **Home:** the last-played settings icon beside Play is now a proper square button; the "View all" chip is no longer clipped; the player's name sits above the character (with a small "Go to Wardrobe" hint); a coin balance is in the top right. There is no Trade button.
- **Coins** have a hand-made pixel-art coin icon (16x16, drawn for PvpRac) used everywhere a balance or a price is shown.
- **Quests** (new page, icon below Store): a 7-day daily reward with a streak (20, 30, 40, 50, 60, 80, 150 coins), four daily quests and seven starter quests. Quests finish by themselves from real launcher events: launching the game, minutes the game stays open, installing a mod, creating a version, equipping a cosmetic, buying in the Store, saving Customize Home. Finished quests pay coins when you press Claim.
- **Connect Discord quest:** the launcher asks the Discord desktop app on this PC which account is signed in (a local check, no login window, no token). If Discord is not running it says so. This links the Discord app on this PC, it is not an online account link.
- **Settings, rebuilt:** opens on a wall of banner tiles (one per category) that show what is currently set; each category opens as its own page with a banner header and a chip row to jump between categories. Search also matches the settings inside a category (try "memory" or "fullscreen"). Every existing setting is kept. New switch: **Fast Play** (Performance), which controls the launcher's existing "get the selected version ready before you press Play" feature; it had no switch in Settings before. Fixed the licenses text, which said the launcher was built with Electron (it is Tauri).
- Store: the Aurora Nights banner now features the Vampire Hat instead of the Binary Aura, which showed as a single small green dot.
- Fixed in Settings: the memory, UI-scale and resolution number boxes stretched across the whole row and squeezed their sliders; the licenses text named Electron instead of Tauri.
- **While the game runs** the launcher now pauses the Home video and the 3D animations, so it does not compete with the game for the GPU.

### Not verified
- The Rust change (Discord check) is only compiled by CI; it has not been run against a real Discord app, and nothing here has been run on Windows.
- Coins and quest progress live on this device only (like the Store), so they can be edited by someone who knows how. They become real when PvpRac servers exist.
- Launch speed and FPS were not measured: there is no Minecraft install here. See the audit notes in the release message.

## 0.9.3 - grey details, Traveller Pack bag, Home without scrolling
- Dropdowns (Create version "Other versions", Versions "Recently played", Settings): #303030 fill with #525252 border at rest, lighter grey on hover, light grey border when open. The maroon hover border came from a leftover tint (`#5a3340`) the 0.9.2 colour pass missed; every leftover maroon tint in the stylesheet is now grey.
- Tabs, pills and filters (Versions Pinned / Vanilla / Fabric, Mods Modpacks / Resource Packs / Shader Packs, Wardrobe, Settings): normal colour #303030 on #525252, hover #3a3a3a, selected #454545 with a light border.
- Search boxes (Mods, Versions, Wardrobe, Store): #303030 on #525252; one text size; the magnifier is grey, 1.15 x the text size (16 px) and centred on the text line. The Mods box now uses the same component as the others instead of an absolutely placed icon.
- Account chip in the title bar: a little darker than the buttons (#202020 on #3a3a3a). Account dialog tabs (Microsoft / Offline): dark.
- Wardrobe "Equipped" button: green.
- Create version: the Name field is gone; names are always generated ("Fabric 1.21.4", "Vanilla 1.21.4").
- Home never scrolls and has no scrollbar. The old minimum height was 11 px taller than the window, which is what produced the scroll line. The hero now takes the height that is left; on short windows fewer "Last played" rows are shown, and under 1181 px width the news column is hidden (the bell still opens news).
- Traveller Pack bag: the model.json from Cosmetica was already what the launcher had, but the bag floated 4 units behind the back and sat 1.5 units low. It is now anchored on the torso's back face and centred on the torso; shoulder straps are lifted 2 px so a skin's jacket layer cannot hide them.

## 0.9.2 - grey chrome, fireplace-only Home background
- **No red accent in the interface.** Every button is one grey (fill #303030, border #525252), primary buttons (Play, New version, Save, Install...) included. Hover is a lighter grey. Selected tabs/chips/cards are marked with a lighter border and white text; the active side-rail icon is white; toggles, check badges, the pencil button and the dialog icon are grey. Red is kept only for errors, delete confirmations and the "Not included" marks.
- **Customize Home** now only chooses the character pose. The Background tab is gone: no Animate switch, no Animated or Image upload, no other scenes. The Home background is the fireplace, as before. (Anything stored by the 0.9.1 upload feature is cleared on start.)
- **Removed the rising particles** from the Home hero.
- **Removed the page-name label** (HOME, VERSIONS ...) from the title bar.
- Store: the "Back to Store" and "Hide cosmetic" buttons use the same grey; the preview-store note is grey.
- Test: a "no red" scan runs on every page and the Customize Home dialog; button, tab and hover colours are checked against the reference greys.

## 0.9.1 - one design system, bigger Customize Home, upload your own Home background
- **Design system for the whole launcher.** Neutral greys (#0a0a0a app, #141414 cards, #171717 dialogs, #262626 buttons) instead of tinted blacks; one 8-px spacing grid; 40 px controls, 48 px main actions; radii 10 / 14 / 16.
- **Buttons.** Normal buttons use the reference greys (fill #262626, border #404040). Hover = a lighter grey (#303030 / #525252). No red border, red underline, lift or glow on hover anywhere (buttons, tabs, chips, cards, inputs, selects, rail, Settings sidebar, Wardrobe tabs, Servers, Mods, profile page). Red is used for the primary action and for the *selected* state only. Focus ring is neutral.
- **Tabs / chips / filters** share one look (grey, red-tinted when selected). The red underline on the selected Wardrobe tab is gone. Settings sidebar selection is a quiet grey tile with a red icon.
- **Same margins on every page** (32 px top, 40 px sides). Servers and the framed pages no longer sit 16 px further in than Home / Versions.
- **Account chip** in the title bar is bigger: 44 px tall, 32 px head, name and chevron.
- **Customize Home** is bigger (940 px wide, taller preview, pose cards about 118 x 200 with larger characters).
- **Background tab** now has three cards: *Scene* (the four built-in scenes + an Animate switch), *Image* (PNG, JPEG or WebP, up to 16 MB) and *Animated* (GIF or animated WebP, up to 32 MB). The animated background is free for everyone. Files are checked for type and size, a still WebP is refused on the Animated card, drag-and-drop works, and uploads are stored on this PC (IndexedDB), never uploaded anywhere. With "Animations: off" an animated background shows its first frame.
- Store coin pill, Equip buttons and the Wardrobe use the same grey/red rules (no more green Equip or orange pill).

## 0.9.0
- Pencil button on the Home hero (replaces the wardrobe icon) opens "Customize Home": live preview, Character and Background tabs, Reset to Default / Cancel / Save.
- Poses: Swagger, Easy, Radiant, Stride, Lean, Wave and Random (a new pose each launch). Each is built from the same joints (hips, neck, arms, legs)
  with its own slow cycle; the character never travels. Pose and background are remembered.
- Home background can be the fireplace video or one of the three scenes.

## 0.8.6
- Wave pose is now a layered, smoother motion on one 1.5 s cycle: hips (upper body leans and turns slightly), neck (head, hat and glasses pivot at
  the neck and follow the body a moment later), hanging arm (loose pendulum swing), waving arm (real waving beat with a slight twist, plus a counter-swing
  so the hand stays steady). Legs and feet never move. Worn items split into body (aura, back) and head (hat, glasses, emote) so they follow the right part.

## 0.8.5
- Wave pose reworked from a reference clip: the whole upper body (head, torso, arms, worn cosmetics, cape) now sways from the hips about 12 degrees
  end to end, one cycle per second, while the legs stay in place. The raised arm swings against the lean so the hand moves less than the head.
  Model split into a legs group and an `.upper` group to make this possible.

## 0.8.4
- Legs now match the reference pose: they hang from the hips angled 4 degrees outward, with a small gap at the hips that widens towards the feet. The old
  pose rotated the legs the wrong way (towards each other) so they crossed and looked broken. Applies to every 3D player when it is not walking or running.

## 0.8.3
- Fixed the glitchy overlay bars (dark / cyan / purple slivers at the waist, collar and shoulders) on every player preview. The outer layer
  (hat, jacket, sleeves, pants) is slightly larger than the body, but its texture was not scaled with it, so each face also showed a strip of the
  neighbouring part of the skin. Each face now maps exactly to its own region.
- Default Steve is your supplied classic skin (unchanged pixels, bundled as 64x64).

## 0.8.2
- Restored the supplied Cosmetica capes, hats, auras, bags and arms; only my own pixel cosmetics except glasses/emotes stay removed. All items unlocked for testing.
- Account skin used everywhere (Home, store item page, wardrobe); heads in account list and Home; glasses hug the face; store cards 3 per row; classic Steve default fixed in backend too; Ashcon fallback for skin lookups by name.
