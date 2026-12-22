import numpy as np, re
def read_hdr(path):
    f = open(path, 'rb'); data = f.read(); f.close()
    i = data.index(b'\n\n') + 2
    j = data.index(b'\n', i)
    m = re.match(rb'-Y (\d+) \+X (\d+)', data[i:j]); H, W = int(m[1]), int(m[2])
    p = j + 1; buf = np.frombuffer(data, np.uint8)
    img = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        if buf[p] == 2 and buf[p+1] == 2:
            p += 4
            for c in range(4):
                x = 0; row = img[y, :, c]
                while x < W:
                    n = int(buf[p]); p += 1
                    if n > 128:
                        n -= 128; row[x:x+n] = buf[p]; p += 1
                    else:
                        row[x:x+n] = buf[p:p+n]; p += n
                    x += n
        else:
            img[y] = buf[p:p+W*4].reshape(W, 4); p += W*4
    e = img[..., 3].astype(np.int32)
    s = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0)
    return (img[..., :3].astype(np.float64) * s[..., None]).astype(np.float32)
def write_hdr(path, rgb):
    H, W, _ = rgb.shape
    mx = rgb.max(axis=2)
    m, e = np.frexp(mx)
    sc = np.where(mx > 1e-32, m * 256.0 / np.maximum(mx, 1e-38), 0)
    out = np.zeros((H, W, 4), np.uint8)
    out[..., :3] = np.clip(rgb * sc[..., None], 0, 255).astype(np.uint8)
    out[..., 3] = np.where(mx > 1e-32, e + 128, 0).astype(np.uint8)
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % (H, W))
        f.write(out.tobytes())
