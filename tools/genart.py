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
    """The default Home background, in the same style as the Versions banner: a dark blocky night with a square moon, the purple portal,
    stepped ridges, fog and embers. The middle is a calm lit plateau for the character; the moon and portal sit on the sides."""
    rnd = random.Random(40)
    W, H = 1800, 900
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">']
    css = ''
    if anim:
        css = ('<style>@media(prefers-reduced-motion:no-preference){'
               '.tw{animation:tw 4s ease-in-out infinite}@keyframes tw{0%,100%{opacity:.15}50%{opacity:.85}}'
               '.pg{animation:pg 3.4s ease-in-out infinite}@keyframes pg{0%,100%{opacity:.7}50%{opacity:1}}'
               '.mn{animation:pg 9s ease-in-out infinite}'
               '.fg{animation:fg 40s ease-in-out infinite alternate}@keyframes fg{from{transform:translateX(-70px)}to{transform:translateX(70px)}}'
               '.em{animation:em 7s ease-in infinite}@keyframes em{0%{opacity:0;transform:translateY(0)}20%{opacity:.8}100%{opacity:0;transform:translateY(-150px)}}'
               '.lp{animation:lp 3s ease-in-out infinite}@keyframes lp{0%,100%{opacity:.8}50%{opacity:1}}'
               '}</style>')
    o.append('<defs>' + css +
        '<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#07070c"/><stop offset=".5" stop-color="#150d16"/><stop offset=".8" stop-color="#3b1a22"/><stop offset="1" stop-color="#5a2422"/></linearGradient>'
        '<radialGradient id="moon"><stop stop-color="#f3d9c8" stop-opacity=".55"/><stop offset=".45" stop-color="#d9824f" stop-opacity=".16"/><stop offset="1" stop-color="#d9824f" stop-opacity="0"/></radialGradient>'
        '<radialGradient id="portal"><stop stop-color="#b57bff" stop-opacity=".8"/><stop offset=".5" stop-color="#6a2bd6" stop-opacity=".26"/><stop offset="1" stop-color="#6a2bd6" stop-opacity="0"/></radialGradient>'
        '<linearGradient id="pf" x2="0" y2="1"><stop stop-color="#b883ff"/><stop offset="1" stop-color="#4b1aa8"/></linearGradient>'
        '<linearGradient id="fog" x2="0" y2="1"><stop stop-color="#9a8f9c" stop-opacity="0"/><stop offset=".5" stop-color="#9a8f9c" stop-opacity=".17"/><stop offset="1" stop-color="#9a8f9c" stop-opacity="0"/></linearGradient>'
        '<radialGradient id="pool" cx=".5" cy=".5" r=".5"><stop stop-color="#ffb070" stop-opacity=".42"/><stop offset=".55" stop-color="#d9693a" stop-opacity=".14"/><stop offset="1" stop-color="#d9693a" stop-opacity="0"/></radialGradient>'
        '<radialGradient id="lamp"><stop stop-color="#ffbe6b" stop-opacity=".75"/><stop offset="1" stop-color="#ffbe6b" stop-opacity="0"/></radialGradient>'
        '<radialGradient id="vig" cx=".5" cy=".5" r=".78"><stop offset=".58" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>'
        '<filter id="b8"><feGaussianBlur stdDeviation="8"/></filter><filter id="b28"><feGaussianBlur stdDeviation="28"/></filter></defs>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
    for i in range(190):
        x, y = rnd.randrange(W), rnd.randrange(int(H * .55)); sz = rnd.choice([2, 2, 3, 4])
        cls = f' class="tw" style="animation-delay:{rnd.uniform(0, 4):.1f}s"' if anim and i % 4 == 0 else ''
        o.append(f'<rect{cls} x="{x}" y="{y}" width="{sz}" height="{sz}" fill="#fff" opacity="{rnd.uniform(.12, .6):.2f}"/>')
    # the square moon, upper right
    o.append(f'<g{" class=\"mn\"" if anim else ""}><ellipse cx="1440" cy="200" rx="420" ry="330" fill="url(#moon)"/></g>')
    o.append('<rect x="1390" y="150" width="104" height="104" fill="#efe1d5" transform="rotate(-8 1440 200)"/>')
    for (dx, dy, w, h, a) in [(1400, 160, 28, 28, .18), (1450, 206, 36, 22, .16), (1422, 224, 22, 22, .14)]:
        o.append(f'<rect x="{dx}" y="{dy}" width="{w}" height="{h}" fill="#b9a89b" opacity="{a}" transform="rotate(-8 1440 200)"/>')
    # far and middle stepped ridges
    o.append(f'<path d="{ridge(rnd, W, 520, 100, 40)}V{H}H0Z" fill="#2a1a2c"/>')
    o.append(f'<path d="{ridge(rnd, W, 610, 80, 32)}V{H}H0Z" fill="#1a1022"/>')
    # the portal, left third, on the middle ridge
    px, py = 330, 470
    o.append(f'<ellipse cx="{px + 60}" cy="{py + 100}" rx="290" ry="240" fill="url(#portal)" filter="url(#b28)"{" class=\"pg\"" if anim else ""}/>')
    o.append(f'<rect x="{px}" y="{py}" width="120" height="200" fill="#120c1c"/>')
    o.append(f'<rect x="{px + 24}" y="{py + 24}" width="72" height="152" fill="url(#pf)" opacity=".94"/>')
    for i in range(7):
        o.append(f'<rect x="{px + 24}" y="{py + 24 + i * 22 + rnd.randrange(6)}" width="72" height="3" fill="#e1c8ff" opacity="{rnd.uniform(.1, .3):.2f}"/>')
    for i in range(14):
        o.append(f'<rect x="{px + rnd.randrange(10, 110)}" y="{py + rnd.randrange(-120, 190)}" width="4" height="4" fill="#d9b8ff" opacity="{rnd.uniform(.3, .85):.2f}"/>')
    o.append(f'<rect x="{px - 40}" y="{py + 190}" width="200" height="{760 - py - 190}" fill="#120c1a"/><rect x="{px - 40}" y="{py + 190}" width="200" height="4" fill="#3a2a44"/>')
    # fog drifting between the ridges
    for y, hh in [(520, 130), (640, 150)]:
        o.append(f'<g{" class=\"fg\"" if anim else ""}><rect x="-120" y="{y}" width="{W + 240}" height="{hh}" fill="url(#fog)" filter="url(#b8)"/></g>')
    # near ridge with silhouette trees; the middle stays a flat plateau
    near = ridge(rnd, W, 730, 60, 48)
    o.append(f'<path d="{near}V{H}H0Z" fill="#0d0a12"/>')
    for x in sorted(rnd.sample(range(20, W - 20, 36), 30)):
        if 640 < x < 1160: continue
        s = rnd.choice([8, 10, 12, 14]); o.append(tree(x, rnd.choice([760, 790, 820]), s, '#0a0810', '#07060a'))
    # the plateau: a wide dark slab with a warm pool of light, so the character stands on something
    o.append(f'<ellipse cx="900" cy="745" rx="470" ry="70" fill="url(#pool)" filter="url(#b8)"/>')
    o.append(f'<rect x="560" y="742" width="680" height="{H - 742}" fill="#0f0b14"/><rect x="560" y="742" width="680" height="5" fill="#3a2a38"/><rect x="560" y="747" width="680" height="3" fill="#000" opacity=".4"/>')
    for sx in range(560, 1240, 68):
        o.append(f'<rect x="{sx}" y="750" width="2" height="{H - 750}" fill="#000" opacity=".35"/>')
    for yy in (800, 856):
        o.append(f'<rect x="560" y="{yy}" width="680" height="2" fill="#000" opacity=".35"/>')
    # two lamp posts on the plateau edges
    for lx in (580, 1200):
        o.append(f'<ellipse cx="{lx + 10}" cy="690" rx="120" ry="110" fill="url(#lamp)" filter="url(#b8)"{" class=\"lp\"" if anim else ""}/>')
        o.append(f'<rect x="{lx + 7}" y="700" width="6" height="44" fill="#1a1219"/><rect x="{lx - 4}" y="672" width="28" height="30" fill="#ffbe6b"/><rect x="{lx - 6}" y="668" width="32" height="6" fill="#2a1d1a"/><rect x="{lx + 8}" y="672" width="4" height="30" fill="#7a3f12" opacity=".6"/>')
    # drifting blocks
    for _ in range(14):
        x, y, sz = rnd.randrange(80, W - 80), rnd.randrange(80, 520), rnd.choice([10, 14, 18, 24])
        o.append(f'<rect x="{x}" y="{y}" width="{sz}" height="{sz}" fill="#2a1d2e" opacity=".85"/><rect x="{x}" y="{y}" width="{sz}" height="{sz * .28:.1f}" fill="#4d3858" opacity=".9"/>')
    # embers
    for i in range(52):
        x, y = rnd.randrange(W), rnd.randrange(360, H)
        cls = f' class="em" style="animation-delay:{rnd.uniform(0, 7):.1f}s"' if anim else ''
        o.append(f'<rect{cls} x="{x}" y="{y}" width="3" height="3" fill="#ff9d57" opacity="{rnd.uniform(.15, .6):.2f}"/>')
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
