import bpy, bmesh, mathutils
s = bpy.context.scene
for o in s.objects:
    if o.type != 'MESH' or o.name in ('tree_scatter_plane','lotus_scattering_plane','water_plane_still','pebbles_scatter','Plane','Plane.001','Plane.004','Plane.003'): continue
    zs = [ (o.matrix_world @ v.co).z for v in o.data.vertices ]
    if max(zs) - min(zs) < 1.0: continue
    top = max(zs)
    faces = []
    for p in o.data.polygons:
        n = (o.matrix_world.to_3x3() @ p.normal)
        c = o.matrix_world @ p.center
        if n.z > 0.9 and abs(c.z - top) < 0.05:
            pts = [o.matrix_world @ o.data.vertices[i].co for i in p.vertices]
            faces.append([(round(v.x,2), round(v.y,2)) for v in pts])
    print('WALL', o.name, [m.name for m in o.data.materials], 'z', round(min(zs),2), round(top,2), faces)

# Write footprints for validation / map
import json, sys
if '--' in sys.argv:
    out = sys.argv[sys.argv.index('--') + 1]
    data = []
    for o in s.objects:
        if o.type != 'MESH' or o.name in ('tree_scatter_plane','lotus_scattering_plane','water_plane_still','pebbles_scatter','Plane','Plane.001','Plane.004','Plane.003'): continue
        zs = [(o.matrix_world @ v.co).z for v in o.data.vertices]
        if max(zs) - min(zs) < 1.0 or max(zs) < 3: continue
        top = max(zs)
        for p in o.data.polygons:
            n = o.matrix_world.to_3x3() @ p.normal; c = o.matrix_world @ p.center
            if n.z > 0.9 and abs(c.z - top) < 0.05:
                pts = [o.matrix_world @ o.data.vertices[i].co for i in p.vertices]
                data.append({'name': o.name, 'mat': o.data.materials[0].name if o.data.materials else '', 'pts': [[round(v.x,3), round(v.y,3)] for v in pts]})
    json.dump(data, open(out, 'w'))
    print('WROTE', out, len(data))
