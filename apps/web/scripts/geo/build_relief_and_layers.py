import json, math, numpy as np
from PIL import Image, ImageEnhance
from shapely.geometry import shape, box, mapping, Polygon, MultiPolygon, LineString, MultiLineString
from shapely.ops import unary_union, transform
Z=8; X0=137; Y0=90
xs=range(137,149); 
import glob
ys=sorted(set(int(p.split('_')[1].split('.')[0]) for p in glob.glob('tiles/*.jpeg')))
mos=Image.new('RGB',(len(xs)*256,len(ys)*256))
for i,x in enumerate(xs):
    for j,y in enumerate(ys):
        mos.paste(Image.open(f'tiles/{x}_{y}.jpeg').convert('RGB'),(i*256,j*256))
M=np.asarray(mos).astype(np.float32)
S=4; W=int(608*S); H=int(round(457.6*S))
px=np.arange(W)+.5; py=np.arange(H)+.5
lon=13+px/(38*S); lat=47-py/(52*S)
TX=((lon+180)/360*2**Z-X0)*256
r=np.radians(lat); TY=((1-np.log(np.tan(r)+1/np.cos(r))/np.pi)/2*2**Z-ys[0])*256
gx,gy=np.meshgrid(TX-.5,TY-.5)
x0=np.floor(gx).astype(int); y0=np.floor(gy).astype(int); fx=(gx-x0)[...,None]; fy=(gy-y0)[...,None]
x0=np.clip(x0,0,M.shape[1]-2); y0=np.clip(y0,0,M.shape[0]-2)
out=(M[y0,x0]*(1-fx)*(1-fy)+M[y0,x0+1]*fx*(1-fy)+M[y0+1,x0]*(1-fx)*fy+M[y0+1,x0+1]*fx*fy)
im=Image.fromarray(np.clip(out,0,255).astype(np.uint8))
im=ImageEnhance.Color(im).enhance(0.92); im=ImageEnhance.Contrast(im).enhance(1.06); im=ImageEnhance.Brightness(im).enhance(1.04)
im.save('relief.jpg',quality=84,optimize=True,progressive=True)
print('raster',im.size)

def pj(x,y,z=None): return ((np.asarray(x)-13)*38,(47-np.asarray(y))*52)
BB=box(12.6,37.9,29.4,47.3)
def load(n): return json.load(open(n))['features']
def fmt(v): return ('%.1f'%v).rstrip('0').rstrip('.')
def path_poly(g):
    polys=[g] if g.geom_type=='Polygon' else list(getattr(g,'geoms',[]))
    d=[]
    for p in polys:
        if p.is_empty: continue
        for ring in [p.exterior]+list(p.interiors):
            c=list(ring.coords)
            if len(c)<4: continue
            d.append('M'+' '.join(fmt(a)+','+fmt(b) for a,b in c[:-1])+'Z')
    return ''.join(d)
def path_line(g):
    ls=[g] if g.geom_type=='LineString' else [x for x in getattr(g,'geoms',[]) if x.geom_type=='LineString']
    return ''.join('M'+' '.join(fmt(a)+','+fmt(b) for a,b in l.coords) for l in ls if len(l.coords)>1)
def P(g,tol): return transform(pj,g).simplify(tol,preserve_topology=True)

land=unary_union([shape(f['geometry']).intersection(BB) for f in load('ne_10m_land.geojson') if shape(f['geometry']).intersects(BB)])
land=P(land,0.35); land=MultiPolygon([p for p in (land.geoms if land.geom_type=='MultiPolygon' else [land]) if p.area>2])
out={'land':path_poly(land)}
riv=[]
for f in load('ne_10m_rivers_lake_centerlines.geojson'):
    g=shape(f['geometry']); pr=f['properties']
    if not g.intersects(BB) or pr.get('featurecla')!='River' or (pr.get('scalerank') or 99)>(9 if g.intersects(box(14,39.5,25.5,46.5)) else 6): continue
    riv.append(((pr.get('scalerank') or 9), path_line(P(g.intersection(BB),0.4)), pr.get('name')))
out['rivers']=[[1 if s<=4 else 2 if s<=6 else 3, d] for s,d,n in sorted(riv,key=lambda r:-r[0]) if d]
print('rivers',sorted(set(n for s,d,n in riv if n)))
lk=[path_poly(P(shape(f['geometry']).intersection(BB),0.3)) for f in load('ne_10m_lakes.geojson') if shape(f['geometry']).intersects(BB) and (f['properties'].get('scalerank') or 99)<=7]
out['lakes']=''.join(lk)
bl=[path_line(P(shape(f['geometry']).intersection(BB),0.4)) for f in load('ne_10m_admin_0_boundary_lines_land.geojson') if shape(f['geometry']).intersects(BB)]
out['borders']=''.join(bl)
C={}
for f in load('ne_10m_admin_0_countries.geojson'):
    a=f['properties']['ADM0_A3']; C[a]=shape(f['geometry'])
def ring(g,tol):
    g=transform(lambda x,y,z=None:(x,y),g)
    big=max((g.geoms if g.geom_type=='MultiPolygon' else [g]),key=lambda p:p.area).simplify(tol,preserve_topology=True)
    return [[round(x,3),round(y,3)] for x,y in list(big.exterior.coords)[:-1]]
out['serbia']=ring(C['SRB'],0.02)
out['kosovo']=ring(C.get('KOS'),0.02)
yu=unary_union([C[k].buffer(0.01) for k in ['SVN','HRV','BIH','SRB','KOS','MNE','MKD']]).buffer(-0.01)
out['yugo']=ring(yu,0.03)
print({k:(len(v) if isinstance(v,(str,list)) else v) for k,v in out.items()})
json.dump(out,open('geo.json','w'),separators=(',',':'))
