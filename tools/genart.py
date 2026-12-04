"""Generates the launcher's own background art (no third-party images): a night landscape for the Versions page and a lit stage for the character.
Run: python3 tools/genart.py  ->  src/assets/nocturne/versions-bg.svg, stage-bg.svg"""
import random, math, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'nocturne')

def ridge(rnd, w, base, amp, step, seed_shift=0):
    """A blocky mountain line: heights change in whole blocks, like terrain made of cubes."""
    pts, h, x = [], base, 0
    while x <= w + step:
        h += rnd.choice([-2, -1, -1, 0, 0, 1, 1, 2]) * step * 0.55
        h = max(base - amp, min(base + amp, h))
        pts.append((x, round(h / step) * step))
        x += step
    d = f'M0 {pts[0][1]}'
    for i, (x, y) in enumerate(pts):
        if i: d += f'H{x}'      # horizontal to the next column
        if i + 1 < len(pts): d += f'V{pts[i+1][1]}'
    return d

def tree(x, y, s, col, col2):
    t = s
    return (f'<rect x="{x - t*0.5}" y="{y - t*3}" width="{t}" height="{t*3}" fill="{col2}"/>'
            f'<rect x="{x - t*2}" y="{y - t*5}" width="{t*4}" height="{t*2}" fill="{col}"/>'
            f'<rect x="{x - t*1.5}" y="{y - t*7}" width="{t*3}" height="{t*2}" fill="{col}"/>'
            f'<rect x="{x - t}" y="{y - t*8.5}" width="{t*2}" height="{t*1.5}" fill="{col}"/>')

def versions():
    rnd = random.Random(14)
    W, H = 1600, 900
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
         '<defs>'
         '<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#06060a"/><stop offset=".55" stop-color="#150d14"/><stop offset="1" stop-color="#5a1f20"/></linearGradient>'
         '<radialGradient id="moon"><stop stop-color="#f3d9c8" stop-opacity=".55"/><stop offset=".45" stop-color="#d9824f" stop-opacity=".16"/><stop offset="1" stop-color="#d9824f" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="portal"><stop stop-color="#b57bff" stop-opacity=".75"/><stop offset=".5" stop-color="#6a2bd6" stop-opacity=".25"/><stop offset="1" stop-color="#6a2bd6" stop-opacity="0"/></radialGradient>'
         '<linearGradient id="pf" x2="0" y2="1"><stop stop-color="#a66bff"/><stop offset="1" stop-color="#4b1aa8"/></linearGradient>'
         '<linearGradient id="fog" x2="0" y2="1"><stop stop-color="#9a8f9c" stop-opacity="0"/><stop offset=".5" stop-color="#9a8f9c" stop-opacity=".16"/><stop offset="1" stop-color="#9a8f9c" stop-opacity="0"/></linearGradient>'
         '<filter id="b8"><feGaussianBlur stdDeviation="8"/></filter><filter id="b24"><feGaussianBlur stdDeviation="24"/></filter></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']
    for _ in range(170):
        x, y = rnd.randrange(W), rnd.randrange(int(H * 0.55)); s = rnd.choice([2, 2, 3, 4])
        o.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#fff" opacity="{rnd.uniform(.12, .6):.2f}"/>')
    # moon: a square, because everything here is made of blocks
    o.append('<ellipse cx="1180" cy="190" rx="360" ry="300" fill="url(#moon)"/>')
    o.append('<rect x="1130" y="140" width="100" height="100" fill="#efe1d5" transform="rotate(-8 1180 190)"/>')
    for (dx, dy, w, h, a) in [(1140, 150, 28, 28, .18), (1190, 196, 36, 22, .16), (1160, 212, 22, 22, .14)]:
        o.append(f'<rect x="{dx}" y="{dy}" width="{w}" height="{h}" fill="#b9a89b" opacity="{a}" transform="rotate(-8 1180 190)"/>')
    # far, middle, near ridges
    o.append(f'<path d="{ridge(rnd, W, 560, 90, 40)}V{H}H0Z" fill="#2a1a2c"/>')
    o.append(f'<path d="{ridge(rnd, W, 640, 80, 32)}V{H}H0Z" fill="#1a1022"/>')
    # the portal on the middle ridge, right third
    px, py = 1010, 470
    o.append(f'<ellipse cx="{px + 60}" cy="{py + 100}" rx="260" ry="220" fill="url(#portal)" filter="url(#b24)"/>')
    o.append(f'<rect x="{px}" y="{py}" width="120" height="200" fill="#120c1c"/>')
    o.append(f'<rect x="{px + 24}" y="{py + 24}" width="72" height="152" fill="url(#pf)" opacity=".92"/>')
    for i in range(7):
        o.append(f'<rect x="{px + 24}" y="{py + 24 + i * 22 + rnd.randrange(6)}" width="72" height="3" fill="#e1c8ff" opacity="{rnd.uniform(.08, .3):.2f}"/>')
    for i in range(14):
        o.append(f'<rect x="{px + rnd.randrange(10, 110)}" y="{py + rnd.randrange(-120, 190)}" width="4" height="4" fill="#d9b8ff" opacity="{rnd.uniform(.3, .85):.2f}"/>')
    # fog bands
    for y, hh in [(560, 120), (690, 150)]:
        o.append(f'<rect x="0" y="{y}" width="{W}" height="{hh}" fill="url(#fog)" filter="url(#b8)"/>')
    # near ridge with trees
    o.append(f'<path d="{ridge(rnd, W, 760, 70, 48)}V{H}H0Z" fill="#0b090f"/>')
    for x in sorted(rnd.sample(range(20, W - 20, 36), 26)):
        s = rnd.choice([8, 10, 12]); o.append(tree(x, rnd.choice([780, 800, 830]), s, '#0a0810', '#07060a'))
    # drifting blocks
    for _ in range(12):
        x, y, s = rnd.randrange(80, W - 80), rnd.randrange(80, 560), rnd.choice([10, 14, 18, 24])
        o.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#2a1d2e" opacity=".85"/><rect x="{x}" y="{y}" width="{s}" height="{s*0.28:.1f}" fill="#4d3858" opacity=".9"/>')
    # embers
    for _ in range(46):
        x, y = rnd.randrange(W), rnd.randrange(300, H); o.append(f'<rect x="{x}" y="{y}" width="3" height="3" fill="#ff9d57" opacity="{rnd.uniform(.15, .6):.2f}"/>')
    o.append('</svg>')
    return '\n'.join(o)


def hero():
    """A wide banner for the top of the Versions page (the portal and the moon sit where the page header leaves room for them)."""
    rnd = random.Random(21)
    W, H = 1600, 280
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">',
         '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#07070c"/><stop offset=".6" stop-color="#1a0f17"/><stop offset="1" stop-color="#5c2221"/></linearGradient>'
         '<radialGradient id="moon"><stop stop-color="#f3d9c8" stop-opacity=".6"/><stop offset=".5" stop-color="#d9824f" stop-opacity=".18"/><stop offset="1" stop-color="#d9824f" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="portal"><stop stop-color="#b57bff" stop-opacity=".8"/><stop offset=".55" stop-color="#6a2bd6" stop-opacity=".25"/><stop offset="1" stop-color="#6a2bd6" stop-opacity="0"/></radialGradient>'
         '<linearGradient id="pf" x2="0" y2="1"><stop stop-color="#b883ff"/><stop offset="1" stop-color="#4b1aa8"/></linearGradient>'
         '<linearGradient id="fade" x2="0" y2="1"><stop offset=".6" stop-color="#0a0a0a" stop-opacity="0"/><stop offset="1" stop-color="#0a0a0a"/></linearGradient>'
         '<filter id="b20"><feGaussianBlur stdDeviation="20"/></filter></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']
    for _ in range(90):
        x, y = rnd.randrange(W), rnd.randrange(150); s = rnd.choice([2, 2, 3])
        o.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#fff" opacity="{rnd.uniform(.15, .65):.2f}"/>')
    o.append('<ellipse cx="1290" cy="84" rx="260" ry="190" fill="url(#moon)"/>')
    o.append('<rect x="1252" y="46" width="76" height="76" fill="#efe1d5" transform="rotate(-8 1290 84)"/>')
    for (dx, dy, w, h, a) in [(1262, 58, 20, 20, .2), (1296, 90, 26, 16, .18)]:
        o.append(f'<rect x="{dx}" y="{dy}" width="{w}" height="{h}" fill="#b9a89b" opacity="{a}" transform="rotate(-8 1290 84)"/>')
    o.append(f'<path d="{ridge(rnd, W, 190, 34, 32)}V{H}H0Z" fill="#2c1b2e"/>')
    o.append(f'<path d="{ridge(rnd, W, 220, 26, 28)}V{H}H0Z" fill="#1c1124"/>')
    px, py = 860, 96
    o.append(f'<ellipse cx="{px+48}" cy="{py+80}" rx="190" ry="130" fill="url(#portal)" filter="url(#b20)"/>')
    o.append(f'<rect x="{px}" y="{py}" width="96" height="160" fill="#120c1c"/><rect x="{px+20}" y="{py+20}" width="56" height="120" fill="url(#pf)" opacity=".95"/>')
    for i in range(6):
        o.append(f'<rect x="{px+20}" y="{py+20+i*19+rnd.randrange(5)}" width="56" height="3" fill="#e1c8ff" opacity="{rnd.uniform(.1,.32):.2f}"/>')
    for _ in range(12):
        o.append(f'<rect x="{px+rnd.randrange(6,90)}" y="{py+rnd.randrange(-70,150)}" width="4" height="4" fill="#d9b8ff" opacity="{rnd.uniform(.3,.85):.2f}"/>')
    o.append(f'<path d="{ridge(rnd, W, 252, 18, 40)}V{H}H0Z" fill="#0b090f"/>')
    for x in sorted(rnd.sample(range(10, W - 10, 40), 22)):
        s = rnd.choice([6, 7, 9]); o.append(tree(x, rnd.choice([262, 270]), s, '#0a0810', '#07060a'))
    for _ in range(24):
        x, y = rnd.randrange(W), rnd.randrange(120, H); o.append(f'<rect x="{x}" y="{y}" width="3" height="3" fill="#ff9d57" opacity="{rnd.uniform(.15,.6):.2f}"/>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#fade)"/></svg>')
    return '\n'.join(o)


def scene(anim=True):
    """The default Home background: a bright Minecraft-style sunrise. Pink and gold sky, a low sun, misty blocky forest in layers,
    big leaf blocks framing both sides, lime grass on dirt, flowers and bees. The middle stays open for the character."""
    rnd = random.Random(7)
    W, H, U = 1800, 900, 20
    gy = 700
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">']
    css = ''
    if anim:
        css = ('<style>@media(prefers-reduced-motion:no-preference){'
               '.sun{animation:sun 7s ease-in-out infinite;transform-origin:520px 250px}@keyframes sun{0%,100%{opacity:.85;transform:scale(1)}50%{opacity:1;transform:scale(1.06)}}'
               '.cl{animation:cl 120s linear infinite alternate}@keyframes cl{from{transform:translateX(-90px)}to{transform:translateX(110px)}}'
               '.bee{animation:bee 6s ease-in-out infinite}@keyframes bee{0%,100%{transform:translate(0,0)}25%{transform:translate(26px,-14px)}50%{transform:translate(52px,4px)}75%{transform:translate(20px,12px)}}'
               '.mote{animation:mote 9s ease-in-out infinite}@keyframes mote{0%,100%{opacity:0;transform:translate(0,0)}50%{opacity:.9;transform:translate(10px,-24px)}}'
               '}</style>')
    o.append('<defs>' + css +
        '<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#f2a7c3"/><stop offset=".34" stop-color="#f7bfb6"/><stop offset=".6" stop-color="#fbd9a6"/><stop offset=".78" stop-color="#fde9a2"/></linearGradient>'
        '<radialGradient id="sunglow" cx=".5" cy=".5" r=".5"><stop stop-color="#fffbe0"/><stop offset=".18" stop-color="#fff2a6" stop-opacity=".95"/><stop offset=".5" stop-color="#ffd37a" stop-opacity=".35"/><stop offset="1" stop-color="#ffd37a" stop-opacity="0"/></radialGradient>'
        '<linearGradient id="mist" x2="0" y2="1"><stop stop-color="#fff3c9" stop-opacity="0"/><stop offset="1" stop-color="#fff3c9" stop-opacity=".55"/></linearGradient>'
        '<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".62" stop-color="#3a1a2a" stop-opacity="0"/><stop offset="1" stop-color="#3a1a2a" stop-opacity=".38"/></radialGradient>'
        '<filter id="b8"><feGaussianBlur stdDeviation="8"/></filter></defs>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
    # sun: big soft glow plus a square sun block, low on the left
    o.append('<g class="sun">' if anim else '<g>')
    o.append('<circle cx="520" cy="250" r="480" fill="url(#sunglow)"/>')
    o.append('<rect x="480" y="210" width="80" height="80" fill="#fffbe6"/><rect x="470" y="220" width="100" height="60" fill="#fffbe6" opacity=".6"/><rect x="490" y="200" width="60" height="100" fill="#fffbe6" opacity=".6"/>')
    o.append('</g>')
    # pixel cloud bands
    def cloud(cx, cy, n, col, op, cls):
        g = [f'<g class="{cls}" opacity="{op}" fill="{col}">' if anim else f'<g opacity="{op}" fill="{col}">']
        for k in range(n):
            g.append(f'<rect x="{cx + k * U}" y="{cy + rnd.choice([0, 0, -U])}" width="{U}" height="{U}"/>')
        for k in range(1, n - 1):
            g.append(f'<rect x="{cx + k * U}" y="{cy + U}" width="{U}" height="{U}"/>')
        g.append('</g>'); return ''.join(g)
    for (cx, cy, n, col, op) in [(120, 120, 14, '#fff', .55), (900, 70, 18, '#fff', .5), (1350, 190, 16, '#ffe3ec', .55), (300, 260, 12, '#ffe9cf', .5), (1000, 300, 14, '#fff6d8', .5), (1600, 80, 9, '#fff', .5)]:
        o.append(cloud(cx, cy, n, col, op, 'cl'))
    # tree helper: a blocky tree made of a trunk and stacked leaf blocks
    def tree(x, base, h, w, trunk, leaves, edge, op=1.0):
        g = [f'<g opacity="{op}">']
        g.append(f'<rect x="{x - U}" y="{base - h}" width="{U * 2}" height="{h}" fill="{trunk}"/>')
        top = base - h
        rows = max(3, h // U // 2)
        for r in range(rows):
            span = (w // U) - (abs(r - rows // 2) if r > rows // 2 else 0) * 2
            span = max(3, span)
            for c in range(span):
                cx = x - span * U // 2 + c * U
                cy = top - (rows - r) * U + 3 * U
                col = rnd.choice(leaves)
                g.append(f'<rect x="{cx}" y="{cy}" width="{U}" height="{U}" fill="{col}"/>')
                if edge and (c in (0, span - 1) or r == 0):
                    g.append(f'<rect x="{cx}" y="{cy}" width="{U}" height="{U}" fill="none" stroke="{edge}" stroke-width="3" opacity=".55"/>')
        g.append('</g>'); return ''.join(g)
    # far forest (misty, pale gold-green), mid forest, then the ground
    for x in range(40, W, 150):
        o.append(tree(x + rnd.randrange(-30, 30), 640, rnd.choice([170, 200, 230]), rnd.choice([160, 200, 240]), '#c8b76a', ['#d9d286', '#cfc974', '#e0d98f'], None, .55))
    o.append(f'<rect x="0" y="560" width="{W}" height="140" fill="url(#mist)"/>')
    for x in range(10, W, 190):
        o.append(tree(x + rnd.randrange(-40, 40), 690, rnd.choice([180, 220, 260]), rnd.choice([200, 240, 280]), '#8a7a3a', ['#b8b23c', '#a9a732', '#c4bd46'], '#e6e46a', .85))
    # rolling ground blocks on both sides, flat in the middle for the character
    def ground(x0, x1, top):
        for gx in range(x0, x1, U):
            o.append(f'<rect x="{gx}" y="{top}" width="{U}" height="{H - top}" fill="#6e3f33"/>')
    def lawn(x0, x1, top):
        o.append(f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{U + 6}" fill="#8fd626"/><rect x="{x0}" y="{top}" width="{x1 - x0}" height="8" fill="#c6ff4a"/><rect x="{x0}" y="{top + U}" width="{x1 - x0}" height="6" fill="#4f8a14"/>')
    steps = [(0, 360, gy - 60), (360, 760, gy), (760, 1180, gy + 0), (1180, 1500, gy - 40), (1500, 1800, gy - 100)]
    for (x0, x1, top) in steps:
        ground(x0, x1, top)
    # dirt texture
    for (x0, x1, top) in steps:
        for gx in range(x0, x1, U):
            for gyy in range(top + U + 6, H, U):
                v = rnd.random()
                if v < .32: o.append(f'<rect x="{gx}" y="{gyy}" width="{U}" height="{U}" fill="#5c342a" opacity=".7"/>')
                elif v < .5: o.append(f'<rect x="{gx}" y="{gyy}" width="{U}" height="{U}" fill="#82503f" opacity=".7"/>')
                elif v < .54: o.append(f'<rect x="{gx + 4}" y="{gyy + 4}" width="{U - 8}" height="{U - 8}" fill="#9a8f86" opacity=".7"/>')
    for (x0, x1, top) in steps:
        lawn(x0, x1, top)
    # grass tufts and flowers
    for x in range(10, W, 70):
        top = [t for (a, b, t) in steps if a <= x < b][0]
        if rnd.random() < .55:
            o.append(f'<rect x="{x}" y="{top - 14}" width="6" height="14" fill="#6bb21c"/><rect x="{x + 8}" y="{top - 22}" width="6" height="22" fill="#7fc923"/><rect x="{x + 16}" y="{top - 10}" width="6" height="10" fill="#6bb21c"/>')
    for x in (150, 560, 1010, 1290, 1560):
        top = [t for (a, b, t) in steps if a <= x < b][0]
        c = rnd.choice(['#e63b5a', '#ff8fb0', '#ffd24a'])
        o.append(f'<rect x="{x + 8}" y="{top - 30}" width="4" height="30" fill="#3d7d18"/><rect x="{x}" y="{top - 40}" width="20" height="14" fill="{c}"/><rect x="{x + 6}" y="{top - 46}" width="8" height="26" fill="{c}"/><rect x="{x + 7}" y="{top - 36}" width="6" height="6" fill="#fff2a0"/>')
    # big framing trees at both edges (near, dark olive with lime edges)
    o.append(tree(70, gy - 60, 380, 260, '#4a3a1e', ['#5c7a12', '#4e6c10', '#6a8b18'], '#b6e03a', 1))
    o.append(tree(1730, gy - 100, 400, 280, '#4a3a1e', ['#5c7a12', '#4e6c10', '#6a8b18'], '#b6e03a', 1))
    o.append(tree(1420, gy - 40, 240, 180, '#5a4426', ['#7d9a1c', '#6f8f16', '#8fae24'], '#c8ee4a', 1))
    # bees
    for (bx, by) in [(1010, 560), (420, 600), (1450, 520)]:
        o.append(f'<g class="bee" style="animation-delay:{rnd.uniform(0, 5):.1f}s"><rect x="{bx}" y="{by}" width="16" height="12" fill="#ffd028"/><rect x="{bx + 5}" y="{by}" width="4" height="12" fill="#3a2a10"/><rect x="{bx + 12}" y="{by + 2}" width="4" height="4" fill="#3a2a10"/><rect x="{bx + 2}" y="{by - 6}" width="10" height="6" fill="#fff" opacity=".8"/></g>' if anim else f'<g><rect x="{bx}" y="{by}" width="16" height="12" fill="#ffd028"/><rect x="{bx + 5}" y="{by}" width="4" height="12" fill="#3a2a10"/><rect x="{bx + 2}" y="{by - 6}" width="10" height="6" fill="#fff" opacity=".8"/></g>')
    # floating pollen
    for i in range(26):
        x, y = rnd.randrange(80, W - 80), rnd.randrange(300, gy - 30)
        cls = f' class="mote" style="animation-delay:{rnd.uniform(0, 9):.1f}s"' if anim else ''
        o.append(f'<rect{cls} x="{x}" y="{y}" width="5" height="5" fill="#fff6b8" opacity="{0 if anim else rnd.uniform(.3, .7):.2f}"/>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/></svg>')
    return '\n'.join(o)

def stage():
    rnd = random.Random(7)
    W, H = 900, 1100
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
         '<defs>'
         '<linearGradient id="bg" x2="0" y2="1"><stop stop-color="#0b0b10"/><stop offset=".6" stop-color="#121018"/><stop offset="1" stop-color="#1b1013"/></linearGradient>'
         '<linearGradient id="cone" x2="0" y2="1"><stop stop-color="#fff2e6" stop-opacity=".30"/><stop offset=".7" stop-color="#ffd9b8" stop-opacity=".06"/><stop offset="1" stop-color="#ffd9b8" stop-opacity="0"/></linearGradient>'
         '<radialGradient id="pool"><stop stop-color="#ffdcc0" stop-opacity=".55"/><stop offset=".6" stop-color="#d9824f" stop-opacity=".16"/><stop offset="1" stop-color="#d9824f" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>'
         '<filter id="b12"><feGaussianBlur stdDeviation="12"/></filter></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#bg)"/>']
    # back wall of stone-like panels
    for r in range(0, 8):
        for c in range(0, 10):
            if rnd.random() < .55:
                o.append(f'<rect x="{c*90 + 2}" y="{r*70 + 2}" width="86" height="66" fill="#fff" opacity="{rnd.uniform(.012, .04):.3f}"/>')
    # two slim banners with the P mark colours
    for x in (110, 730):
        o.append(f'<rect x="{x}" y="0" width="60" height="330" fill="#2a0f16"/><rect x="{x}" y="0" width="60" height="330" fill="none" stroke="#6a2a35" stroke-width="2"/><rect x="{x+22}" y="120" width="16" height="90" fill="#8a3a47" opacity=".6"/>')
    # light cone
    o.append('<polygon points="360,0 540,0 800,860 100,860" fill="url(#cone)" filter="url(#b12)"/>')
    # floor: perspective grid
    fy = 800
    o.append(f'<rect x="0" y="{fy}" width="{W}" height="{H-fy}" fill="#0c0a0e"/>')
    for i in range(-8, 18):
        x2 = W / 2 + (i - 4.5) * 160
        o.append(f'<line x1="{W/2 + (i-4.5)*40:.0f}" y1="{fy}" x2="{x2:.0f}" y2="{H}" stroke="#fff" stroke-opacity=".06"/>')
    for k in range(1, 7):
        y = fy + (k ** 1.6) * 9
        o.append(f'<line x1="0" y1="{y:.0f}" x2="{W}" y2="{y:.0f}" stroke="#fff" stroke-opacity=".06"/>')
    # pedestal: stacked blocky discs, lit rim
    o.append('<ellipse cx="450" cy="840" rx="300" ry="64" fill="url(#pool)" filter="url(#b12)"/>')
    for i, (rx, ry, y, col) in enumerate([(210, 44, 872, '#17131a'), (190, 40, 856, '#201a24'), (172, 36, 842, '#2a2230')]):
        o.append(f'<ellipse cx="450" cy="{y+14}" rx="{rx}" ry="{ry}" fill="#07060a"/><ellipse cx="450" cy="{y}" rx="{rx}" ry="{ry}" fill="{col}"/>')
    o.append('<ellipse cx="450" cy="842" rx="172" ry="36" fill="none" stroke="#d9824f" stroke-opacity=".7" stroke-width="3"/>')
    o.append('<ellipse cx="450" cy="842" rx="150" ry="30" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>')
    for a in range(0, 360, 30):
        x = 450 + 172 * math.cos(math.radians(a)); y = 842 + 36 * math.sin(math.radians(a))
        o.append(f'<rect x="{x-3:.0f}" y="{y-3:.0f}" width="6" height="6" fill="#ffb27a" opacity=".85"/>')
    # dust in the light
    for _ in range(70):
        x = rnd.randrange(220, 680); y = rnd.randrange(40, 820)
        o.append(f'<rect x="{x}" y="{y}" width="{rnd.choice([2,2,3])}" height="{rnd.choice([2,3])}" fill="#fff" opacity="{rnd.uniform(.1,.5):.2f}"/>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/></svg>')
    return '\n'.join(o)

for name, svg in (('versions-bg.svg', versions()), ('versions-hero.svg', hero()), ('stage-bg.svg', stage()), ('home-scene.svg', scene(True)), ('home-scene-still.svg', scene(False))):
    p = os.path.join(OUT, name); open(p, 'w').write(svg); print(name, len(svg))
