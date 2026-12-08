import json,math,re,sys,hashlib,shutil,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from ringlib import fdist,fit_core,Frame
root=sys.argv[1]; maps=root+'/public/maps-2d/apps/player/maps/meridian-centre'  # written for this one venue; re-seal afterwards with: npm run map:seal meridian-centre; bk=root+'/backups/maps-2d-2026-11-17'
for n in ('venue-map.json','venue-map.svg','manifest.json'):
    dst=bk+'/'+n.replace('.','.before-rings.',1)
    if not os.path.exists(dst): shutil.copy(maps+'/'+n,dst)
for n in ('venue-map.json','venue-map.svg','manifest.json'): shutil.copy(bk+'/'+n.replace('.','.before-rings.',1),maps+'/'+n)
d=json.load(open(maps+'/venue-map.json')); svg=open(maps+'/venue-map.svg').read()
mpu=d['elevationModel']['calibration']['metersPerUnit']
surf=next(s for s in d['shapes'].values() if 'surface_type_hockey' in s['groupPath'] and 'outline' in s['groupPath'])
xs=[p['x'] for p in surf['boundary'][0]]; ys=[p['y'] for p in surf['boundary'][0]]
ox=(min(xs)+max(xs))/2; oy=(min(ys)+max(ys))/2
P=lambda q:((q['x']-ox)*mpu,(q['y']-oy)*mpu)
secs=[s for s in d['sections'].values() if s['type']=='reserved' and re.fullmatch(r'\d+',s['name'])]
rws=[]
for s in secs:
    for r in s['rows'].values():
        if r['seats']: rws.append(dict(r=r,sid=s['id'],pts=[P(q) for q in r['seats']],plat=all((q.get('attributes') or {}).get('accessibility') for q in r['seats'])))
hx,hz=fit_core([w['pts'] for w in rws])
dOf=lambda p:fdist(p[0],p[1],hx,hz)
for w in rws: w['D']=sum(dOf(p) for p in w['pts'])/len(w['pts'])
by={}
for w in rws:
    if not w['plat']: by.setdefault(w['sid'],[]).append(w)
steps=[]
for l in by.values():
    l.sort(key=lambda w:w['D'])
    steps+=[l[i]['D']-l[i-1]['D'] for i in range(1,len(l)) if 0.5<l[i]['D']-l[i-1]['D']<1.5]
steps.sort(); pitch=steps[len(steps)>>1]
d0=min(w['D'] for w in rws if not w['plat'])
shift=0;err=float('inf')
for i in range(20):
    c=i*0.05; e=sum((((w['D']-d0)/pitch-c)-math.floor((w['D']-d0)/pitch-c+0.5))**2 for w in rws if not w['plat'])
    if e<err: err=e;shift=c
tot=0;cnt=0
for l in by.values():
    prev=-1
    for w in l:
        k=max(prev+1,math.floor((w['D']-d0)/pitch-shift+0.5),0); w['k']=k; prev=k; tot+=w['D']-k*pitch; cnt+=1
base=tot/cnt; F=Frame(hx,hz,base+8*pitch); T=F.T; toS,at,U,S=F.toS,F.at,F.U,F.S
new={}; moved=[]
for w in rws:
    D=w['D'] if w['plat'] else base+w['k']*pitch
    lst=[[qq,toS(*p)] for qq,p in zip(w['r']['seats'],w['pts'])]; r0=lst[0][1]
    for e in lst: e[1]=r0+((e[1]-r0+T/2)%T)-T/2
    lst.sort(key=lambda e:e[1]); st=0
    for i in range(1,len(lst)+1):
        if i<len(lst) and U(lst[i][1],D)-U(lst[i-1][1],D)<0.8: continue
        run=lst[st:i]; ua=U(run[0][1],D); ub=U(run[-1][1],D); st=i
        for j,e in enumerate(run):
            x,z=at(S(ua+(ub-ua)*j/(len(run)-1) if len(run)>1 else ua,D),D); nx=round(x/mpu+ox,2); ny=round(z/mpu+oy,2)
            moved.append(math.hypot(nx-e[0]['x'],ny-e[0]['y'])*mpu); e[0]['x']=nx; e[0]['y']=ny; new[e[0]['id']]=(nx,ny)
print('core',hx,hz,'pitch',round(pitch,3),'base',round(base,2),'seats',len(new),'mean move m',round(sum(moved)/len(moved),3),'max',round(max(moved),2))
# svg seats
cnt=0
def fix(m):
    global cnt
    tag=m.group(0); i=re.search(r'data-seat-id="([^"]+)"',tag)
    if not i or i.group(1) not in new: return tag
    w=float(re.search(r'\bwidth="([\d.]+)"',tag).group(1)); h=float(re.search(r'\bheight="([\d.]+)"',tag).group(1)); x,y=new[i.group(1)]; cnt+=1
    tag=re.sub(r'(\s)x="[^"]+"',lambda mm:'%sx="%s"'%(mm.group(1),round(x-w/2,2)),tag,1); return re.sub(r'(\s)y="[^"]+"',lambda mm:'%sy="%s"'%(mm.group(1),round(y-h/2,2)),tag,1)
svg=re.sub(r'<rect\b[^>]*data-seat-id="[^"]+"[^>]*>',fix,svg); print('svg seats moved',cnt)
# rink: a little larger about its centre, so the walkway beside the boards is two people wide
gx,gy=15,11; hw=(max(xs)-min(xs))/2; hh=(max(ys)-min(ys))/2; sx=(hw+gx)/hw; sy=(hh+gy)/hh
for s in d['shapes'].values():
    gp=s.get('groupPath') or []
    if 'surface_type_hockey' in gp or 'elevation_line' in gp:
        for ring in s.get('boundary') or []:
            for p in ring: p['x']=round(ox+(p['x']-ox)*sx,2); p['y']=round(oy+(p['y']-oy)*sy,2)
        if s.get('boundary'): s['pathString']=' '.join(('M' if i==0 else 'L')+'%.2f,%.2f'%(p['x'],p['y']) for i,p in enumerate(s['boundary'][0]))+(' Z' if s.get('pathString','').rstrip().endswith('Z') else '')
tr=' transform="translate(%.2f %.2f) scale(%.5f %.5f) translate(%.2f %.2f)"'%(ox,oy,sx,sy,-ox,-oy)
for cls in ('surface_type_hockey','elevation_line'):
    a='<g class="%s">'%cls; assert svg.count(a)==1,(cls,svg.count(a)); svg=svg.replace(a,'<g class="%s"%s>'%(cls,tr))
print('rink scale',round(sx,4),round(sy,4))
js=json.dumps(d,separators=(',',':')) if '\n' not in open(maps+'/venue-map.json').read(2000) else json.dumps(d,indent=2)
open(maps+'/venue-map.json','w').write(js); open(maps+'/venue-map.svg','w').write(svg)
m=json.load(open(maps+'/manifest.json'))
m['files']['json']['sha256']=hashlib.sha256(js.encode()).hexdigest(); m['files']['svg']['sha256']=hashlib.sha256(svg.encode()).hexdigest()
open(maps+'/manifest.json','w').write(json.dumps(m,indent=2)+'\n')
