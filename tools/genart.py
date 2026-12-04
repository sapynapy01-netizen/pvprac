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


def phero(kind):
    """Wide page banners in the same night style as the Versions banner: 'clips' (a red recording light, film frames, a spotlight)
    and 'store' (hanging lanterns, floating gem blocks, market stalls)."""
    rnd = random.Random(60 if kind == 'clips' else 61)
    W, H = 1600, 280
    top, mid, low = ('#07070c', '#170b12', '#5a1f22') if kind == 'clips' else ('#07070c', '#150f1d', '#3a2145')
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">',
         f'<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="{top}"/><stop offset=".6" stop-color="{mid}"/><stop offset="1" stop-color="{low}"/></linearGradient>'
         '<radialGradient id="red"><stop stop-color="#ff4a4a" stop-opacity=".7"/><stop offset=".5" stop-color="#c02020" stop-opacity=".22"/><stop offset="1" stop-color="#c02020" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="gold"><stop stop-color="#ffc766" stop-opacity=".8"/><stop offset="1" stop-color="#ffc766" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="vio"><stop stop-color="#b57bff" stop-opacity=".6"/><stop offset="1" stop-color="#b57bff" stop-opacity="0"/></radialGradient>'
         '<linearGradient id="cone" x2="0" y2="1"><stop stop-color="#e9dfe0" stop-opacity=".22"/><stop offset="1" stop-color="#e9dfe0" stop-opacity="0"/></linearGradient>'
         '<linearGradient id="fade" x2="0" y2="1"><stop offset=".6" stop-color="#0a0a0a" stop-opacity="0"/><stop offset="1" stop-color="#0a0a0a"/></linearGradient>'
         '<filter id="b14"><feGaussianBlur stdDeviation="14"/></filter></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']
    for _ in range(80):
        x, y = rnd.randrange(W), rnd.randrange(150); sz = rnd.choice([2, 2, 3])
        o.append(f'<rect x="{x}" y="{y}" width="{sz}" height="{sz}" fill="#fff" opacity="{rnd.uniform(.12, .55):.2f}"/>')
    o.append(f'<path d="{ridge(rnd, W, 200, 30, 32)}V{H}H0Z" fill="#241524"/>')
    o.append(f'<path d="{ridge(rnd, W, 232, 22, 28)}V{H}H0Z" fill="#150d19"/>')
    if kind == 'clips':
        o.append('<polygon points="1040,0 1160,0 1300,280 900,280" fill="url(#cone)"/>')
        o.append('<circle cx="1090" cy="120" r="150" fill="url(#red)" filter="url(#b14)"/><rect x="1056" y="86" width="68" height="68" fill="#ff5a5a"/><rect x="1056" y="86" width="68" height="14" fill="#ffb0b0" opacity=".6"/>')
        for i, (x, y, w, h) in enumerate([(1230, 50, 120, 76), (1370, 110, 100, 64), (740, 70, 110, 70)]):
            o.append(f'<g opacity=".55" transform="rotate({(-6, 5, -4)[i]} {x + w / 2} {y + h / 2})"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#1a1222" stroke="#6a5a78" stroke-width="3"/>')
            for k in range(6):
                o.append(f'<rect x="{x + 8 + k * (w - 16) // 6}" y="{y - 1}" width="8" height="6" fill="#0a0810"/><rect x="{x + 8 + k * (w - 16) // 6}" y="{y + h - 5}" width="8" height="6" fill="#0a0810"/>')
            o.append('</g>')
    else:
        for x in range(60, W, 130):
            yy = 40 + rnd.choice([0, 14, 28])
            o.append(f'<line x1="{x}" y1="0" x2="{x}" y2="{yy}" stroke="#3a2a3a" stroke-width="3"/><circle cx="{x}" cy="{yy + 18}" r="50" fill="url(#gold)" filter="url(#b14)" opacity=".55"/><rect x="{x - 12}" y="{yy}" width="24" height="34" fill="#ffc15c"/><rect x="{x - 14}" y="{yy - 4}" width="28" height="6" fill="#3a2a1d"/><rect x="{x - 14}" y="{yy + 32}" width="28" height="6" fill="#3a2a1d"/>')
        for (x, y, c) in [(1180, 90, '#b57bff'), (1290, 60, '#ffc15c'), (1390, 110, '#7bd7ff')]:
            o.append(f'<circle cx="{x}" cy="{y}" r="70" fill="url(#vio)" filter="url(#b14)" opacity=".5"/><rect x="{x - 22}" y="{y - 22}" width="44" height="44" fill="{c}" transform="rotate(14 {x} {y})"/><rect x="{x - 22}" y="{y - 22}" width="44" height="12" fill="#fff" opacity=".35" transform="rotate(14 {x} {y})"/>')
        for x in range(120, W, 260):
            o.append(f'<rect x="{x}" y="196" width="110" height="44" fill="#0e0912"/><rect x="{x - 8}" y="184" width="126" height="16" fill="#5a2a34"/><rect x="{x - 8}" y="184" width="42" height="16" fill="#8a3a48"/><rect x="{x + 42}" y="184" width="42" height="16" fill="#8a3a48"/>')
    o.append(f'<path d="{ridge(rnd, W, 258, 12, 40)}V{H}H0Z" fill="#0b090f"/>')
    for _ in range(20):
        x, y = rnd.randrange(W), rnd.randrange(100, H); o.append(f'<rect x="{x}" y="{y}" width="3" height="3" fill="#ff9d57" opacity="{rnd.uniform(.15, .55):.2f}"/>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#fade)"/></svg>')
    return '\n'.join(o)


def cave(anim=True):
    """The Home background: a dark Minecraft cave. A stone wall of big soft blocks, a glowing lava column on the left, purple crystals on the right,
    a calm spotlight in the middle for the character, and embers drifting up. Moody and dark, not pixel art."""
    rnd = random.Random(52)
    W, H = 1800, 900
    css = ''
    if anim:
        css = ('<style>@media(prefers-reduced-motion:no-preference){'
               '.lv{animation:lv 4.5s ease-in-out infinite}@keyframes lv{0%,100%{opacity:.78}50%{opacity:1}}'
               '.em{animation:em 8s ease-in infinite}@keyframes em{0%{opacity:0;transform:translate(0,0)}15%{opacity:.9}100%{opacity:0;transform:translate(26px,-240px)}}'
               '.cr{animation:cr 5s ease-in-out infinite}@keyframes cr{0%,100%{opacity:.6}50%{opacity:1}}'
               '.dust{animation:dust 14s ease-in-out infinite}@keyframes dust{0%,100%{opacity:0;transform:translate(0,0)}50%{opacity:.55;transform:translate(18px,-30px)}}'
               '}</style>')
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">',
         '<defs>' + css +
         '<linearGradient id="bg" x2="0" y2="1"><stop stop-color="#0a0a0d"/><stop offset=".6" stop-color="#121014"/><stop offset="1" stop-color="#0b0809"/></linearGradient>'
         '<linearGradient id="lava" x2="0" y2="1"><stop stop-color="#ffd27a"/><stop offset=".35" stop-color="#ff9a3c"/><stop offset="1" stop-color="#d9441a"/></linearGradient>'
         '<radialGradient id="lglow"><stop stop-color="#ff8a3a" stop-opacity=".55"/><stop offset=".5" stop-color="#d9531f" stop-opacity=".18"/><stop offset="1" stop-color="#d9531f" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="cglow"><stop stop-color="#b57bff" stop-opacity=".5"/><stop offset=".5" stop-color="#6a2bd6" stop-opacity=".16"/><stop offset="1" stop-color="#6a2bd6" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="spot" cx=".5" cy=".5" r=".5"><stop stop-color="#cfc6c0" stop-opacity=".22"/><stop offset=".6" stop-color="#8d8480" stop-opacity=".07"/><stop offset="1" stop-color="#8d8480" stop-opacity="0"/></radialGradient>'
         '<linearGradient id="floor" x2="0" y2="1"><stop stop-color="#1b1618"/><stop offset="1" stop-color="#070506"/></linearGradient>'
         '<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></radialGradient>'
         '<filter id="b10"><feGaussianBlur stdDeviation="10"/></filter><filter id="b30"><feGaussianBlur stdDeviation="30"/></filter></defs>',
         f'<rect width="{W}" height="{H}" fill="url(#bg)"/>']
    # wall: big soft blocks with a hairline between them
    cw, ch = 100, 80
    for r in range(0, H // ch + 1):
        off = 50 if r % 2 else 0
        for c in range(-1, W // cw + 2):
            v = rnd.random(); g = 20 + int(v * 16)
            o.append(f'<rect x="{c * cw + off}" y="{r * ch}" width="{cw}" height="{ch}" fill="rgb({g},{g - 1},{g + 3})" stroke="#050506" stroke-width="2" opacity=".9"/>')
    # ceiling stalactites and a stepped floor
    o.append(f'<path d="{ridge(rnd, W, 70, 60, 40)}V0H0Z" fill="#050506"/>')
    for x in sorted(rnd.sample(range(60, W - 60, 90), 9)):
        hh = rnd.choice([60, 90, 130, 170])
        o.append(f'<path d="M{x - 26} 40 L{x + 26} 40 L{x + 14} {40 + hh * .6} L{x + 6} {40 + hh} L{x - 6} {40 + hh * .7} L{x - 14} {40 + hh * .45}Z" fill="#050506"/>')
    # spotlight behind the character
    o.append('<ellipse cx="900" cy="470" rx="470" ry="420" fill="url(#spot)"/>')
    # lava column on the left
    lx = 300
    o.append(f'<ellipse cx="{lx + 50}" cy="420" rx="330" ry="470" fill="url(#lglow)" filter="url(#b30)"{" class=\"lv\"" if anim else ""}/>')
    o.append(f'<g{" class=\"lv\"" if anim else ""}><rect x="{lx}" y="0" width="100" height="700" fill="url(#lava)"/><rect x="{lx + 18}" y="0" width="22" height="700" fill="#fff0b8" opacity=".55"/><rect x="{lx + 66}" y="0" width="10" height="700" fill="#a02e10" opacity=".5"/></g>')
    for yy in range(40, 700, 120):
        o.append(f'<rect x="{lx - 10}" y="{yy}" width="120" height="6" fill="#ffe2a0" opacity=".25"/>')
    # lava pool at its foot
    o.append(f'<ellipse cx="{lx + 50}" cy="740" rx="340" ry="52" fill="#ff7a2a" opacity=".5" filter="url(#b10)"/>')
    # stone either side of the lava
    o.append(f'<rect x="{lx - 40}" y="0" width="40" height="700" fill="#07070a" opacity=".55"/><rect x="{lx + 100}" y="0" width="40" height="700" fill="#07070a" opacity=".55"/>')
    # purple crystals, right
    cx0 = 1420
    o.append(f'<ellipse cx="{cx0 + 60}" cy="610" rx="340" ry="260" fill="url(#cglow)" filter="url(#b30)"{" class=\"cr\"" if anim else ""}/>')
    for (dx, hgt, w) in [(0, 150, 36), (44, 230, 44), (96, 120, 32), (136, 180, 40), (-40, 90, 28)]:
        base = 720
        o.append(f'<g{" class=\"cr\"" if anim else ""}><path d="M{cx0 + dx} {base} L{cx0 + dx + w * .5} {base - hgt} L{cx0 + dx + w} {base}Z" fill="#8a52e6"/><path d="M{cx0 + dx + w * .5} {base - hgt} L{cx0 + dx + w} {base} L{cx0 + dx + w * .5} {base}Z" fill="#5a2cb0"/></g>')
    # floor: dark stepped stone with a faint rim light
    o.append(f'<path d="{ridge(rnd, W, 760, 26, 60)}V{H}H0Z" fill="url(#floor)"/>')
    o.append(f'<rect x="0" y="800" width="{W}" height="{H - 800}" fill="#070506" opacity=".7"/>')
    o.append(f'<ellipse cx="900" cy="790" rx="360" ry="40" fill="#ff9a5a" opacity=".12" filter="url(#b10)"/>')
    # embers and dust
    for i in range(46):
        x = int(rnd.gauss(lx + 50, 220)) if i % 2 else rnd.randrange(W)
        y = rnd.randrange(300, 780)
        cls = f' class="em" style="animation-delay:{rnd.uniform(0, 8):.1f}s"' if anim else ''
        o.append(f'<rect{cls} x="{x}" y="{y}" width="4" height="4" fill="#ffae5a" opacity="{0 if anim else rnd.uniform(.25, .7):.2f}"/>')
    for i in range(22):
        x, y = rnd.randrange(W), rnd.randrange(60, 700)
        cls = f' class="dust" style="animation-delay:{rnd.uniform(0, 14):.1f}s"' if anim else ''
        o.append(f'<rect{cls} x="{x}" y="{y}" width="3" height="3" fill="#e9e1da" opacity="{0 if anim else rnd.uniform(.12, .3):.2f}"/>')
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

for name, svg in (('versions-bg.svg', versions()), ('versions-hero.svg', hero()), ('stage-bg.svg', stage()), ('clips-hero.svg', phero('clips')), ('store-hero.svg', phero('store')), ('home-scene.svg', cave(True)), ('home-scene-still.svg', cave(False))):
    p = os.path.join(OUT, name); open(p, 'w').write(svg); print(name, len(svg))
