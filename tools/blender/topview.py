"""Renders a quick top-down plan image (Workbench) to plan camera positions.
Image covers x in [cx - W/2, cx + W/2], y in [cy - H/2, cy + H/2] (Blender meters)."""
import bpy, sys, math
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]
cx, cy, W, H, px = -0.5, -0.5, 58.0, 29.0, 2320
s = bpy.context.scene
s.render.engine = 'BLENDER_WORKBENCH'
s.display.shading.light = 'STUDIO'
s.display.shading.color_type = 'MATERIAL'
s.display.shading.show_shadows = True
s.render.resolution_x = px
s.render.resolution_y = int(px * H / W)
s.render.film_transparent = False
for o in s.objects:
    if o.name in ('tree_scatter_plane', 'Plane.001', 'Plane.004'):
        o.hide_render = True
cd = bpy.data.cameras.new('Top'); cd.type = 'ORTHO'; cd.ortho_scale = W
cam = bpy.data.objects.new('Top', cd); s.collection.objects.link(cam)
cam.location = (cx, cy, 60); cam.rotation_euler = (0, 0, 0)
s.camera = cam
s.render.filepath = out
bpy.ops.render.render(write_still=True)
print('TOPVIEW', out)
