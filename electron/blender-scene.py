import bpy
import json
import os
from mathutils import Vector

output_path = os.environ.get("RIXA_OUTPUT_FILE")
spec_path = os.environ.get("RIXA_SCENE_SPEC")
if not output_path or not output_path.lower().endswith(".blend"):
    raise RuntimeError("A user-selected .blend output path is required.")
if not spec_path or not os.path.isfile(spec_path):
    raise RuntimeError("A validated local scene plan is required.")

with open(spec_path, "r", encoding="utf-8") as spec_file:
    scene_spec = json.load(spec_file)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = scene_spec["title"]


def add_material(name, color, roughness):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1.0)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Roughness"].default_value = roughness
    return material


for item in scene_spec["objects"]:
    shape = item["shape"]
    location = item["position"]
    if shape == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    elif shape == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.5, location=location)
    elif shape == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.5, depth=1.0, location=location)
    elif shape == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.5, depth=1.0, location=location)
    elif shape == "torus":
        bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=12, location=location)
    elif shape == "plane":
        bpy.ops.mesh.primitive_plane_add(size=1.0, location=location)
    else:
        raise RuntimeError("The scene contains an unsupported shape.")

    obj = bpy.context.object
    obj.name = item["name"]
    obj.dimensions = item["dimensions"]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(add_material(
        "%s material" % item["name"],
        item["color"],
        item["roughness"],
    ))

bpy.ops.object.light_add(type="AREA", location=scene_spec["light"]["position"])
light = bpy.context.object
light.name = "RIXA scene key light"
light.data.energy = scene_spec["light"]["energy"]
light.data.color = scene_spec["light"]["color"]
light.data.shape = "DISK"
light.data.size = 5.0
light.rotation_euler = (Vector((0.0, 0.0, 0.0)) - light.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.camera_add(location=scene_spec["camera"]["position"])
camera = bpy.context.object
camera.name = "RIXA scene camera"
camera.rotation_euler = (Vector((0.0, 0.0, 0.0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.lens = scene_spec["camera"]["lens"]
scene.camera = camera

world = bpy.data.worlds.new("RIXA studio world")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.16, 0.19, 0.25, 1.0)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5
scene.render.resolution_x = 1280
scene.render.resolution_y = 960
scene.render.resolution_percentage = 100
render_engines = {item.identifier for item in scene.render.bl_rna.properties["engine"].enum_items}
scene.render.engine = next(
    engine for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "BLENDER_WORKBENCH")
    if engine in render_engines
)

bpy.ops.wm.save_as_mainfile(filepath=output_path)
