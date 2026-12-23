import cv2,numpy as np,subprocess,sys,math
W,H,F,T=960,720,24,6;N=F*T;TAU=2*math.pi;rng=np.random.default_rng(7)
k9=960/900
CFG=dict(
 h_gift9=dict(fire=1,piv=.62,A=17,gl=[(531,486),(601,486),(668,486),(737,488),(805,488),(873,490),(155,392),(274,392),(393,390),(388,206),(735,200),(196,303)]),
 h_duo=dict(fire=2,piv=.62,A=17,gl=[(296,312),(675,312),(50,640),(905,632),(482,688),(400,612),(250,518),(745,540)]),
 full_col=dict(piv=.5,A=16,snow=1,tw=1,gl=[(x*k9,y*k9) for x,y in[(171,372),(254,370),(335,370),(490,480),(590,482),(695,482),(58,592),(820,596),(808,432),(232,240),(440,306),(533,306),(597,306),(317,262),(119,608),(160,92)]]),
 h_col=dict(piv=.5,A=16,snow=1,tw=1,gl=[(x*k9,y*k9) for x,y in[(195,345),(287,345),(377,345),(548,440),(655,440),(770,440),(65,585),(835,590),(775,620),(353,235),(180,288),(825,92),(860,187),(633,360)]]),
 choc=dict(piv=.5,A=18,snow=1,tw=1,smoke=(478*k9,95*k9),gl=[(x*k9,y*k9) for x,y in[(655,520),(28,548),(133,588),(190,430),(560,440),(740,395),(420,120),(300,560)]]),
 h_spray=dict(piv=.45,A=16,snow=2,tw=1,candle=(886*k9,428*k9),gl=[(x*k9,y*k9) for x,y in[(195,328),(397,328),(602,328),(30,470),(256,362),(457,362),(664,362),(780,440),(240,1175-675)]]))
def rd(p):
  v=cv2.VideoCapture(p);R=[]
  while 1:
    k,f=v.read()
    if not k:return R
    R.append(f)
h3=lambda m:np.vstack([m,[0,0,1]])
def fire(kind):
  R=rd('/home/claude/w/ad4/rawh.mp4');S=np.diag([4.25,4.25,1.])
  if kind==1:
    WR=np.array([[0.9680814743,-9.31662e-05,-.367357],[.00147144694,.99145931,-5.938379]]);A=S@np.linalg.inv(h3(WR));y0=2400
    m=np.zeros((1280,720),np.uint8);m[500:632,358:500]=1;m[556:626,522:592]=1;m=cv2.warpAffine(m,WR.astype(np.float32),(720,1280),flags=0).astype(np.float32)
    m=np.zeros((1280,720),np.float32);p=np.linalg.inv(h3(WR));  # rebuilt in target space below
  else:
    M=np.array([[1.0333,.0003,.16],[.0002,1.0128,3.02]]);A=S@h3(M);y0=2130
  P=np.diag([1/3.1875,1/3.1875,1.])@np.array([[1,0,0],[0,1,-y0],[0,0,1.]]);B=(P@A)[:2].astype(np.float32)
  R=[cv2.warpAffine(f,B,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE) for f in R]
  if kind==1:
    m=np.zeros((H,W),np.uint8);C=(P@S)[:2]
    for x0,ya,x1,yb in((358,500,500,632),(522,556,592,626)):
      a=C@np.array([x0,ya,1]);b=C@np.array([x1,yb,1]);m[max(0,int(a[1])):max(0,int(b[1])),int(a[0]):int(b[0])]=1
  else:
    m=(cv2.imread('/home/claude/w/ad4/m.png',0)>40).astype(np.uint8);m[:,676:]=0;m=cv2.warpAffine(m,B,(W,H),flags=0)
  m=cv2.GaussianBlur(m.astype(np.float32),(0,0),6)
  s=8;c=24;L=[]
  for i in range(N):
    f=R[s+i]
    if i<c:u=i/c;f=cv2.addWeighted(R[min(s+N+i,len(R)-1)],1-u,f,u,0)
    L.append(f)
  return L,m
def star(L):  # 4 point glint
  y,x=np.mgrid[-L:L+1,-L:L+1].astype(np.float32);r=np.hypot(x,y)
  s=np.exp(-np.abs(x)/(L*.22))*np.exp(-np.abs(y)/1.1)+np.exp(-np.abs(y)/(L*.22))*np.exp(-np.abs(x)/1.1)+.9*np.exp(-(r/(L*.13))**2);return np.clip(s*np.clip(1-r/L,0,1)**.6,0,1.4)
ST=star(46)
def add(f,s,x,y,a,col):
  h=s.shape[0]//2;x,y=int(round(x)),int(round(y));x0,y0=max(0,x-h),max(0,y-h);x1,y1=min(W,x+h+1),min(H,y+h+1)
  if x0>=x1 or y0>=y1:return
  q=s[y0-y+h:y1-y+h,x0-x+h:x1-x+h,None]*a;r=f[y0:y1,x0:x1];r[:]=np.clip(r+(255-r*.6)*q*col,0,255).astype(np.uint8)
def build(n):
  c=CFG[n];im=cv2.resize(cv2.imread(n+'.png'),(W,H),interpolation=cv2.INTER_AREA);D=np.load(f'D_{n}.npy')
  Dw=cv2.GaussianBlur(cv2.dilate(D,np.ones((7,7))),(0,0),2.2);far=np.clip((c['piv']*.75-D)/.1,0,1).astype(np.float32);near=np.clip((D-c['piv']*.62)/.1,0,1).astype(np.float32);near=cv2.GaussianBlur(near,(0,0),1.5)
  gy,gx=np.mgrid[0:H,0:W].astype(np.float32);lum=cv2.cvtColor(im,6).astype(np.float32)/255
  FR=fire(c['fire']) if c.get('fire') else None
  if FR:fl=np.array([(f*FR[1][...,None]).mean() for f in FR[0]]);fl=(fl-fl.mean())/fl.std()
  TW=[]
  if c.get('tw'):
    b=im.astype(int);m=((b[...,2]>205)&(b[...,2]-b[...,0]>45)&(D<c['piv']*.55)&(gy<(300 if n=='choc' else 560))).astype(np.uint8);k,l,st,ce=cv2.connectedComponentsWithStats(m)
    G=[np.zeros((H,W,3),np.float32) for _ in range(7)];q=0
    for i in range(1,k):
      if 2<=st[i,4]<1500:
        r=2.2+math.sqrt(st[i,4])*.75;g=G[rng.integers(7)];s=max(3,int(r*5));xx,yy=ce[i];x0,y0=max(0,int(xx)-s),max(0,int(yy)-s);x1,y1=min(W,int(xx)+s),min(H,int(yy)+s)
        e=np.exp(-((gx[y0:y1,x0:x1]-xx)**2+(gy[y0:y1,x0:x1]-yy)**2)/(2*(r*1.5)**2));g[y0:y1,x0:x1]+=e[...,None]*np.float32([70,150,215]);q+=1
    G=[np.clip(g,0,150) for g in G]
    TW=[(g,1+j%3,rng.random()*TAU) for j,g in enumerate(G)];print(n,'lights',q)
  SN=[]
  if c.get('snow'):
    for tile,cnt,r0,r1,al,beh in((120,16,.8,1.4,.55,1),(240,20,1.3,2.3,.7,1),(360,7,2.4,3.8,.6,0))[:2 if c['snow']==2 or n=='choc' else 3]:
      SN.append((tile,[(rng.random()*W,rng.random()*tile,r0+rng.random()*(r1-r0),rng.random()*TAU,4+rng.random()*10) for _ in range(cnt)],al,beh))
  def frame(i):
    t=i/N;p=TAU*t;f=im.copy()
    if FR:f=cv2.blendLinear(FR[0][i],f,FR[1],1-FR[1]);f=cv2.convertScaleAbs(f,alpha=1+.018*float(np.clip(fl[i],-2,2)))
    if c.get('smoke'):
      sx,sy=c['smoke'];y0=int(sy)+20;yy,xx=gy[:y0],gx[:y0];up=np.clip((sy-yy)/sy,0,1);w=np.exp(-((xx-sx)/70)**2)*np.clip((sy-yy)/26,0,1)
      dx=w*(9+16*up)*np.sin(yy/26+2*p)*(.35+up);dy=w*6*np.sin(xx/18+p);a=cv2.remap(f[:y0],xx+dx,yy+dy,1,borderMode=cv2.BORDER_REPLICATE);f[:y0]=a
    if c.get('candle'):
      cx,cy=c['candle'];x0,y0,x1,y1=int(cx-26),int(cy-34),min(W,int(cx+26)),int(cy+26);yy,xx=gy[y0:y1,x0:x1],gx[y0:y1,x0:x1]
      w=np.exp(-((xx-cx)/9)**2)*np.clip((cy+16-yy)/30,0,1);s=math.sin(3*p)+.6*math.sin(7*p+1)
      f[y0:y1,x0:x1]=cv2.remap(f,(xx+w*3.2*s).astype(np.float32),(yy+w*2.4*math.sin(5*p)).astype(np.float32),1)
      g=.5+.5*(.6*math.sin(3*p)+.4*math.sin(8*p+2));e=np.exp(-((gx-cx)**2+(gy-cy)**2)/(2*150**2))*(.05+.2*g);f=np.clip(f*(1+e[...,None]*np.float32([.35,.75,1])),0,255).astype(np.uint8)
    if TW:
      a=f.astype(np.float32)
      for g,k,ph in TW:
        v=.5*(math.sin(k*p+ph)-math.sin(ph))
        if v>0:a+=g*v*.95
        else:a*=1+(g.max(2,keepdims=True)/150)*v*.5
      f=np.clip(a,0,255).astype(np.uint8)
    for tile,P,al,beh in SN:
      o=np.zeros((H,W),np.uint8)
      for x,y,r,ph,sw in P:
        for j in range(-1,H//tile+1):
          yy=y+j*tile+tile*t*(1 if tile<360 else 1);xx=x+(j*137.5)+sw*math.sin(p+ph);cv2.circle(o,(int((xx%W)*16),int(yy*16)),int(r*16),255,-1,cv2.LINE_AA,4)
      o=cv2.GaussianBlur(o,(0,0),.7 if beh else 1.3).astype(np.float32)/255*al
      if beh:o*=far
      f=np.clip(f+(255-f)*o[...,None],0,255).astype(np.uint8)
    # light sweep on products
    u=(t*1.9-.25);
    if 0<u+.25 and u<1.3:
      b=np.exp(-(((gx*.94+gy*.34)/(W*.94+H*.34)-u)/.045)**2)*near*np.clip((.8-lum)/.35,0,1);f=np.clip(f+b[...,None]*(np.float32([26,30,34])+f*(.55*lum[...,None]+.12)),0,255).astype(np.uint8)
    for j,(x,y) in enumerate(c['gl']):
      ph=(j*.381966+.12)%1;d=(t-ph)%1
      if d<.17:
        e=math.sin(math.pi*d/.17)**1.6;add(f,cv2.resize(ST,None,fx=.55+.5*((j*7)%5)/4*e+.1,fy=.55+.5*((j*7)%5)/4*e+.1) if 0 else ST,x,y,e*(.95 if j%2 else .75),np.float32([.86,.95,1]))
    # 3D camera
    dx=c['A']*math.sin(p);dy=c['A']*.35*(math.sin(p+.9)-math.sin(.9));z=1+.028*(.5-.5*math.cos(p))
    mx=(gx-W/2)/z+W/2;my=(gy-H*.62)/z+H*.62;sx,sy=mx,my
    for _ in range(4):
      d=cv2.remap(Dw,sx,sy,1,borderMode=cv2.BORDER_REPLICATE)-c['piv'];sx=mx+d*dx;sy=my+d*dy
    return cv2.remap(f,sx,sy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
  return frame
if __name__=='__main__':
  for n in(sys.argv[2:] or CFG):
    fr=build(n)
    if sys.argv[1]=='test':cv2.imwrite(f't_{n}.jpg',np.hstack([cv2.resize(fr(i),None,fx=.62,fy=.62,interpolation=3) for i in(0,30,66,110)]))
    else:
      p=subprocess.Popen(f'ffmpeg -y -loglevel error -f rawvideo -pix_fmt bgr24 -s {W}x{H} -r {F} -i - -c:v libx264 -crf 25 -preset slow -profile:v high -pix_fmt yuv420p -movflags +faststart -an o_{n}.mp4',shell=True,stdin=subprocess.PIPE)
      for i in range(N):p.stdin.write(fr(i).tobytes())
      p.stdin.close();print(n,p.wait())
