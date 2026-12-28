"""Export the posed controller from Paper Lee's Volley source, leaving it untouched.

blender -b --factory-startup --disable-autoexec /path/to/hand_instructions_packed.blend --python-exit-code 1 -P _portfolio/tools/export-controller.py

The GLB faces +Z. Overlay a 0.462 x 1 display (radius 0.061) at z=0.0045.
Mirror the model alone on X to make a left hand with readable screen content.
"""

from math import cos, pi, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def bake_contact(mesh, tree):
    """Short cosine-weighted rays preserve soft contact shadows at mobile cost."""
    rays = []
    for i in range(64):
        r = sqrt((i + 0.5) / 64)
        theta = pi * (3 - sqrt(5)) * i
        rays.append(Vector((r * cos(theta), r * sin(theta), sqrt(1 - r * r))))
    colors = mesh.color_attributes.new(name="Contact", type="BYTE_COLOR", domain="POINT")
    for v in mesh.vertices:
        origin = v.co + v.normal * 0.001
        rotation = v.normal.to_track_quat("Z", "Y")
        shade = 0
        for ray in rays:
            distance = tree.ray_cast(origin, rotation @ ray, 0.16)[3]
            if distance is not None:
                shade += 1 - distance / 0.16
        k = shade / len(rays)
        colors.data[v.index].color = (1 - 0.62*k, 1 - 0.78*k, 1 - 0.84*k, 1)


source = bpy.data.scenes["Scan QR code"]
bpy.context.window.scene = source
source.frame_set(1)
graph = bpy.context.evaluated_depsgraph_get()
phone = source.objects["Phone high res.004"].evaluated_get(graph)
# Authoring units, with the display surface on the negative Y side of the case.
normalize = Matrix.Scale(1 / 1.3556, 4) @ Matrix.Translation((0, 0.0334, 0))
relative = normalize @ phone.matrix_world.inverted()
scene = bpy.data.scenes.new("Controller")
points, faces = [], []
for name, original, color, metal, rough in [
    ("Hand", "Hand.013", (0.92, 0.55, 0.33), 0, 0.66),
    ("Sleeve", "Sleeve.013", (0.97, 0.29, 0.055), 0, 0.72),
    ("Case", phone.name, (0.84, 0.82, 0.75), 0.30, 0.32),
]:
    obj = source.objects[original].evaluated_get(graph)
    mesh = bpy.data.meshes.new_from_object(obj)
    mesh.transform(relative @ obj.matrix_world)
    mesh.name = name
    mesh.materials.clear()
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1)
    material.metallic, material.roughness = metal, rough
    material.use_backface_culling = True
    mesh.materials.append(material)
    for face in mesh.polygons:
        face.material_index = 0
        faces.append([len(points) + index for index in face.vertices])
    points.extend(v.co.copy() for v in mesh.vertices)
    part = bpy.data.objects.new(name, mesh)
    part.rename(name, mode="ALWAYS")
    scene.collection.objects.link(part)

bpy.context.window.scene = scene
tree = BVHTree.FromPolygons(points, faces)
for obj in scene.objects:
    if obj.active_material.name != "Case":
        bake_contact(obj.data, tree)

output = Path(__file__).resolve().parents[2] / "assets/portfolio/models/controller.glb"
output.parent.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(output), export_format="GLB", use_active_scene=True,
    export_materials="VIEWPORT", export_vertex_color="ACTIVE",
    export_texcoords=False, export_image_format="NONE", export_animations=False,
    export_morph=False, export_skins=False, export_yup=True,
)
