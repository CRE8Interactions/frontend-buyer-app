import math
FACETS=4; FACET=math.pi/2/FACETS; FT=math.tan(FACET/2)
def fdist(x,z,hx,hz):
    qx=abs(x)-hx; qz=abs(z)-hz
    if qx<=0: return max(qz,0)
    if qz<=0: return qx
    return max(qx*math.cos(i*FACET)+qz*math.sin(i*FACET) for i in range(FACETS+1))
def fit_core(rows):
    def spread(hx,hz):
        t=0
        for pts in rows:
            m=0;q=0
            for p in pts:
                dd=fdist(p[0],p[1],hx,hz)
                if dd<1: return float('inf')
                m+=dd;q+=dd*dd
            t+=q-m*m/len(pts)
        return t
    mx=max(abs(p[0]) for pts in rows for p in pts); mz=max(abs(p[1]) for pts in rows for p in pts)
    best=(float('inf'),0,0); hx=0
    while hx<=mx:
        hz=0
        while hz<=mz:
            v=spread(hx,hz)
            if v<best[0]: best=(v,hx,hz)
            hz+=1
        hx+=1
    cx,cz=best[1],best[2]; hx=max(0,cx-1)
    while hx<=cx+1:
        hz=max(0,cz-1)
        while hz<=cz+1:
            v=spread(hx,hz)
            if v<best[0]: best=(v,hx,hz)
            hz+=0.25
        hx+=0.25
    return best[1],best[2]
class Frame:
    def __init__(s,hx,hz,ref):
        s.hx,s.hz,s.ref=hx,hz,ref; q=s.q=ref*math.pi/2
        s.bp=[0,hz,hz+q,hz+q+2*hx,hz+2*q+2*hx,3*hz+2*q+2*hx,3*hz+3*q+2*hx,3*hz+3*q+4*hx,3*hz+4*q+4*hx,4*hz+4*q+4*hx]; s.T=s.bp[9]; s.whole=2*FACETS*FT
    def toS(s,x,z):
        hx,hz,bp,ref,T=s.hx,s.hz,s.bp,s.ref,s.T
        if x>hx and abs(z)<=hz: return z if z>=0 else T+z
        if x>hx and z>hz: return bp[1]+ref*math.atan2(z-hz,x-hx)
        if abs(x)<=hx and z>hz: return bp[2]+(hx-x)
        if x<-hx and z>hz: return bp[3]+ref*math.atan2(-(x+hx),z-hz)
        if x<-hx and abs(z)<=hz: return bp[4]+(hz-z)
        if x<-hx and z<-hz: return bp[5]+ref*math.atan2(-(z+hz),-(x+hx))
        if abs(x)<=hx: return bp[6]+(x+hx)
        return bp[7]+ref*math.atan2(x-hx,-(z+hz))
    def at(s,sv,D):
        hx,hz,bp=s.hx,s.hz,s.bp; r=sv%s.T; i=0
        while i<8 and r>=bp[i+1]: i+=1
        t=r-bp[i]
        if i%2==0:
            px,pz,nx,nz={0:(hx,t,1,0),2:(hx-t,hz,0,1),4:(-hx,hz-t,-1,0),6:(-hx+t,-hz,0,-1),8:(hx,-hz+t,1,0)}[i]
            return px+nx*D,pz+nz*D
        a=t/s.ref; k=min(FACETS,max(0,round(a/FACET))); th=k*FACET; c=math.cos(a)/math.cos(a-th); n=math.sin(a)/math.cos(a-th)
        cx,cz,m={1:(hx,hz,(1,0,0,1)),3:(-hx,hz,(0,-1,1,0)),5:(-hx,-hz,(-1,0,0,-1)),7:(hx,-hz,(0,1,-1,0))}[i]
        return cx+(m[0]*c+m[1]*n)*D,cz+(m[2]*c+m[3]*n)*D
    def run(s,a): i=min(FACETS,max(0,round(a/FACET))); return 2*i*FT+math.tan(a-i*FACET)
    def back(s,g): i=min(FACETS,max(0,round(g/(2*FT)))); return i*FACET+math.atan(g-2*i*FT)
    def U(s,sv,D):
        T,bp=s.T,s.bp; w=math.floor(sv/T); r=sv-w*T; u=0
        for i in range(9):
            end=r>=bp[i+1]; d=(bp[i+1] if end else r)-bp[i]; u+=D*s.run(d/s.ref) if i%2 else d
            if not end: break
        return u+w*(T-4*s.q+4*D*s.whole)
    def S(s,u,D):
        T,bp=s.T,s.bp; C=T-4*s.q+4*D*s.whole; w=math.floor(u/C); r=u-w*C
        for i in range(9):
            ln=D*s.whole if i%2 else bp[i+1]-bp[i]
            if r>=ln: r-=ln
            else: return w*T+bp[i]+(s.ref*s.back(r/D) if i%2 else r)
        return w*T+T
