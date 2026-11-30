"""Construye en Blender 5.3 el mapa holográfico Colombia / Antioquia / Girardota.

Uso:
    blender -b -P blender/build_scene.py
    blender -b -P blender/build_scene.py -- --render   (además renderiza 3 vistas)

Lee blender/geo.json (generado por tools/build_geo.py) y produce:
    blender/tablero_girardota.blend
    data/shots/blender_<nivel>.png   (si se pasa --render)

La navegación Colombia -> Antioquia -> Girardota queda como marcadores de
timeline ligados a tres cámaras (barra de timeline: M para gestionar).
"""
import json
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector, noise

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
DO_RENDER = "--render" in ARGS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEO_PATH = os.path.join(ROOT, "blender", "geo.json")
BLEND_PATH = os.path.join(ROOT, "blender", "tablero_girardota.blend")
SHOTS = os.path.join(ROOT, "data", "shots")

# ---------------------------------------------------------------- estilo
CYAN = (0.133, 0.902, 1.0, 1.0)
CYAN_SOFT = (0.498, 0.953, 1.0, 1.0)
GREEN = (0.341, 0.949, 0.757, 1.0)
MAGENTA = (1.0, 0.239, 0.604, 1.0)
YELLOW = (1.0, 0.788, 0.235, 1.0)

STYLE = {
    "colombia":  dict(base=-34.0, top=0.0, relief=15.0, freq=2.1, div=2,
                      color=(0.03, 0.17, 0.26, 1), emit=CYAN, emit_strength=0.55,
                      wire=CYAN, wire_opacity=0.55, edge=CYAN_SOFT),
    "antioquia": dict(base=18.0, top=24.0, relief=6.0, freq=2.6, div=2,
                      color=(0.02, 0.16, 0.13, 1), emit=GREEN, emit_strength=0.55,
                      wire=GREEN, wire_opacity=0.6, edge=GREEN),
    "girardota": dict(base=31.2, top=32.0, relief=0.9, freq=3.4, div=2,
                      color=(0.26, 0.03, 0.17, 1), emit=MAGENTA, emit_strength=0.65,
                      wire=MAGENTA, wire_opacity=0.6, edge=MAGENTA),
}


def load_geo():
    with open(GEO_PATH, encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------- geometria
def relief(x, y, size, freq, amp):
    v = Vector((x / size * freq, y / size * freq, 0.0))
    total = 0.0
    a = 0.5
    f = 1.0
    for _ in range(4):
        total += a * noise.noise(Vector((v.x * f, v.y * f, 0.37)))
        f *= 2.0
        a *= 0.5
    return amp * (total + 0.5)


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y):
            if x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
                inside = not inside
        j = i
    return inside


def make_box(center, size, cuts):
    """Caja cerrada con rejilla regular de quads (base del recorte)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co.x = center[0] + v.co.x * size[0]
        v.co.y = center[1] + v.co.y * size[1]
        v.co.z = center[2] + v.co.z * size[2]
    mesh = bpy.data.meshes.new("Box")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def make_prism(ring, z0, z1):
    """Prisma cerrado del polígono (se usa solo para el boolean)."""
    bm = bmesh.new()
    top = [bm.verts.new((x, y, z1)) for x, y in ring]
    bot = [bm.verts.new((x, y, z0)) for x, y in ring]
    n = len(ring)
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((bot[i], bot[k], top[k], top[i]))
    f_top = bm.faces.new(top)
    f_bot = bm.faces.new(list(reversed(bot)))
    bmesh.ops.triangulate(bm, faces=[f_top, f_bot])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("Prism")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def build_plate(name, level, offset, step):
    st = STYLE[name]
    ring = [(x - offset[0], y - offset[1]) for x, y in level["rings"][0]]
    dedup = []
    for p in ring:
        if not dedup or abs(p[0] - dedup[-1][0]) > 1e-6 or abs(p[1] - dedup[-1][1]) > 1e-6:
            dedup.append(p)
    if len(dedup) > 2 and abs(dedup[0][0] - dedup[-1][0]) < 1e-6 and abs(dedup[0][1] - dedup[-1][1]) < 1e-6:
        dedup.pop()
    ring = dedup
    size = level["size"]
    n = len(ring)
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    pad = step * 2.0
    cx = (min(xs) + max(xs)) / 2.0
    cy = (min(ys) + max(ys)) / 2.0
    w = (max(xs) - min(xs)) + pad * 2
    h = (max(ys) - min(ys)) + pad * 2
    cuts = max(8, int(round(max(w, h) / step)))

    depth = st["top"] - st["base"]
    box = make_box((cx, cy, (st["top"] + st["base"]) / 2.0), (w, h, depth), cuts)
    box_obj = bpy.data.objects.new(f"Box_{name}", box)
    bpy.context.collection.objects.link(box_obj)

    prism = make_prism(ring, st["base"] - 8, st["top"] + 8)
    prism_obj = bpy.data.objects.new(f"Prism_{name}", prism)
    bpy.context.collection.objects.link(prism_obj)

    cutter = box_obj.modifiers.new("Cut", "BOOLEAN")
    cutter.operation = "INTERSECT"
    cutter.object = prism_obj
    dg = bpy.context.evaluated_depsgraph_get()
    baked = None
    for solver in ("MANIFOLD", "EXACT", "FLOAT"):
        cutter.solver = solver
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        cand = bpy.data.meshes.new_from_object(box_obj.evaluated_get(dg))
        if len(cand.vertices):
            baked = cand
            break
        bpy.data.meshes.remove(cand)
    if baked is None:
        raise RuntimeError("boolean vacío para " + name)
    bpy.data.objects.remove(box_obj, do_unlink=True)
    bpy.data.objects.remove(prism_obj, do_unlink=True)
    baked.name = f"M_{name}"
    print("[geo] %-10s ring=%d verts=%d" % (name, n, len(baked.vertices)))

    # relieve solo en la cara superior
    for v in baked.vertices:
        if v.co.z > st["top"] - 1e-3:
            v.co.z = st["top"] + relief(v.co.x, v.co.y, size, st["freq"], st["relief"])
    baked.update()

    obj = bpy.data.objects.new(f"Mapa_{name}", baked)
    bpy.context.collection.objects.link(obj)
    obj.rotation_euler = (-math.pi / 2, 0, 0)

    # superficie holográfica: emisión pura (independiente de luces y normales)
    mat = bpy.data.materials.new(f"Mat_{name}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    face = nt.nodes.new("ShaderNodeEmission")
    face.inputs["Color"].default_value = st["color"]
    face.inputs["Strength"].default_value = 1.0
    nt.links.new(face.outputs["Emission"], out.inputs["Surface"])
    baked.materials.clear()
    baked.materials.append(mat)

    # rejilla luminosa sobre la malla
    wmat = bpy.data.materials.new(f"MatWire_{name}")
    wmat.use_nodes = True
    wnt = wmat.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputMaterial")
    wem = wnt.nodes.new("ShaderNodeEmission")
    wem.inputs["Color"].default_value = st["wire"]
    wem.inputs["Strength"].default_value = 2.0
    wnt.links.new(wem.outputs["Emission"], wout.inputs["Surface"])
    wmat.blend_method = "BLEND"

    wire = bpy.data.objects.new(f"Wiro_{name}", baked.copy())
    bpy.context.collection.objects.link(wire)
    wire.rotation_euler = obj.rotation_euler
    wire.data.materials.clear()
    wire.data.materials.append(wmat)
    wf = wire.modifiers.new("Wire", "WIREFRAME")
    wf.thickness = step * 0.11
    wf.use_replace = True
    wf.use_even_offset = False

    # borde luminoso
    top_z = st["top"]
    edge_curve = bpy.data.curves.new(f"Edge_{name}", "CURVE")
    edge_curve.dimensions = "3D"
    edge_curve.bevel_depth = max(step * 0.11, 0.08)
    spline = edge_curve.splines.new("POLY")
    spline.points.add(n)
    for i, (x, y) in enumerate(ring):
        zz = top_z + relief(x, y, size, st["freq"], st["relief"]) if point_in_ring(x, y, ring) else top_z
        spline.points[i].co = (x, y, zz + step * 0.2, 1.0)
    spline.points[n].co = spline.points[0].co
    edge_obj = bpy.data.objects.new(f"Borde_{name}", edge_curve)
    bpy.context.collection.objects.link(edge_obj)
    edge_obj.rotation_euler = obj.rotation_euler
    emat = bpy.data.materials.new(f"MatEdge_{name}")
    emat.use_nodes = True
    ent = emat.node_tree
    ent.nodes.clear()
    eout = ent.nodes.new("ShaderNodeOutputMaterial")
    eem = ent.nodes.new("ShaderNodeEmission")
    eem.inputs["Color"].default_value = st["edge"]
    eem.inputs["Strength"].default_value = 3.2
    ent.links.new(eem.outputs["Emission"], eout.inputs["Surface"])
    edge_curve.materials.append(emat)

    return obj


def build_grid(center, size, step, z, color):
    mesh = bpy.data.meshes.new("Grid")
    verts, edges = [], []
    half = size / 2.0
    n = int(size / step)
    for i in range(n + 1):
        v = -half + i * step
        base = len(verts)
        verts.extend([(v, -half, 0), (v, half, 0)])
        edges.append((base, base + 1))
        base = len(verts)
        verts.extend([(-half, v, 0), (half, v, 0)])
        edges.append((base, base + 1))
    mesh.from_pydata(verts, edges, [])
    mesh.update()
    obj = bpy.data.objects.new("Grid", mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = (center[0], 0, z)
    mat = bpy.data.materials.new("MatGrid")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = color
    em.inputs["Strength"].default_value = 1.0
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    mesh.materials.append(mat)
    return obj


def build_marker(pos, radius):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=pos, segments=32, ring_count=16)
    dot = bpy.context.object
    dot.name = "Marcador_Girardota"
    mat = bpy.data.materials.new("MatMarcador")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = MAGENTA
    em.inputs["Strength"].default_value = 8.0
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    dot.data.materials.append(mat)

    bpy.ops.mesh.primitive_torus_add(location=(pos[0], pos[1], pos[2] - radius * 0.6),
                                     major_radius=radius * 3.2, minor_radius=radius * 0.07,
                                     major_segments=64, minor_segments=8)
    ring = bpy.context.object
    ring.name = "Anillo_Girardota"
    ring.data.materials.append(mat)

    # animación del anillo (pulso) 60 frames
    ring.scale = (0.4, 0.4, 0.4)
    ring.keyframe_insert("scale", frame=1)
    ring.scale = (3.2, 3.2, 3.2)
    ring.keyframe_insert("scale", frame=60)
    return dot, ring


def make_camera(name, target, dist, phi, theta, lens):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.clip_start = max(dist * 0.005, 0.05)
    cam_data.clip_end = dist * 20 + 4000
    cam = bpy.data.objects.new(name, cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (
        target[0] + dist * math.sin(phi) * math.sin(theta),
        target[1] + dist * math.cos(phi),
        target[2] + dist * math.sin(phi) * math.cos(theta),
    )
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def glow_nodes():
    scene = bpy.context.scene
    if hasattr(scene, "use_nodes"):
        try:
            scene.use_nodes = True
        except Exception:
            pass
    nt = bpy.data.node_groups.new("Compositing_Girardota", "CompositorNodeTree")
    if hasattr(scene, "compositing_node_group"):
        scene.compositing_node_group = nt
    nt.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")

    rl = nt.nodes.new("CompositorNodeRLayers")
    glare = nt.nodes.new("CompositorNodeGlare")
    out = nt.nodes.new("NodeGroupOutput")

    if "Type" in glare.inputs:
        glare.inputs["Type"].default_value = "Bloom"
    for sock, val in (("Quality", "High"), ("Threshold", 1.0),
                      ("Strength", 0.75), ("Size", 0.55), ("Smoothness", 0.2)):
        if sock in glare.inputs:
            try:
                glare.inputs[sock].default_value = val
            except Exception:
                pass

    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], out.inputs[0])


def setup_render():
    scene = bpy.context.scene
    engines = {e.identifier for e in
               bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    for cand in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        if cand in engines:
            scene.render.engine = cand
            break
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.film_transparent = False
    if hasattr(scene, "eevee"):
        for attr, val in (("taa_render_samples", 64), ("use_bloom", True)):
            if hasattr(scene.eevee, attr):
                try:
                    setattr(scene.eevee, attr, val)
                except Exception:
                    pass
    vs = scene.view_settings
    for vt in ("Standard", "Filmic"):
        try:
            vs.view_transform = vt
            break
        except Exception:
            pass
    for look in ("None", "Medium High Contrast"):
        try:
            vs.look = look
            break
        except Exception:
            pass

    world = bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.004, 0.012, 0.03, 1)
        bg.inputs["Strength"].default_value = 1.0


def main():
    geo = load_geo()
    levels = geo["levels"]
    cc = levels["colombia"]["center"]

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup_render()
    glow_nodes()

    build_grid((0, 0), 3200, 50, -95, (0.02, 0.16, 0.22, 1))

    for key, step in (("colombia", 14.0), ("antioquia", 7.0), ("girardota", 1.0)):
        build_plate(key, levels[key], cc, step)
    gy = STYLE["girardota"]["top"]
    gc = levels["girardota"]["center"]
    # tras rotar el mapa -90° en X: x_geo -> X, y_geo -> -Z
    marker_pos = (gc[0] - cc[0], gy + 2.5, -(gc[1] - cc[1]))
    build_marker(marker_pos, 0.45)

    bpy.ops.object.light_add(type="AREA", location=(-800, 1200, 900))
    key = bpy.context.object
    key.data.energy = 900000
    key.data.size = 1200
    key.data.color = (0.65, 0.95, 1.0)

    bpy.ops.object.light_add(type="POINT", location=marker_pos)
    pl = bpy.context.object
    pl.data.energy = 120000
    pl.data.color = MAGENTA[:3]

    target = {
        "colombia": (0, 6, 0),
        "antioquia": (levels["antioquia"]["center"][0] - cc[0], 26,
                      -(levels["antioquia"]["center"][1] - cc[1])),
        "girardota": (marker_pos[0], 33, marker_pos[2]),
    }
    cams = {
        "colombia": make_camera("Cam_Colombia", target["colombia"], 3400, 0.86, 0.50, 30),
        "antioquia": make_camera("Cam_Antioquia", target["antioquia"], 1240, 0.72, 0.42, 45),
        "girardota": make_camera("Cam_Girardota", target["girardota"], 62, 0.74, 0.35, 55),
    }

    scene.frame_start, scene.frame_end = 1, 180
    for i, key in enumerate(("colombia", "antioquia", "girardota")):
        m = scene.timeline_markers.new(key.capitalize(), frame=1 + i * 60)
        m.camera = cams[key]

    scene.camera = cams["colombia"]

    os.makedirs(os.path.dirname(BLEND_PATH), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("[ok] guardado:", BLEND_PATH)

    if DO_RENDER:
        os.makedirs(SHOTS, exist_ok=True)
        for key in ("colombia", "antioquia", "girardota"):
            scene.camera = cams[key]
            scene.render.filepath = os.path.join(SHOTS, "blender_" + key + ".png")
            bpy.ops.render.render(write_still=True)
            print("[ok] render:", scene.render.filepath)


main()
