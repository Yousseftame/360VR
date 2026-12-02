import bpy, mathutils
sc = bpy.context.scene
print("ENGINE", sc.render.engine, "UNITS", sc.unit_settings.system, sc.unit_settings.scale_length)
print("WORLD", sc.world.name if sc.world else None, [n.type for n in sc.world.node_tree.nodes] if sc.world and sc.world.use_nodes else "")
for img in bpy.data.images: print("IMG", img.name, img.filepath, img.size[:])
mn = mathutils.Vector((1e9,)*3); mx = -mn
rows = []
for o in sc.objects:
    if o.type == 'MESH':
        bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
        lo = mathutils.Vector([min(v[i] for v in bb) for i in range(3)])
        hi = mathutils.Vector([max(v[i] for v in bb) for i in range(3)])
        mn = mathutils.Vector([min(mn[i], lo[i]) for i in range(3)]); mx = mathutils.Vector([max(mx[i], hi[i]) for i in range(3)])
        rows.append((o.name, len(o.data.polygons), [m.name for m in o.data.materials][:3], tuple(round(x,1) for x in lo), tuple(round(x,1) for x in hi), o.hide_render))
    else:
        rows.append((o.name, o.type, tuple(round(x,2) for x in o.location), o.hide_render))
for r in rows: print("OBJ", r)
print("BOUNDS", tuple(round(x,1) for x in mn), tuple(round(x,1) for x in mx))
print("MATS", [m.name for m in bpy.data.materials])
