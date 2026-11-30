"""Modela en Blender el carné de acceso holográfico del sistema CCTV.

Uso:
    blender -b -P blender/build_card.py

Produce:
    blender/carne_acceso.blend      (escena editable)
    demo/assets/card.glb            (modelo para three.js)

El modelo es la carcasa física de la tarjeta: placa biselada con silueta
angular, cara frontal y trasera con UV normalizadas (0..1) listas para que
la aplicación pinte encima la textura de cada persona, y un aro luminoso
que sigue el perímetro. Los materiales se llaman CardBody / CardFrame /
CardFront / CardBack para poder reemplazarlos desde JavaScript.

Orientación: ancho en X, alto en Z, grosor en Y. La cara frontal mira a -Y
(tras la exportación glTF equivale a +Z, es decir, hacia la cámara).
"""

import math
import os

import bmesh
import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_PATH = os.path.join(ROOT, "blender", "carne_acceso.blend")
GLB_PATH = os.path.join(ROOT, "demo", "assets", "card.glb")

W = 0.90          # ancho de la tarjeta
H = 1.26          # alto
T = 0.018         # grosor
BEVEL = 0.005

# ---------------------------------------------------------------- silueta
# Coordenadas normalizadas (u derecha, v arriba). Contorno antihorario con
# esquinas biseladas y muescas escalonadas como la tarjeta de referencia.
OUTLINE = [
    (0.000, 0.052),
    (0.000, 0.930),
    (0.058, 1.000),
    (0.700, 1.000),
    (0.752, 0.948),
    (1.000, 0.948),
    (1.000, 0.062),
    (0.938, 0.000),
    (0.300, 0.000),
    (0.252, 0.052),
]


def to_3d(u, v, y=0.0):
    return ((u - 0.5) * W, y, (v - 0.5) * H)


def inset_polygon(pts, dist):
    """Desplaza cada vértice hacia el interior del polígono (aprox. por bisectriz)."""
    n = len(pts)
    out = []
    area = 0.0
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    sign = 1.0 if area > 0 else -1.0
    for i in range(n):
        px, py = pts[(i - 1) % n]
        cx, cy = pts[i]
        nx, ny = pts[(i + 1) % n]
        e1 = (cx - px, cy - py)
        e2 = (nx - cx, ny - cy)
        e1 = (e1[0] / math.hypot(*e1), e1[1] / math.hypot(*e1))
        e2 = (e2[0] / math.hypot(*e2), e2[1] / math.hypot(*e2))
        # normales interiores (suponiendo recorrido antihorario)
        n1 = (-e1[1] * sign, e1[0] * sign)
        n2 = (-e2[1] * sign, e2[0] * sign)
        bx, by = n1[0] + n2[0], n1[1] + n2[1]
        bl = math.hypot(bx, by) or 1.0
        bx, by = bx / bl, by / bl
        cosang = max(0.25, bx * n1[0] + by * n1[1])
        out.append((cx + bx * dist / cosang, cy + by * dist / cosang))
    return out


# ---------------------------------------------------------------- materiales
def material(name, base, metallic=0.0, roughness=0.5, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        key = "Emission Color" if "Emission Color" in bsdf.inputs else "Emission"
        bsdf.inputs[key].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def new_object(name, verts, faces, mat, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    if mat is not None:
        me.materials.append(mat)
    if uvs is not None:
        layer = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li in poly.loop_indices:
                layer.data[li].uv = uvs[me.loops[li].vertex_index]
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def face_uvs(pts, mirror=False):
    out = {}
    for i, (u, v) in enumerate(pts):
        out[i] = (1.0 - u if mirror else u, v)
    return out


# ---------------------------------------------------------------- escena
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"

body_mat = material("CardBody", (0.030, 0.024, 0.055), metallic=0.92, roughness=0.34)
front_mat = material("CardFront", (1.0, 1.0, 1.0), metallic=0.10, roughness=0.42)
back_mat = material("CardBack", (1.0, 1.0, 1.0), metallic=0.10, roughness=0.42)
frame_mat = material("CardFrame", (0.72, 0.78, 0.86), metallic=1.0, roughness=0.18)

# --- carcasa: silueta extruida y biselada
bm = bmesh.new()
base = [bm.verts.new(to_3d(u, v, -T * 0.5)) for u, v in OUTLINE]
bottom = bm.faces.new(base)
bm.faces.ensure_lookup_table()
res = bmesh.ops.extrude_face_region(bm, geom=[bottom])
top_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
bmesh.ops.translate(bm, verts=top_verts, vec=(0.0, T, 0.0))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.bevel(
    bm,
    geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
    offset=BEVEL,
    segments=2,
    profile=0.62,
    affect="EDGES",
    clamp_overlap=True,
)
bm.normal_update()
body_me = bpy.data.meshes.new("CardBody")
bm.to_mesh(body_me)
bm.free()
body_me.materials.append(body_mat)
body = bpy.data.objects.new("CardBody", body_me)
bpy.context.collection.objects.link(body)

# --- caras texturizadas (ligeramente por delante del cuerpo)
FRONT_OUTLINE = inset_polygon(OUTLINE, 0.020)
BACK_OUTLINE = OUTLINE  # el dorso llega hasta el borde para que la textura cierre

front = new_object(
    "CardFront",
    [to_3d(u, v, -T * 0.5 - 0.0012) for u, v in FRONT_OUTLINE],
    [tuple(range(len(FRONT_OUTLINE)))],
    front_mat,
    uvs=face_uvs(FRONT_OUTLINE),
)
back = new_object(
    "CardBack",
    [to_3d(u, v, T * 0.5 + 0.0012) for u, v in BACK_OUTLINE],
    [tuple(range(len(BACK_OUTLINE)))[::-1]],
    back_mat,
    uvs=face_uvs(BACK_OUTLINE, mirror=True),
)

# --- aro metálico luminoso que sigue la silueta (bisel del marco)
ring_in = inset_polygon(OUTLINE, 0.022)
ring_verts = []
ring_faces = []
for i, (u, v) in enumerate(OUTLINE):
    ring_verts.append(to_3d(u, v, -T * 0.5 - 0.0026))
for u, v in ring_in:
    ring_verts.append(to_3d(u, v, -T * 0.5 - 0.0026))
n = len(OUTLINE)
for i in range(n):
    a, b = i, (i + 1) % n
    c, d = n + b, n + a
    ring_faces.append((a, b, c, d))
ring = new_object("CardRim", ring_verts, ring_faces, frame_mat)

# --- tornillos/ojales decorativos (dos muescas de la esquina superior)
hole_mat = material("CardHole", (0.02, 0.02, 0.03), metallic=0.4, roughness=0.7)
for oi, (u, v) in enumerate(((0.055, 0.962), (0.055, 0.885), (0.055, 0.042))):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.011, depth=0.006, vertices=18,
                                        location=to_3d(u, v, -T * 0.5 - 0.003))
    hole = bpy.context.object
    hole.name = "CardHole_%d" % oi
    hole.rotation_euler = (math.radians(90), 0, 0)
    hole.data.materials.append(hole_mat)

# --- bisel luminoso del borde interior (aporta brillo al bloom)
glow_mat = material("CardGlow", (0.02, 0.02, 0.03), roughness=0.4,
                    emission=(0.55, 0.24, 1.0), strength=3.2)
glow_pts = inset_polygon(OUTLINE, 0.024)
glow_in = inset_polygon(OUTLINE, 0.036)
gv, gf, m = [], [], len(glow_pts)
y = -T * 0.5 - 0.0032
gv = [to_3d(u, v, y) for u, v in glow_pts] + [to_3d(u, v, y) for u, v in glow_in]
for i in range(m):
    a, b = i, (i + 1) % m
    gf.append((a, b, m + b, m + a))
new_object("CardGlow", gv, gf, glow_mat)

# ---------------------------------------------------------------- guardar
for ob in bpy.context.scene.objects:
    ob.select_set(True)
bpy.context.view_layer.objects.active = body

os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    export_apply=True,
    export_cameras=False,
    export_lights=False,
    export_yup=True,
)
print("[card] GLB ->", GLB_PATH, os.path.getsize(GLB_PATH), "bytes")
