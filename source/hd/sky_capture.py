"""Extract the upper hemisphere of the original Poly Haven HDRI through Blender.
blender -b --factory-startup -P source/hd/sky_capture.py -- sky.npy
"""
from pathlib import Path
import sys, bpy, numpy as np
def load():
    source=Path(__file__).resolve().parent/'kloofendal_48d_partly_cloudy_puresky_4k.hdr'
    img=bpy.data.images.load(str(source))
    w,h=img.size
    print('HDR',img.colorspace_settings.name,w,h)
    assert w==4096 and h==2048
    pixels=np.empty(4*w*h,np.float32)
    img.pixels.foreach_get(pixels)
    # Blender's first row is the base of an image. y=0 here is the horizon.
    a=pixels.reshape(h,w,4)[h//2:,:,:3].copy()
    return a
if __name__=='__main__':
    data=load()
    flat=data[:,:,1]
    j,i=np.unravel_index(np.argmax(flat),flat.shape)
    print('peak',int(i),int(j),round(i/4096,6),round(j/1024*90,4),data[j,i].tolist())
    for label,b in [('all',flat),('low',flat[:174]),('mid',flat[174:600]),('high',flat[600:])]:
        print(label,np.percentile(b,[1,15,42,50,65,90,97,99.5,99.95,99.98]))
    assert '--' in sys.argv
    np.save(Path(sys.argv[-1]),data)
