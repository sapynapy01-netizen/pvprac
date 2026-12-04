"""Generates the pixel-art Minecraft-style backgrounds used behind the cards on the Accounts page (src/assets/accounts/a*.webp).
Run: python3 tools/gen_account_banners.py   (needs Pillow + numpy). Muted, dark and neutral so text stays readable."""
import numpy as np, random, os
from PIL import Image

W, H, S = 96, 36, 6          # cells across / down, pixels per cell
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'accounts')

def hexc(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], dtype=float)
def grad(top, bot):
    a, b = hexc(top), hexc(bot)
    return np.array([[a + (b - a) * y / (H - 1)] * W for y in range(H)])

def heights(rng, base, amp, rough):
    h = np.zeros(W); v = base
    for x in range(W):
        v += rng.uniform(-rough, rough); v += (base - v) * 0.08; h[x] = v
    return np.clip(h, 4, H - 4).astype(int)

def terrain(img, rng, hs, top, mid, deep, topd=1, middepth=5):
    for x in range(W):
        for y in range(hs[x], H):
            d = y - hs[x]
            c = hexc(top) if d < topd else hexc(mid) if d < middepth else hexc(deep)
            img[y, x] = c * rng.uniform(0.86, 1.08)

def stars(img, rng, n, col='#cfd6e0', limit=14):
    for _ in range(n):
        x, y = rng.randrange(W), rng.randrange(limit); img[y, x] = hexc(col) * rng.uniform(.5, 1)

def tree(img, rng, x, base, trunk='#5b4630', leaf='#37503a', tall=4):
    for y in range(base - tall, base): 
        if 0 <= x < W: img[y, x] = hexc(trunk) * rng.uniform(.9, 1.05)
    for dy in range(-2, 1):
        for dx in range(-2, 3):
            if abs(dx) + abs(dy) <= 3 and 0 <= x + dx < W and base - tall + dy >= 0:
                img[base - tall + dy, x + dx] = hexc(leaf) * rng.uniform(.85, 1.1)

def spruce(img, rng, x, base, leaf='#2f4a41', tall=7):
    for i in range(tall):
        w = (i + 1) // 2
        for dx in range(-w, w + 1):
            if 0 <= x + dx < W and base - tall + i >= 0: img[base - tall + i, x + dx] = hexc(leaf) * rng.uniform(.85, 1.1)
    if base < H: img[base - 1, x] = hexc('#4a3a2a')

def block(img, x0, y0, w, h, col, rng, j=.08):
    for y in range(y0, min(H, y0 + h)):
        for x in range(x0, min(W, x0 + w)):
            if 0 <= x < W and 0 <= y < H: img[y, x] = hexc(col) * rng.uniform(1 - j, 1 + j)

def speckle(img, rng, n, col, ymin=0, ymax=H, bright=(.7, 1.1)):
    for _ in range(n):
        x, y = rng.randrange(W), rng.randrange(ymin, ymax); img[y, x] = hexc(col) * rng.uniform(*bright)

def finish(img, name, vign=.55):
    # darker towards the bottom so the card text stays readable, then a soft side vignette
    yy = np.linspace(0, 1, H)[:, None, None]; xx = np.linspace(-1, 1, W)[None, :, None]
    img = img * (1 - vign * yy ** 1.6) * (1 - .18 * xx ** 2)
    arr = np.clip(img, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr).resize((W * S, H * S), Image.NEAREST)
    im.save(os.path.join(OUT, name), 'WEBP', quality=82, method=6)

def plains(seed):
    r = random.Random(seed); img = grad('#1d2430', '#3a4656'); stars(img, r, 26)
    block(img, 70, 4, 5, 5, '#d8dde6', r, .04)
    hs = heights(r, 24, 3, 1.1); terrain(img, r, hs, '#4d6a45', '#4a3a2c', '#4d4f52', 1, 6)
    for x in r.sample(range(6, W - 6), 6): tree(img, r, x, hs[x], tall=r.choice([3, 4, 5]))
    finish(img, 'a1.webp')

def cave(seed):
    r = random.Random(seed); img = np.zeros((H, W, 3))
    for y in range(H):
        for x in range(W): img[y, x] = hexc('#3b3d40') * r.uniform(.72, 1.1)
    for _ in range(46):
        x, y, w, h = r.randrange(W), r.randrange(H), r.randint(2, 7), r.randint(1, 3); block(img, x, y, w, h, '#2a2c2e', r, .1)
    for _ in range(16): block(img, r.randrange(W), r.randrange(H), r.randint(1, 2), r.randint(1, 2), r.choice(['#8d7b5e', '#7d95a0', '#9a9aa2']), r, .12)
    for tx in (14, 62):                      # torch glow
        for y in range(H):
            for x in range(W):
                d = ((x - tx) ** 2 + (y - 14) ** 2) ** .5
                if d < 16: img[y, x] = img[y, x] + hexc('#c8b27a') * (1 - d / 16) ** 2 * .45
        block(img, tx, 13, 1, 3, '#e8d9a8', r, .03)
    finish(img, 'a2.webp', .6)

def snow(seed):
    r = random.Random(seed); img = grad('#2b3340', '#566274'); stars(img, r, 14, '#e6ecf4', 10)
    hs = heights(r, 25, 4, 1.4); terrain(img, r, hs, '#d5dce6', '#b7c0cc', '#6a6f78', 2, 6)
    for x in r.sample(range(4, W - 4), 8): spruce(img, r, x, hs[x] + 1, tall=r.choice([6, 8, 9]))
    finish(img, 'a3.webp')

def desert(seed):
    r = random.Random(seed); img = grad('#3a3640', '#8a7a68'); block(img, 18, 8, 6, 6, '#e3d6bd', r, .04)
    hs = heights(r, 26, 3, .8); terrain(img, r, hs, '#b59f78', '#a28b66', '#6f6a60', 3, 8)
    for x in r.sample(range(6, W - 6), 4):
        t = r.randint(3, 5)
        for y in range(hs[x] - t, hs[x]): img[y, x] = hexc('#4f6b45') * r.uniform(.9, 1.1)
        if t > 3: img[hs[x] - 3, x - 1] = hexc('#4f6b45'); img[hs[x] - 4, x - 1] = hexc('#4f6b45')
    finish(img, 'a4.webp')

def ocean(seed):
    r = random.Random(seed); img = grad('#26323f', '#4b6275'); stars(img, r, 12, '#dfe7ee', 8)
    for y in range(18, H):
        t = (y - 18) / (H - 18)
        for x in range(W): img[y, x] = (hexc('#3d6275') * (1 - t) + hexc('#1b2c3a') * t) * r.uniform(.9, 1.08)
    hs = heights(r, 31, 2, .7); terrain(img, r, hs, '#8d8f7e', '#6e7468', '#4a4f52', 2, 5)
    for x in range(W):                       # a far island
        if 52 < x < 78: block(img, x, 17 - max(0, 5 - abs(x - 65) // 2), 1, 5, '#566456', r, .1)
    finish(img, 'a5.webp')

def deep(seed):
    r = random.Random(seed); img = np.zeros((H, W, 3))
    for y in range(H):
        for x in range(W): img[y, x] = hexc('#2a2c33') * r.uniform(.7, 1.12)
    for _ in range(40): block(img, r.randrange(W), r.randrange(H), r.randint(2, 8), r.randint(1, 2), '#1d1f25', r, .1)
    for _ in range(20): block(img, r.randrange(W), r.randrange(H), 1, 1, '#5f8f9a', r, .15)
    for cx in (22, 70):                      # sculk glow
        for y in range(H):
            for x in range(W):
                d = ((x - cx) ** 2 + (y - 20) ** 2) ** .5
                if d < 14: img[y, x] = img[y, x] + hexc('#5f8f9a') * (1 - d / 14) ** 2 * .35
    finish(img, 'a6.webp', .6)

os.makedirs(OUT, exist_ok=True)
plains(1); cave(2); snow(3); desert(4); ocean(5); deep(6)
print('ok')
