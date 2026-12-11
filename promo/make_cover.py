"""itch.io cover for Bundle Finder (630x500, drawn at 2x)."""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1260, 1000
F = 'C:/Windows/Fonts/'
ORB = lambda s: ImageFont.truetype('D:/POLYTRICITY/AMULET/assets/fonts/Orbitron.ttf', s)
BOLD = lambda s: ImageFont.truetype(F + 'segoeuib.ttf', s)
BODY = lambda s: ImageFont.truetype(F + 'segoeui.ttf', s)

img = Image.new('RGB', (W, H), (14, 11, 24))
px = img.load()
for y in range(H):
    c = (int(14 + 12 * y / H), int(11 + 3 * y / H), int(24 + 26 * y / H))
    for x in range(W):
        px[x, y] = c
img = img.convert('RGBA')
glow = Image.new('RGBA', (W, H))
g = ImageDraw.Draw(glow)
g.ellipse((-250, -250, 650, 450), fill=(255, 70, 130, 70))
g.ellipse((800, -200, 1600, 500), fill=(80, 120, 255, 70))
img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(140)))
d = ImageDraw.Draw(img, 'RGBA')

def centred(y, t, f, fill):
    d.text(((W - d.textlength(t, font=f)) / 2, y), t, font=f, fill=fill)

centred(40, 'BUNDLE FINDER', ORB(100), (255, 255, 255))
centred(160, 'for itch.io', BOLD(44), (255, 92, 138))
centred(228, 'Search & filter every bundle and sale', BODY(38), (210, 205, 235))

# screenshot, framed, with a glow
ui = Image.open(os.path.join(HERE, 'ui_anon.png')).convert('RGB').crop((0, 0, 2378, 1040))
sw = 1160
ui = ui.resize((sw, int(ui.height * sw / ui.width)), Image.LANCZOS)
sx, sy = (W - sw) // 2, 300
gl = Image.new('RGBA', (W, H))
ImageDraw.Draw(gl).rounded_rectangle((sx - 8, sy - 8, sx + sw + 8, sy + ui.height + 8), 18, fill=(170, 90, 255, 150))
img = Image.alpha_composite(img, gl.filter(ImageFilter.GaussianBlur(20)))
d = ImageDraw.Draw(img, 'RGBA')
mask = Image.new('L', ui.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, ui.width - 1, ui.height - 1), 14, fill=255)
img.paste(ui, (sx, sy), mask)
d.rounded_rectangle((sx, sy, sx + sw - 1, sy + ui.height - 1), 14, outline=(190, 140, 255), width=3)

# feature chips
chips = [('Keywords', (255, 92, 138)), ('% off', (90, 220, 120)), ('Price range', (255, 196, 64)),
         ('Per item', (64, 200, 255)), ('Genre', (190, 120, 255)), ('Platform', (255, 140, 80)), ('Ending soon', (255, 92, 138))]
f = BOLD(28)
widths = [d.textlength(t, font=f) + 36 for t, _ in chips]
gap = 12
total = sum(widths) + gap * (len(chips) - 1)
x = (W - total) / 2
cy = sy + ui.height + 30
for (t, c), w in zip(chips, widths):
    d.rounded_rectangle((x, cy, x + w, cy + 48), 12, fill=c + (255,))
    d.text((x + 18, cy + 5), t, font=f, fill=(14, 10, 26))
    x += w + gap

# FREE ribbon
by = cy + 70
t = 'FREE  ·  Windows  ·  nothing to install'
centred(by - 4, t, BOLD(40), (255, 220, 60))

img = img.convert('RGB')
img.save(os.path.join(HERE, 'cover@2x.png'))
img.resize((630, 500), Image.LANCZOS).save(os.path.join(HERE, 'cover.png'))
print(img.size, 'chips end', cy + 48, 'text', by)
