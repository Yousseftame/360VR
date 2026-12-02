"""Makes 480x240 thumbnails next to each rendered panorama.
  blender -b --python tools/blender/thumbs.py -- public/panos
"""
import bpy, sys, os, glob

folder = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
scene = bpy.context.scene
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 82
for path in sorted(glob.glob(os.path.join(folder, '*.jpg'))):
    if path.endswith('-thumb.jpg'):
        continue
    img = bpy.data.images.load(path)
    img.scale(480, 240)
    out = path[:-4] + '-thumb.jpg'
    img.save_render(out, scene=scene)
    bpy.data.images.remove(img)
    print('THUMB', os.path.basename(out))
