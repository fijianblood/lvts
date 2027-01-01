#!/usr/bin/env python3
"""The real mountains you'd see all round Raiwai, worked out from open height data.

Reads the Terrain Tiles on AWS (https://registry.opendata.aws/terrain-tiles, heights in metres, mostly SRTM here), stands
at Raiwai and, for each direction, finds how high the land reaches above the horizon in three bands of distance. Writes
src/game/house/skyline.ts, which the sky draws (sky.ts). Run it again only to change the bands or the viewpoint.

    python3 tools/terrain/skyline.py      (needs numpy and pillow)
"""
import io, math, pathlib, re, urllib.request
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
turn = (ROOT / 'src/game/suva/raiwaiTurn.ts').read_text()
LAT = float(re.search(r'lat:\s*(-?[\d.]+)', turn)[1]); LON = float(re.search(r'lon:\s*(-?[\d.]+)', turn)[1])
ANGLE = math.radians(float(re.search(r'ANGLE_DEG\s*=\s*(-?[\d.]+)', turn)[1]))
Z, N, EYE = 11, 720, 12.0
BANDS = [(5000, 9000), (9000, 16000), (16000, 34000)]
n = 2 ** Z

def px(lat, lon):
    return (lon + 180) / 360 * n * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256

tiles = {}
def tile(x, y):
    if (x, y) not in tiles:
        with urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x % n}/{y}.png', timeout=60) as r:
            a = np.asarray(Image.open(io.BytesIO(r.read())).convert('RGB')).astype(float)
        tiles[(x, y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return tiles[(x, y)]

def height(lat, lon):
    x, y = px(lat, lon)
    return tile(int(x // 256), int(y // 256))[int(y % 256), int(x % 256)]

rows, peaks = [], []
for near, far in BANDS:
    row = []
    for i in range(N):
        a = i / N * 2 * math.pi                          # the game's direction: 0 is +x, a quarter turn is +z
        gx, gz = math.cos(a), math.sin(a)
        e, s = gx * math.cos(ANGLE) - gz * math.sin(ANGLE), gx * math.sin(ANGLE) + gz * math.cos(ANGLE)   # raiwaiPlace.ts toMap
        best = (0.0, 0, 0)
        for d in np.arange(near, far, 60):
            h = height(LAT - s * d / 110600, LON + e * d / (111320 * math.cos(math.radians(LAT))))
            up = math.degrees(math.atan2(h - EYE - d * d / (2 * 6371000) * 0.87, d))   # the Earth's curve, and the air's bend
            if h > 1 and up > best[0]: best = (up, h, d)
        row.append(best)
    rows.append([round(b[0] * 100) for b in row])
    top = max(row); peaks.append(top)
    print(near, far, 'highest %.2f deg: %d m high, %.1f km away' % (top[0], top[1], top[2] / 1000), 'sea/flat share %.2f' % (sum(b[0] == 0 for b in row) / N))

out = '''// The real mountains round Raiwai, made by tools/terrain/skyline.py from the Terrain Tiles on AWS
// (https://registry.opendata.aws/terrain-tiles; SRTM data courtesy of the U.S. Geological Survey). Don't edit by hand.
// For each direction (0 is the game's +x, turning towards +z): how far the land reaches above the horizon, in hundredths of a
// degree, nearest band of distance first.
export const SKYLINE: readonly (readonly number[])[] = [
''' + ''.join('  // %g to %g km away\n  [%s],\n' % (b[0] / 1000, b[1] / 1000, ','.join(map(str, r))) for b, r in zip(BANDS, rows)) + '];\n'
(ROOT / 'src/game/house/skyline.ts').write_text(out)
