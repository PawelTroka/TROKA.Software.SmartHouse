"""Produce temporary 0.5 m occupied foliage cells for a sensitivity check.
Source folder takes <tile>.laz and Sopot and Gdańsk rasters named 2264.asc and 2261.asc.
"""
from pathlib import Path
import json,sys
import numpy as np
import laspy
from scipy.ndimage import map_coordinates
root = Path(__file__).resolve().parents[1]/'data'
base = Path(sys.argv[1])
for name in ['orla-1','emilii-plater-43','kaszubska-2a']:
    data=json.loads((root/(name+'.json')).read_text())
    c=data['coordinates']
    o=np.array(c['localOriginEN'])
    m=np.array([c['xUnitEN'],c['yUnitEN']])
    centre=np.array(data['neighborhood']['referenceXY'])
    arr=[]
    df=base/('2264.asc' if name=='kaszubska-2a' else '2261.asc')
    with df.open() as f:
        header=[float(f.readline().split()[1]) for _ in range(6)]
        dtm=np.loadtxt(f)[::-1]
    for tile in data['existingVegetation']['sources'][0]['tiles']:
        code=tile['url'].split('_')[1]
        with laspy.open(base/(code+'.laz')) as src:
            for ch in src.chunk_iterator(1000000):
                c=np.asarray(ch.classification)
                en=np.column_stack([ch.x,ch.y])
                keep=(c>=3)&(c<=5)&~np.asarray(ch.withheld,dtype=bool)
                keep &= np.sum((en-o-centre@m)**2,axis=1)<=46**2
                if not keep.any(): continue
                points=en[keep]
                z=np.asarray(ch.z)[keep]
                h=z-map_coordinates(dtm,(points[:,::-1]-[header[3],header[2]]).T,order=1,cval=-9999)
                arr.append(np.column_stack([(points-o)@m.T,z])[(h>=1)&(h<=45)])
    points=np.concatenate(arr)
    grid=np.unique(np.floor(points*2).astype(np.int16),axis=0)
    print(name,len(points),len(grid),flush=True)
    (base/(name+'.cells')).write_bytes(grid.astype('<i2').tobytes())
