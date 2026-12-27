import bpy
import os
from mathutils import Vector

output_path = os.environ.get("RIXA_OUTPUT_FILE")
if not output_path or not output_path.lower().endswith(".blend"):
    raise RuntimeError("A user-selected .blend output path is required.")

bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.7, texture_scale=None):
    material = bpy.data.materials.new(name)
    material.diffuse_color = color
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    if texture_scale:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = texture_scale
        noise.inputs["Detail"].default_value = 3.0
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.18
        bump.inputs["Distance"].default_value = 0.04
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return material


def add_cube(name, location, scale, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if bevel:
        modifier = obj.modifiers.new("Soft edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
    return obj


wall = make_material("Warm plaster with subtle procedural texture", (0.78, 0.60, 0.39, 1.0), 0.82, 38.0)
roof = make_material("Terracotta roof texture", (0.30, 0.075, 0.045, 1.0), 0.72, 12.0)
wood = make_material("Front door wood", (0.20, 0.075, 0.035, 1.0), 0.55, 8.0)
frame = make_material("Window frames", (0.90, 0.83, 0.65, 1.0), 0.38)
glass = make_material("Blue window glass", (0.12, 0.38, 0.55, 1.0), 0.2)
ground = make_material("Garden ground", (0.12, 0.24, 0.12, 1.0), 0.9, 5.0)

add_cube("House foundation", (0.0, 0.0, 0.12), (4.5, 3.8, 0.24), frame, 0.06)
add_cube("Main house walls", (0.0, 0.0, 1.42), (4.0, 3.4, 2.5), wall, 0.04)
add_cube("Front door", (0.65, -1.74, 0.88), (0.78, 0.12, 1.52), wood, 0.035)
add_cube("Door handle", (0.38, -1.82, 0.9), (0.06, 0.04, 0.06), frame, 0.02)

for window_index, x_position in enumerate((-1.15, 1.15), start=1):
    add_cube("Window glass %d" % window_index, (x_position, -1.74, 1.65), (0.86, 0.09, 0.78), glass, 0.025)
    add_cube("Window frame top %d" % window_index, (x_position, -1.81, 2.06), (0.96, 0.08, 0.09), frame)
    add_cube("Window frame bottom %d" % window_index, (x_position, -1.81, 1.24), (0.96, 0.08, 0.09), frame)
    for side in (-1, 1):
        add_cube("Window frame side %d %d" % (window_index, side), (x_position + side * 0.44, -1.81, 1.65), (0.09, 0.08, 0.82), frame)
    add_cube("Window crossbar %d" % window_index, (x_position, -1.82, 1.65), (0.055, 0.07, 0.78), frame)

roof_mesh = bpy.data.meshes.new("Gabled roof mesh")
roof_mesh.from_pydata(
    [
        (-2.4, -1.9, 2.62), (2.4, -1.9, 2.62), (0.0, -1.9, 4.1),
        (-2.4, 1.9, 2.62), (2.4, 1.9, 2.62), (0.0, 1.9, 4.1),
    ],
    [],
    [(0, 2, 5, 3), (2, 1, 4, 5), (0, 1, 2), (3, 5, 4), (0, 3, 4, 1)],
)
roof_mesh.materials.append(roof)
roof_object = bpy.data.objects.new("Textured gabled roof", roof_mesh)
bpy.context.collection.objects.link(roof_object)

add_cube("Front step", (0.65, -1.95, 0.18), (1.2, 0.5, 0.18), frame, 0.04)
bpy.ops.mesh.primitive_plane_add(size=200.0, location=(0.0, 0.0, -0.02))
ground_object = bpy.context.object
ground_object.name = "Ground plane"
ground_object.data.materials.append(ground)

world = bpy.data.worlds.new("Soft blue sky")
bpy.context.scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.22, 0.31, 0.43, 1.0)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.45

bpy.ops.object.light_add(type="AREA", location=(1.5, -5.0, 8.0))
key_light = bpy.context.object
key_light.name = "Large soft key light"
key_light.data.energy = 1100
key_light.data.shape = "DISK"
key_light.data.size = 7.0
key_light.rotation_euler = (Vector((0.0, 0.0, 1.5)) - key_light.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.light_add(type="AREA", location=(-5.0, 1.0, 5.0))
fill_light = bpy.context.object
fill_light.name = "Soft fill light"
fill_light.data.energy = 650
fill_light.data.size = 5.0
fill_light.rotation_euler = (Vector((0.0, 0.0, 1.5)) - fill_light.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.camera_add(location=(9.0, -13.0, 8.0))
camera = bpy.context.object
camera.name = "Home scene camera"
camera.rotation_euler = (Vector((0.0, 0.0, 1.8)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.lens = 50
bpy.context.scene.camera = camera

scene = bpy.context.scene
scene.render.resolution_x = 1600
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
render_engines = {item.identifier for item in scene.render.bl_rna.properties["engine"].enum_items}
scene.render.engine = next(
    engine for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "BLENDER_WORKBENCH")
    if engine in render_engines
)

bpy.ops.wm.save_as_mainfile(filepath=output_path)
