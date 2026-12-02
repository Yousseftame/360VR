"""
Renders connected 360° equirectangular panoramas of the Barcelona Pavilion
scene with Cycles.

Usage (from the project root):
  blender -b pavillon_barcelone_v1.2.blend --python tools/blender/render_panos.py -- \
      --nodes tools/blender/nodes.json --out public/panos --width 4096 --samples 256 [--only 3,5]

nodes.json: [{"id": "1", "x": 10.3, "y": -1.0}, ...]  (Blender world meters, floor = podium)
Camera looks along +Y (north) at the image centre, so photo yaw 0 = north.
"""
import bpy, json, math, os, sys, time

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default

nodes = json.load(open(arg('--nodes')))
out_dir = os.path.abspath(arg('--out'))
width = int(arg('--width', 4096))
samples = int(arg('--samples', 256))
only = set(arg('--only').split(',')) if arg('--only') else None
eye = float(arg('--eye', 1.6))
floor_z = float(arg('--floor', 1.5))
os.makedirs(out_dir, exist_ok=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'

# GPU if available (CUDA/OptiX), otherwise CPU
prefs = bpy.context.preferences.addons['cycles'].preferences
device = 'CPU'
for backend in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = backend
        prefs.refresh_devices()
        gpus = [d for d in prefs.devices if d.type == backend]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == backend
            device = 'GPU'
            print('Using', backend, [d.name for d in gpus])
            break
    except TypeError:
        pass
scene.cycles.device = device

scene.cycles.samples = samples
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.02
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.max_bounces = 8
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.cycles.sample_clamp_indirect = 10
scene.render.use_compositing = False  # skip the old vignette/lens comp
scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.name for i in type(scene.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Filmic'
scene.view_settings.look = 'None'

# ---------------------------------------------------------------------------
# Bright clear-sky daylight (replaces the original moody sunset world)
# ---------------------------------------------------------------------------
sun_elev = math.radians(float(arg('--sun-elev', 52)))
sun_azim = math.radians(float(arg('--sun-azim', 215)))  # compass degrees the sun is IN (215 = south-west)

world = bpy.data.worlds.new('ClearSky')
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
use_disc = arg('--sun-disc', '1') == '1'
sky.sun_disc = use_disc         # physically matched sun from the sky model (crisp shadows)
sky.sun_size = math.radians(0.545)
sky.sun_intensity = float(arg('--sun-intensity', 1.0))
sky.sun_elevation = sun_elev
sky.sun_rotation = math.pi / 2 - sun_azim  # Nishita rotation is measured from +X, counter-clockwise
sky.altitude = 100
sky.air_density = 1.0
sky.dust_density = float(arg('--dust', 0.25))
bg = nt.nodes.new('ShaderNodeBackground')
bg.inputs['Strength'].default_value = float(arg('--sky-strength', 0.28))
out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
scene.world = world

for o in list(scene.objects):
    if o.type == 'LIGHT' and o.data.type in ('SUN', 'AREA', 'SPOT', 'POINT') and o.name.startswith('Lamp'):
        o.hide_render = True
sun_data = bpy.data.lights.new('DaySun', 'SUN')
sun_data.energy = float(arg('--sun-strength', 4.5))
sun_data.angle = math.radians(0.8)
sun_data.color = (1.0, 0.96, 0.9)
sun = bpy.data.objects.new('DaySun', sun_data)
if not use_disc:
    scene.collection.objects.link(sun)
# Sun lamp shines along its local -Z. Point it FROM the sun direction.
sun.rotation_euler = (math.pi / 2 - sun_elev, 0, math.pi - sun_azim)
base_exposure = float(arg('--exposure', 0.0))
scene.view_settings.exposure = base_exposure

# Clean up the travertine floor: the original texture has heavy dark streaks that
# read as dirt in 360°. Blend it toward a clean cream stone colour.
def soften_material(name, colour, amount):
    mat = bpy.data.materials.get(name)
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    for node in list(nt.nodes):
        if node.type != 'TEX_IMAGE':
            continue
        for link in list(node.outputs['Color'].links):
            target = link.to_socket
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MIX'
            mix.inputs['Factor'].default_value = amount
            mix.inputs[7].default_value = (*colour, 1.0)  # B (colour) socket of the RGBA mix
            nt.links.remove(link)
            nt.links.new(node.outputs['Color'], mix.inputs[6])   # A
            nt.links.new(mix.outputs[2], target)                 # Result (RGBA)
    print('softened', name)

soften_material('pavet', (0.80, 0.74, 0.63), float(arg('--floor-clean', 0.55)))

scene.render.resolution_x = width
scene.render.resolution_y = width // 2
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 88

cam_data = bpy.data.cameras.new('PanoCam')
cam_data.type = 'PANO'
try:
    cam_data.panorama_type = 'EQUIRECTANGULAR'           # Blender 4.x
except AttributeError:
    cam_data.cycles.panorama_type = 'EQUIRECTANGULAR'    # older
cam = bpy.data.objects.new('PanoCam', cam_data)
scene.collection.objects.link(cam)
# Blender camera looks down -Z; rotate so it looks horizontally along +Y (north)
cam.rotation_euler = (math.pi / 2, 0, 0)
scene.camera = cam

for n in nodes:
    if only and n['id'] not in only:
        continue
    cam.location = (n['x'], n['y'], n.get('floor', floor_z) + n.get('eye', eye))
    scene.view_settings.exposure = base_exposure + n.get('exposure', 0.0)  # brighter under the roof
    scene.render.filepath = os.path.join(out_dir, f"pavilion-{n['id']}.jpg")
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {n['id']} in {time.time() - t:.0f}s -> {scene.render.filepath}", flush=True)
