# Turn Poly Haven sky HDRIs into: a background JPEG (radiance * k, sRGB), a small sun-free
# environment HDR for image based lighting, and numbers for the sun light.
import sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from hdr import read_hdr, write_hdr
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
LUM = np.array([.2126, .7152, .0722])
# id: (source, target azimuth in degrees or None, mode)
SKIES = {
  'morning': ('qwantani_mid_morning', 100, 'sun'),
  'noon':    ('kloofendal_48d_partly_cloudy', 150, 'sun'),
  'golden':  ('syferfontein_6d_clear', 262, 'sun'),
  'blue':    ('qwantani_dusk_2', 265, 'glow'),
  'night':   ('kloppenheim_02', 200, 'night'),
  'overcast':('kloofendal_overcast', None, 'none'),
  'rain':    ('overcast_soil', None, 'none'),
}
def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - .055)
meta = {}
for sid, (src, az, mode) in SKIES.items():
    im = read_hdr(f'{SRC}/{src}.hdr'); H, W, _ = im.shape
    th = (np.arange(H) + .5) / H * np.pi
    dO = (np.pi / H) * (2 * np.pi / W) * np.sin(th)[:, None]
    up = np.cos(th)[:, None]
    L = im @ LUM
    if mode == 'night':
        # city light pollution: dim stars, add a warm glow near the horizon
        el = 90 - np.degrees(th)
        glow = np.exp(-np.clip(el, 0, 90) / 9.0)[:, None, None] * np.array([1.0, .55, .28]) * np.median(L[:H // 2]) * 2.2
        glow = glow * (el > -2)[:, None, None]
        im = im * .5 + glow; L = im @ LUM
    med = np.median(L[:H // 2])
    thr = max(med * 25, np.percentile(L[:H // 2], 99.95))
    m = (L > thr) & (mode in ('sun', 'night'))
    sun = None
    if m.any():
        w = L * dO * m
        yy, xx = np.nonzero(m)
        ww = w[yy, xx]
        Esun = float(ww.sum())
        col = (im[yy, xx] * (dO[yy, 0] * 1)[:, None]).sum(0); col = col / (col @ LUM)
        ty = float((th[yy] * ww).sum() / ww.sum())
        # circular mean of column
        ang = (xx + .5) / W * 2 * np.pi
        cx = float(math.atan2((np.sin(ang) * ww).sum(), (np.cos(ang) * ww).sum()))
        u_sun = (cx / (2 * np.pi)) % 1.0
        sun = dict(el=90 - math.degrees(ty), E=Esun, color=[round(float(c), 4) for c in col])
        im[m] = im[m] * (thr / L[m])[:, None]   # clamp the disk
        L = im @ LUM
    else:
        # brightest smoothed azimuth near the horizon
        band = L[int(H * .40):int(H * .5)].mean(0)
        k = np.ones(W // 16) / (W // 16)
        sm = np.convolve(np.concatenate([band, band[:len(k)]]), k, 'same')[:W]
        u_sun = (np.argmax(sm) + .5) / W
    if az is not None:
        a = math.radians(az)
        phi_t = math.atan2(-math.cos(a), math.sin(a))
        u_t = (phi_t / (2 * np.pi) + .5) % 1.0
        shift = int(round((u_t - u_sun) * W)) % W
        im = np.roll(im, shift, axis=1); L = np.roll(L, shift, axis=1)
    Esky = float((L * dO * np.clip(up, 0, None)).sum())
    avg_up = (im[:H // 2] * dO[:H // 2, :, None]).sum((0, 1)) / dO[:H // 2].sum() / W * W
    # background JPEG
    p = np.percentile(L[:H // 2], 99.7)
    k = .92 / p
    bg = (srgb(im * k) * 255 + .5).astype(np.uint8)
    BW = 4096 if W >= 4096 else W
    Image.fromarray(bg).resize((BW, BW // 2), Image.LANCZOS).save(f'{OUT}/{sid}.jpg', quality=84, optimize=True, progressive=True)
    # small env
    f = W // 256
    env = im.reshape(H // f, f, W // f, f, 3).mean((1, 3))
    write_hdr(f'{OUT}/{sid}_env.hdr', env.astype(np.float32))
    meta[sid] = dict(src=src, k=k, Esky=Esky, sun=sun, avg=[round(float(c), 4) for c in avg_up / (avg_up @ LUM)])
    print(sid, json.dumps(meta[sid]), os.path.getsize(f'{OUT}/{sid}.jpg') // 1024, 'KB')
with open(f'{OUT}/meta.json', 'w') as fh: json.dump(meta, fh, indent=1)
