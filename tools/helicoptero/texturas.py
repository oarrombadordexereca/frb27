# Gera as texturas do helicoptero: pintura (vista de lado), borrao da helice e brilho das luzes.
import math, sys
import numpy as np
from PIL import Image, ImageDraw
OUT = sys.argv[1]
S = 4096 / 38            # px por stud no desenho grande; cabine vai de z=-19 a z=19 e y=10 a y=-6
W, H = 4096, 2048
DARK, WHITE, ACC = (13, 14, 26), (238, 240, 245), (106, 40, 244)
GLASS, METAL, BLACK = (24, 34, 58), (150, 154, 164), (18, 18, 20)
im = Image.new('RGB', (W, H), DARK); d = ImageDraw.Draw(im)
P = lambda pts: [((z + 19) * S, (10 - y) * S) for z, y in pts]
def curve(a, b, c, e, n=40):
    return [tuple((1-t)**3*a[i]+3*(1-t)**2*t*b[i]+3*(1-t)*t*t*c[i]+t**3*e[i] for i in (0, 1)) for t in (k/n for k in range(n+1))]
# frente branca, com a faixa descendo e correndo ate o nariz
edge = [(0.6, 10), (0.6, 7)] + curve((0.6, 7), (2.6, 1.5), (5.2, -3.6), (-4, -3.9)) + [(-19.5, -3.3)]
d.polygon(P([(-19.5, 10)] + edge), fill=WHITE)
def rounded(pts, r, fill, line=None):
    m = Image.new('L', (W, H), 0); q = ImageDraw.Draw(m); R = r * S; p = P(pts)
    cx = sum(x for x, _ in p)/len(p); cy = sum(y for _, y in p)/len(p)
    p = [(x + (R if x < cx else -R), y + (R if y < cy else -R)) for x, y in p]
    q.polygon(p, fill=255); q.line(p + p[:2], fill=255, width=int(2*R), joint='curve')
    for x, y in p: q.ellipse((x-R, y-R, x+R, y+R), fill=255)
    im.paste(fill, (0, 0), m)
grad = Image.new('RGB', (1, H))
for y in range(H):
    t = min(1, max(0, (y/S - 3) / 6.4)); grad.putpixel((0, y), tuple(int(a+(b-a)*t) for a, b in zip((92, 122, 165), GLASS)))
grad = grad.resize((W, H))
FR = (46, 48, 58)
for win in ([(-15.2, .7), (-10.5, .7), (-8.4, 9), (-15.2, 9)],
            [(-9.7, .7), (-5.6, .7), (-5.6, 5), (-7.8, 5)], [(-4.8, .7), (.7, .7), (-.3, 5), (-4.8, 5)]):
    cx = sum(z for z, _ in win)/4; cy = sum(y for _, y in win)/4
    big = [(z + (.14 if z > cx else -.14), y + (.14 if y > cy else -.14)) for z, y in win]
    rounded(big, .5, FR); rounded(win, .45, grad)
LN = (176, 180, 190)
for z0, z1 in ((-10.2, -5.2), (-5.2, 2.0)):   # portas
    d.line(P([(z0, .4), (z0, -3), (z1, -3), (z1, .4)]), fill=LN, width=int(.09*S), joint='curve')
d.line(P(edge), fill=ACC, width=int(0.95 * S), joint='curve')
for z in (-6.6, -4.5): d.rectangle([*P([(z, -.1)])[0], *P([(z+.95, -.4)])[0]], fill=FR)
rounded([(-19.4, -.9), (-16.9, -1.2), (-16.5, -2.5), (-19.4, -2.7)], .35, BLACK)
# amostras de cor: 6 quadros na ultima faixa
for i, c in enumerate((DARK, WHITE, ACC, METAL, BLACK, (60, 62, 70))):
    d.rectangle([i*W//8, H-256, (i+1)*W//8, H], fill=c)
im.resize((2048, 1024), Image.LANCZOS).save(OUT + '/pintura.png')

n = 512; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); x = (xx-n/2+.5)/(n/2); y = (yy-n/2+.5)/(n/2)
r = np.hypot(x, y); a = np.mod(np.arctan2(y, x), math.pi) / math.pi          # 2 pas
al = .62*np.exp(-a*3.4) + .10
al *= np.clip((1-r)/.02, 0, 1) * np.clip((r-.03)/.05, 0, 1) * (1 - .55*np.clip(r, 0, 1)**1.5)
o = np.zeros((n, n, 4), np.uint8); o[..., :3] = 16; o[..., 3] = (al*255).astype(np.uint8)
Image.fromarray(o).save(OUT + '/borrao-helice.png')
n = 128; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32); r = np.hypot(xx-63.5, yy-63.5)/63.5
g = np.clip(1-r, 0, 1)**2.6 + (r < .13)*1.0
o = np.full((n, n, 4), 255, np.uint8); o[..., 3] = (np.clip(g, 0, 1)*255).astype(np.uint8)
Image.fromarray(o).save(OUT + '/brilho.png')
