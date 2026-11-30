"""Renderiza las tres vistas del tablero desde tablero_girardota.blend.

Uso:
    blender -b blender/tablero_girardota.blend -P blender/render_views.py
"""
import os
import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "shots")
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.image_settings.file_format = "PNG"

for name in ("Colombia", "Antioquia", "Girardota"):
    cam = bpy.data.objects.get("Cam_" + name)
    marker = scene.timeline_markers.get(name)
    if not cam:
        print("[skip]", name)
        continue
    # los marcadores con cámara tienen prioridad: hay que situarse en su frame
    if marker:
        scene.frame_set(marker.frame)
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT, "blender_" + name.lower() + ".png")
    bpy.ops.render.render(write_still=True)
    print("[ok]", scene.render.filepath)
