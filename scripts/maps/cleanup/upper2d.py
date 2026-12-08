import json,math,re,sys,hashlib,shutil,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from ringlib import fdist,fit_core,Frame
root=sys.argv[1]; maps=root+'/public/maps-2d/apps/player/maps/meridian-centre'  # written for this one venue; re-seal afterwards with: npm run map:seal meridian-centre; bk=root+'/backups/maps-2d-2026-11-17'
for n in ('venue-map.json','venue-map.svg','manifest.json'):
    dst=bk+'/'+n.replace('.','.before-upper.',1)
    if not os.path.exists(dst): shutil.copy(maps+'/'+n,dst)
d=json.load(open(maps+'/venue-map.json')); svg=open(maps+'/venue-map.svg').read()
mpu=d['elevationModel']['calibration']['metersPerUnit']
surf=next(s for s in d['shapes'].values() if 'surface_type_hockey' in s['groupPath'] and 'outline' in s['groupPath'])
xs=[p['x'] for p in surf['boundary'][0]]; ys=[p['y'] for p in surf['boundary'][0]]
ox=(min(xs)+max(xs))/2; oy=(min(ys)+max(ys))/2
P=lambda q:((q['x']-ox)*mpu,(q['y']-oy)*mpu)
new={}; moved=[]
def put(q,x,z):
    nx=round(x/mpu+ox,2); ny=round(z/mpu+oy,2); moved.append(math.hypot(nx-q['x'],ny-q['y'])*mpu); q['x']=nx; q['y']=ny; new[q['id']]=(nx,ny)
# ---------- clubs: one family of concentric rows round the end of the building
rws=[]
for s in d['sections'].values():
    if s['type']=='reserved' and re.match(r'Club\b',s['name']):
        for r in s['rows'].values():
            if r['seats']: rws.append(dict(r=r,pts=[P(q) for q in r['seats']]))
hx,hz=fit_core([w['pts'] for w in rws if len(w['pts'])>2])
dOf=lambda p:fdist(p[0],p[1],hx,hz)
for w in rws: w['D']=sum(dOf(p) for p in w['pts'])/len(w['pts'])
groups={}; key=-1; last=None
for w in sorted(rws,key=lambda w:w['D']):
    if last is None or w['D']-last>0.45: key+=1
    last=w['D']; groups.setdefault(key,[]).append(w)
Ds=[]
for k,key in enumerate(sorted(groups)):
    g=groups[key]; Ds.append(sum(w['D'] for w in g)/len(g))
    for w in g: w['k']=k
F=Frame(hx,hz,Ds[min(1,len(Ds)-1)]); T=F.T; toS,at,U,S=F.toS,F.at,F.U,F.S
for w in rws:
    D=Ds[w['k']]; lst=[[qq,toS(*p)] for qq,p in zip(w['r']['seats'],w['pts'])]; r0=lst[0][1]
    for e in lst: e[1]=r0+((e[1]-r0+T/2)%T)-T/2
    lst.sort(key=lambda e:e[1]); st=0
    for i in range(1,len(lst)+1):
        if i<len(lst) and U(lst[i][1],D)-U(lst[i-1][1],D)<0.8: continue
        run=lst[st:i]; ua=U(run[0][1],D); ub=U(run[-1][1],D); st=i
        for j,e in enumerate(run): put(e[0],*at(S(ua+(ub-ua)*j/(len(run)-1) if len(run)>1 else ua,D),D))
nclub=len(new); print('clubs core',hx,hz,'rows at',[round(v,2) for v in Ds],'seats',nclub)
# ---------- suites: each box a true grid (straight parallel rows, one pitch, even seats, columns in line)
for s in d['sections'].values():
    if s['type']!='reserved' or not re.fullmatch(r'S\d+',s['name']): continue
    rows=sorted([r for r in s['rows'].values() if r['seats']],key=lambda r:r.get('rowIndex',0))
    if not rows: continue
    pts=[[P(q) for q in r['seats']] for r in rows]; ux=uz=0
    for pr in pts:
        if len(pr)>1: ux+=pr[-1][0]-pr[0][0]; uz+=pr[-1][1]-pr[0][1]
    L=math.hypot(ux,uz) or 1; ux/=L; uz/=L; nx,nz=-uz,ux
    c=[sum(p[0] for pr in pts for p in pr)/sum(len(pr) for pr in pts), sum(p[1] for pr in pts for p in pr)/sum(len(pr) for pr in pts)]
    if nx*c[0]+nz*c[1]<0: nx,nz=-nx,-nz
    off=[sum((p[0]-c[0])*nx+(p[1]-c[1])*nz for p in pr)/len(pr) for pr in pts]
    n=len(off); pitch=(off[-1]-off[0])/(n-1) if n>1 else 0; mid=sum(off)/n; off=[mid+(i-(n-1)/2)*pitch for i in range(n)]
    same=len(set(len(pr) for pr in pts))==1
    al=[[(p[0]-c[0])*ux+(p[1]-c[1])*uz for p in pr] for pr in pts]
    a0=sum(a[0] for a in al)/n; a1=sum(a[-1] for a in al)/n
    for r,pr,a,o in zip(rows,pts,al,off):
        lo,hi=(a0,a1) if same else (a[0],a[-1])
        for j,qq in enumerate(r['seats']):
            v=lo+(hi-lo)*j/(len(pr)-1) if len(pr)>1 else lo
            put(qq,c[0]+ux*v+nx*o,c[1]+uz*v+nz*o)
print('suite seats',len(new)-nclub,'| mean move m',round(sum(moved)/len(moved),3),'max',round(max(moved),2))
cnt=0
def fix(m):
    global cnt
    tag=m.group(0); i=re.search(r'data-seat-id="([^"]+)"',tag)
    if not i or i.group(1) not in new: return tag
    w=float(re.search(r'\bwidth="([\d.]+)"',tag).group(1)); h=float(re.search(r'\bheight="([\d.]+)"',tag).group(1)); x,y=new[i.group(1)]; cnt+=1
    tag=re.sub(r'(\s)x="[^"]+"',lambda mm:'%sx="%s"'%(mm.group(1),round(x-w/2,2)),tag,1); return re.sub(r'(\s)y="[^"]+"',lambda mm:'%sy="%s"'%(mm.group(1),round(y-h/2,2)),tag,1)
svg=re.sub(r'<rect\b[^>]*data-seat-id="[^"]+"[^>]*>',fix,svg); print('svg seats moved',cnt,'of',len(new))
js=json.dumps(d,separators=(',',':')) if '\n' not in open(maps+'/venue-map.json').read(2000) else json.dumps(d,indent=2)
open(maps+'/venue-map.json','w').write(js); open(maps+'/venue-map.svg','w').write(svg)
m=json.load(open(maps+'/manifest.json'))
m['files']['json']['sha256']=hashlib.sha256(js.encode()).hexdigest(); m['files']['svg']['sha256']=hashlib.sha256(svg.encode()).hexdigest()
open(maps+'/manifest.json','w').write(json.dumps(m,indent=2)+'\n')
