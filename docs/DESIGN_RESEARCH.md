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
