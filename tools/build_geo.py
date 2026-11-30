"""Descarga y prepara los polígonos reales (Colombia / Antioquia / Girardota).

Salida:
  data/raw/*.geojson        -> datos originales (cache)
  demo/geo.js               -> window.GEO para el tablero web
  blender/geo.json          -> mismos datos para el script de Blender

Proyección local equirectangular centrada en Colombia, unidades = km.
"""
import json
import math
import os
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
UA = {"User-Agent": "tablero-cctv-demo/1.0 (local design prototype)"}

LAT0, LON0 = 4.5, -74.0
KX = 111.32 * math.cos(math.radians(LAT0))
KY = 110.57


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def cache(name, url):
    path = os.path.join(RAW, name)
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.loads(f.read())
    data = json.loads(fetch(url))
    os.makedirs(RAW, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f)
    time.sleep(1.2)
    return data


def polygons_of(geom):
    if not geom:
        return []
    t = geom.get("type")
    if t == "Polygon":
        return [geom["coordinates"]]
    if t == "MultiPolygon":
        return geom["coordinates"]
    return []


def outer_rings(polys):
    return [[(p[0], p[1]) for p in poly[0]] for poly in polys]


def project(ring):
    return [((lon - LON0) * KX, (lat - LAT0) * KY) for lon, lat in ring]


def ring_area(ring):
    a = 0.0
    for i in range(len(ring)):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % len(ring)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def seg_dist(p, a, b):
    (px, py), (ax, ay), (bx, by) = p, a, b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def simplify(pts, tol):
    """Douglas-Peucker iterativo."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        dmax, idx = -1.0, -1
        for k in range(i + 1, j):
            d = seg_dist(pts[k], pts[i], pts[j])
            if d > dmax:
                dmax, idx = d, k
        if dmax > tol:
            keep[idx] = True
            stack.append((i, idx))
            stack.append((idx, j))
    return [p for p, k in zip(pts, keep) if k]


def clean(rings, tol, min_area_frac):
    out = []
    for ring in rings:
        r = project(ring)
        if len(r) > 1 and r[0] == r[-1]:
            r = r[:-1]
        r = simplify(r, tol)
        if len(r) >= 3:
            out.append(r)
    if not out:
        return []
    areas = [ring_area(r) for r in out]
    amax = max(areas)
    keep = [r for r, a in zip(out, areas) if a >= amax * min_area_frac]
    keep.sort(key=ring_area, reverse=True)
    return keep


def bbox(rings):
    xs = [p[0] for r in rings for p in r]
    ys = [p[1] for r in rings for p in r]
    return [min(xs), min(ys), max(xs), max(ys)]


def build_level(name, polys, tol, min_area_frac):
    rings = clean(outer_rings(polys), tol, min_area_frac)
    b = bbox(rings)
    return {
        "name": name,
        "rings": [[[round(x, 3), round(y, 3)] for x, y in r] for r in rings],
        "bbox": [round(v, 3) for v in b],
        "center": [round((b[0] + b[2]) / 2, 3), round((b[1] + b[3]) / 2, 3)],
        "size": round(max(b[2] - b[0], b[3] - b[1]), 3),
    }


def main():
    ne = cache(
        "colombia_ne10.geojson",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson",
    )
    col = None
    for f in ne["features"]:
        p = f.get("properties", {})
        if (p.get("ADMIN") or p.get("NAME")) == "Colombia":
            col = f["geometry"]
            break
    if col is None:
        raise SystemExit("No se encontro Colombia en Natural Earth")

    ant = cache(
        "antioquia_osm.geojson",
        "https://nominatim.openstreetmap.org/lookup?osm_ids=R1315120&format=json&polygon_geojson=1",
    )[0]["geojson"]

    gir = cache(
        "girardota_osm.geojson",
        "https://nominatim.openstreetmap.org/lookup?osm_ids=R1307263&format=json&polygon_geojson=1",
    )[0]["geojson"]

    levels = {
        "colombia": build_level("Colombia", polygons_of(col), 0.8, 0.004),
        "antioquia": build_level("Antioquia", polygons_of(ant), 0.45, 0.005),
        "girardota": build_level("Girardota", polygons_of(gir), 0.06, 0.02),
    }

    payload = {"lat0": LAT0, "lon0": LON0, "units": "km", "levels": levels}

    demo_dir = os.path.join(ROOT, "demo")
    os.makedirs(demo_dir, exist_ok=True)
    with open(os.path.join(demo_dir, "geo.js"), "w", encoding="utf-8") as f:
        f.write("window.GEO = ")
        json.dump(payload, f, separators=(",", ":"))
        f.write(";\n")

    bl_dir = os.path.join(ROOT, "blender")
    os.makedirs(bl_dir, exist_ok=True)
    with open(os.path.join(bl_dir, "geo.json"), "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    for k, v in levels.items():
        print(
            "%s anillos=%d pts=%d bbox=%s tamano=%s km"
            % (k, len(v["rings"]), sum(len(r) for r in v["rings"]), v["bbox"], v["size"])
        )


if __name__ == "__main__":
    main()
