"""Generate synthetic underwater-looking test images.

Draws a simple reef scene with strong reds, oranges and yellows, then applies
water attenuation (red absorbed most, green some) plus a blue-green haze, so
the correction has something obvious to restore. Run: python3 make-fixtures.py
"""
import os
import random

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))


def scene(w, h, seed):
    rnd = random.Random(seed)
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):  # sky-to-sand gradient
        t = y / h
        d.line([(0, y), (w, y)], fill=(int(200 * t + 40), int(190 * t + 60), int(170 * t + 90)))
    d.rectangle([0, int(h * 0.72), w, h], fill=(225, 205, 160))  # sand
    palette = [(230, 40, 30), (250, 120, 20), (250, 210, 40), (200, 30, 120), (240, 240, 235)]
    for _ in range(14):  # coral blobs
        x, y = rnd.randint(0, w), rnd.randint(int(h * 0.5), h)
        r = rnd.randint(h // 20, h // 7)
        d.ellipse([x - r, y - r, x + r, y + r], fill=rnd.choice(palette))
    for _ in range(6):  # fish
        x, y = rnd.randint(0, w), rnd.randint(int(h * 0.15), int(h * 0.6))
        fw, fh = rnd.randint(w // 25, w // 12), rnd.randint(h // 40, h // 20)
        c = rnd.choice(palette[:3])
        d.ellipse([x, y, x + fw, y + fh], fill=c)
        d.polygon([(x, y + fh // 2), (x - fw // 3, y), (x - fw // 3, y + fh)], fill=c)
    # a gray card, handy for checking neutrality after correction
    d.rectangle([int(w * 0.05), int(h * 0.05), int(w * 0.15), int(h * 0.15)], fill=(128, 128, 128))
    return img.filter(ImageFilter.GaussianBlur(1))


def underwater(img, keep, haze, haze_amt):
    r, g, b = img.split()
    r = r.point(lambda v: int(v * keep[0]))
    g = g.point(lambda v: int(v * keep[1]))
    b = b.point(lambda v: int(v * keep[2]))
    out = Image.merge("RGB", (r, g, b))
    return Image.blend(out, Image.new("RGB", img.size, haze), haze_amt)


if __name__ == "__main__":
    base = scene(1600, 1067, seed=7)
    underwater(base, (0.25, 0.75, 0.95), (20, 90, 140), 0.30).save(
        os.path.join(HERE, "blue-water.jpg"), quality=88)
    underwater(base, (0.30, 0.85, 0.60), (40, 110, 70), 0.40).save(
        os.path.join(HERE, "green-water.png"))
    small = scene(640, 480, seed=3)
    underwater(small, (0.35, 0.8, 0.95), (20, 90, 140), 0.25).save(
        os.path.join(HERE, "small-blue.jpg"), quality=85)
    big = scene(4000, 3000, seed=11)  # 12 MP, for export timing only
    underwater(big, (0.25, 0.75, 0.95), (20, 90, 140), 0.30).save(
        os.path.join(HERE, "large-12mp.jpg"), quality=85)
