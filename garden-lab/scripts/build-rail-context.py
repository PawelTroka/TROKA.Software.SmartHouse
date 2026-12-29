"""Generate measured transport context and parcel quantities for Garden Lab.
See docs/coastal-1.47.md for source filenames and coordinate definitions.
"""
import sys,json,xml.etree.ElementTree as ET
from pathlib import Path
from pyproj import Transformer
import numpy as np
from shapely import geometry as g, contains_xy, affinity
from shapely.ops import nearest_points, unary_union
from scipy.ndimage import map_coordinates
from PIL import Image
root=Path(__file__).resolve().parents[1]/'data'
directory=Path(sys.argv[1])
project=Transformer.from_crs(4326,2180,always_xy=True)
DATE='2026-12-29'
def loadways(name):
    doc=ET.parse(directory/name)
    nodes={v.get('id'):project.transform(float(v.get('lon')),float(v.get('lat'))) for v in doc.iter('node')}
    ways=[]
    for way in doc.iter('way'):
        tags={e.get('k'):e.get('v') for e in way.findall('tag')}
        if tags.get('railway') not in ['rail','tram','platform'] and tags.get('highway') not in ['residential','primary','secondary','tertiary','unclassified']:continue
        coords=[nodes[z.get('ref')] for z in way.findall('nd')]
        if len(coords)>1:ways.append((way.get('id'),tags,g.LineString(coords)))
    return ways

def rect(t,margin=0):
    return g.box(t['x']-margin,t['y']-margin,t['x']+t['width']+margin,t['y']+t.get('length',t.get('depth'))+margin)

def garden(s,d,ground):
    parcel=g.Polygon(s['boundary'])
    rear=parcel.intersection(g.box(-500,s['rearMidpoint'][1],500,500)).difference(g.Polygon(s['house']['footprint']))
    gross=rear.area
    for b in d['buildings']:
        if b['id'] in s.get('retainedBuildingIds',[]):rear=rear.difference(g.Polygon(b['footprint']))
    pool=rect(s['pool'],.28)
    residual=rear.difference(unary_union([pool,rect(s['terrace']),rect(s['jacuzzi'])]))
    for key in ['pond','gazebo']:
        if key in s.get('gardenTraces',{}):residual=residual.difference(g.Polygon(s['gardenTraces'][key]))
    crowns=unary_union([affinity.scale(g.Point(c['x'],c['y']).buffer(1),c['radiusX'],c['radiusY']) for c in d['existingVegetation']['canopies']])
    # 25 cm sampling and central differences over 2 m. Count only open ground
    # with at least 1 m to the parcel edge, excluding hardscape and traces.
    x,y=np.meshgrid(np.arange(-4,28,.25)+.125,np.arange(0,46,.25)+.125)
    incl=contains_xy(residual.intersection(parcel.buffer(-1)),x,y)
    x,y=x[incl],y[incl]
    slope=np.hypot(ground(x+1,y)-ground(x-1,y),ground(x,y+1)-ground(x,y-1))/2
    gentle=float((slope<=.10).sum())/16
    px,py=np.meshgrid(np.arange(pool.bounds[0],pool.bounds[2],.1),np.arange(pool.bounds[1],pool.bounds[3],.1))
    return {k:round(v,2) for k,v in dict(plot=parcel.area,rearGross=gross,rearOpen=rear.area,remaining=residual.area,
        gentleInside=gentle,water=rect(s['pool']).area,copingArea=pool.area,poolRelief=float(np.ptp(ground(px,py))),
        crownOverlap=pool.intersection(crowns).area).items()}

def build(name):
    sopot=name=='kaszubska-2a'
    d=json.loads((root/(name+'.json')).read_text())
    s=d['site'];c=d['coordinates']
    o=np.array(c['localOriginEN']);m=np.array([c['xUnitEN'],c['yUnitEN']])
    def en(xy):return np.asarray(xy)@m+o
    def local(coords):return (np.array(coords)-o)@m.T
    def rnd(a):return np.round(a,3).tolist()
    native=directory/('2264.asc' if sopot else '2261.asc')
    with native.open() as f:
        header=[float(f.readline().split()[1]) for i in range(6)]
        dtm=np.loadtxt(f)[::-1]
    def ground(x,y):
        e,n=o[0]+x*m[0,0]+y*m[1,0],o[1]+x*m[0,1]+y*m[1,1]
        z=map_coordinates(dtm,[np.atleast_1d(n)-header[3],np.atleast_1d(e)-header[2]],order=1,cval=-9999)
        assert np.min(z)>-100, (name,z.min(),np.min(e),np.max(e),np.min(n),np.max(n))
        return z
    def elevated(coords):
        a=np.array(coords);return rnd(np.column_stack([a,ground(*a.T)]))
    parcel=g.Polygon(s['boundary'])
    chair=g.Point(s['observers']['garden'])
    house=g.Polygon(s['house']['footprint'])
    pool=rect(s['pool']).centroid
    terrace=rect(s['terrace']).centroid
    file='sopot' if sopot else 'map'
    ways=loadways(file)
    bbox='18.547,54.454,18.558,54.461' if sopot else '18.629,54.403,18.640,54.411'
    # Local grid covering the plot, the nearest tracks and the intervening ground.
    bounds={'kaszubska-2a':[-134,-74,58,78],'orla-1':[-156,-156,156,96],'emilii-plater-43':[-172,-282,166,78]}[name]
    x0,y0,x1,y1=bounds;step=2 if sopot else 4
    x,y=np.meshgrid(np.arange(x0,x1+1,step),np.arange(y0,y1+1,step))
    grid=ground(x,y)
    view=g.box(*bounds)
    tracks=[];roads=[];platforms=[];groups={}
    for osm,tags,line in ways:
        xy=g.LineString(local(line.coords))
        part=xy.intersection(view)
        if part.is_empty:continue
        cat=tags.get('railway')
        for path in getattr(part,'geoms',[part]):
            if path.length<1:continue
            if cat in ['rail','tram']:
                key=tags.get('ref') if cat=='rail' else 'tram'
                if key not in ('202','250','tram'):continue
                groups.setdefault(key,[]).append(path)
                tracks.append(dict(osm=osm,source=key,xyz=elevated(path.segmentize(3).coords)))
            elif cat=='platform':platforms.append(elevated(path.segmentize(4).coords))
            elif 'highway' in tags and path.length>8:roads.append(elevated(path.simplify(.5).segmentize(6).coords))
    metrics={}
    for k,paths in sorted(groups.items()):
        geometry=unary_union(paths)
        start,end=nearest_points(chair,geometry)
        path=g.LineString([start,end])
        metrics[k]={key:round(obj.distance(geometry),1) for key,obj in [('parcel',parcel),('house',house),('garden',chair),('pool',pool),('terrace',terrace)]}
        metrics[k]['profile']=elevated(path.segmentize(1).coords)
        metrics[k]['trackCount']=len(set(t['osm'] for t in tracks if t['source']==k))
    context=dict(siteId=name,date=DATE,bounds=bounds,terrain=dict(n=grid.shape[1],rows=grid.shape[0],step=step,z=np.round(grid,2).flatten().tolist()),
        tracks=tracks,platforms=platforms,roads=roads,metrics=metrics,area=garden(s,d,ground),
        mapUrl='https://api.openstreetmap.org/api/0.6/map?bbox='+bbox,
        copyright='© OpenStreetMap contributors, ODbL',terrainUrl=next(src['url'] for src in d['sources'] if '.asc' in src.get('url','')))
    if not sopot:
        context['city']={}
        # Convert the official map classes back to their ordinal values. A
        # transparent pixel stays unclassified. No noise floor is assigned.
        for typ in ['Tramwaj','Drogi']:
            for time in ['LDWN','LN']:
                key='Halas_'+typ+'_'+time
                url='https://geogdansk.pl/server/rest/services/WSrod/'+key+'/MapServer'
                renderer=json.loads((directory/('desc'+key)).read_text())['drawingInfo']['renderer']
                info=renderer['uniqueValueInfos']
                classes=[i['label'] for i in info]
                img=np.asarray(Image.open(directory/('img'+key)))
                assert img.shape==(670,970,4)
                def sample(x,y):
                    e,n=o[0]+x*m[0,0]+y*m[1,0],o[1]+x*m[0,1]+y*m[1,1]
                    a=img[(727370-n).astype(int),(e-475660).astype(int)]
                    colors=np.array([i['symbol']['color'][:3] for i in info],dtype=float)
                    index=np.argmin(np.sum((a[...,None,:3]-colors)**2,axis=-1),axis=-1)
                    return np.where(a[...,3]>127,index+1,0)
                xx,yy=np.meshgrid(np.arange(x0+1,x1,2),np.arange(y0+1,y1,2))
                a=sample(xx,yy)
                spans=[]
                for j,row in enumerate(a):
                    prev=0
                    for i in np.flatnonzero(np.diff(np.r_[row,0]))+1:
                        if row[prev]:spans.append([int(prev),j,int(i-prev),int(row[prev])])
                        prev=i
                points=np.array([s['observers']['garden'],s['observers']['front'],pool.coords[0],terrace.coords[0]])
                result=sample(*points.T)
                context['city'][typ+time]=dict(source=url,labels=classes,spans=spans,
                    samples={k:classes[v-1] if v else None for k,v in zip(['garden','front','pool','terrace'],result)})
    print(name,context['area'],{k:[v['parcel'],v['house'],v['pool'],v['garden'],v['profile'][0][-1],v['profile'][-1][-1]] for k,v in metrics.items()})
    (root/(name+'-rail.json')).write_text(json.dumps(context,ensure_ascii=False,separators=(',',':'))+'\n')
for name in ['kaszubska-2a','orla-1','emilii-plater-43']: build(name)
