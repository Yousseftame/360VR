"""
Exports the Barcelona Pavilion architecture as a compact GLB for the 3D mini-map.
The mini-map then shows the SAME walls, glass, pool and furniture the 360°
panoramas were rendered from, so they always match.

  blender -b pavillon_barcelone_v1.2.blend --python tools/blender/export_map.py -- public/map/pavilion.glb
"""
import bpy, sys, os

out = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
os.makedirs(os.path.dirname(out), exist_ok=True)

SKIP = {'tree_scatter_plane', 'lotus_scattering_plane', 'pebbles_scatter'}
scene = bpy.context.scene

bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
    keep = o.type in ('MESH', 'EMPTY') and o.name not in SKIP and not o.hide_render
    o.select_set(keep)

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='NONE',  # the map uses its own clean palette (see minimap.js)
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
print('EXPORTED', out, os.path.getsize(out) // 1024, 'KB')
