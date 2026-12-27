"""Preserve colour on transparent borders and coverage across texture reductions."""
import numpy as np
from pathlib import Path
from scipy.ndimage import distance_transform_edt
from PIL import Image
root=Path(__file__).resolve().parents[2]
source=Image.open(root/'source/hd/bracken_raw.png').convert('RGBA')
for n,p in [(2048,'source/hd/bracken.png'),(768,'assets/forest/bracken.png')]:
    arr=np.asarray(source.resize((n,n),Image.Resampling.LANCZOS)).copy()
    rr,cc=distance_transform_edt(arr[:,:,3]<92,return_distances=False,return_indices=True)
    valid=arr[:,:,3]<92
    arr[:,:,:3][valid]=arr[rr[valid],cc[valid],:3]
    arr[:,:,3]=(np.power(arr[:,:,3]/255.,.82)*255).astype('uint8')
    Image.fromarray(arr).save(root/p)
    print(n,round(np.mean(arr[:,:,3]/255.),4),(root/p).stat().st_size)
