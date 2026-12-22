import sys, os, numpy as np
from PIL import Image
S, O = sys.argv[1], sys.argv[2]; os.makedirs(O, exist_ok=True)
def save(im, name, q, size=None, gray=False):
    if gray: im = im.convert('L')
    if size and im.width != size: im = im.resize((size, size), Image.LANCZOS)
    im.save(f'{O}/{name}.jpg', quality=q, optimize=True)
def detail(src, name, size=1024, amp=1.0):
    a = np.asarray(Image.open(src).convert('L').resize((size, size), Image.LANCZOS), np.float32)
    d = np.clip(128 + (a - a.mean()) * amp, 0, 255).astype(np.uint8)
    Image.fromarray(d).save(f'{O}/{name}.jpg', quality=82, optimize=True)
op = lambda k, m, r='': Image.open(f'{S}/{k}_{m}{r}.jpg').convert('RGB')
save(op('asphalt_02', 'diff', '_2k'), 'road_d', 80)
save(op('asphalt_02', 'nor_gl', '_2k'), 'road_n', 82)
save(op('asphalt_02', 'rough'), 'road_r', 80, 1024, True)
for k, n in [('large_square_pattern_01', 'walk'), ('cobblestone_floor_08', 'cobble'), ('granite_tile_04', 'granite'), ('leafy_grass', 'grass')]:
    save(op(k, 'diff'), n + '_d', 80); save(op(k, 'nor_gl'), n + '_n', 82); save(op(k, 'rough'), n + '_r', 80, 512, True)
for k, n in [('brick_wall_005', 'brick'), ('bark_platanus', 'bark'), ('large_sandstone_blocks', 'sandstone')]:
    save(op(k, 'diff'), n + '_d', 80); save(op(k, 'nor_gl'), n + '_n', 82)
for k, n, amp in [('painted_plaster_wall', 'plaster', 1.6), ('concrete_wall_008', 'concrete', 1.4), ('plastered_wall_02', 'stucco', 1.8), ('rectangular_facade_tiles', 'ftile', 1.2)]:
    detail(f'{S}/{k}_diff.jpg', n + '_g', 1024, amp); save(op(k, 'nor_gl'), n + '_n', 82)
