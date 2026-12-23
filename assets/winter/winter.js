/* Silverin winter theme — snow, tree and drifts. Temporary layer, independent of app.js */
(()=>{
const D=document,H=D.documentElement,ar=H.lang!=="en",calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
const $=(s,r=D)=>r.querySelector(s),$$=(s,r=D)=>[...r.querySelectorAll(s)];
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};

/* living hero: show each clip only once it is really playing, the still stays underneath */
$$(".wxv").forEach(v=>{const f=()=>v.classList.add("on");v.addEventListener("playing",f);v.paused||v.readyState<3||f()});

/* drifts */
const drift=(cls,fill)=>{const s=D.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 1440 60");s.setAttribute("preserveAspectRatio","none");s.setAttribute("aria-hidden","true");s.setAttribute("class","wx-drift "+cls);
 s.innerHTML=cls==="t"?`<path fill="#b9d0ea" d="M0 0h1440v32c-120 22-210-6-330 2s-190 30-330 18-190-28-330-16S180 58 0 34z"/><path fill="${fill}" d="M0 0h1440v22c-130 24-220-4-340 4s-180 26-320 14-200-26-330-14S170 46 0 24z"/>`:`<path fill="#b9d0ea" d="M0 60h1440V26c-140-26-230 8-350 2S900 0 760 12 560 40 420 30 170 2 0 28z"/><path fill="${fill}" d="M0 60h1440V38c-140-26-230 8-350 2S900 12 760 24 560 52 420 42 170 14 0 40z"/>`;return s};
$$(".band,.story,.foot").forEach(e=>{const p=e.previousElementSibling;if(e.classList.contains("story")&&p&&p.classList.contains("band"))return;e.append(drift("t","#f3f8fd"))});
$$(".wx-tree").forEach(e=>{e.append(drift("t","#fff"));e.append(drift("b","#f3f8fd"))});

/* tree */
const tree=$(".wx-tree");
if(tree){
 const st=$(".wx-stage",tree),card=$(".wx-card",tree);
 if(!calm){const f=D.createDocumentFragment();for(let i=0;i<30;i++){const y=26+Math.random()*58,h=(y-20)/66*36,l=D.createElement("span");l.className="wx-l";l.style.cssText=`left:${50+(Math.random()*2-1)*h}%;top:${y}%;--d:${1.6+Math.random()*2.6}s;--w:-${Math.random()*5}s`;f.append(l)}st.append(f)}
 const pick=b=>{$$(".wx-b",st).forEach(x=>x.setAttribute("aria-pressed",x===b));card.innerHTML=$("#"+b.dataset.wx).innerHTML;card.classList.remove("sw");void card.offsetWidth;card.classList.add("sw")};
 st.addEventListener("click",e=>{const b=e.target.closest(".wx-b");if(!b)return;pick(b);const r=b.getBoundingClientRect();burst(r.left+r.width/2,r.top+r.height/2)});
}

/* snow */
const cv=D.createElement("canvas");cv.id="wxsnow";cv.setAttribute("aria-hidden","true");D.body.append(cv);
const x=cv.getContext("2d");let W,Hh,dpr,F=[],B=[],raf=0,last=0,wind=0,sy=scrollY,t=0;
const sprite=(kind)=>{const c=D.createElement("canvas"),S=64;c.width=c.height=S;const g=c.getContext("2d");g.translate(32,32);
 if(kind===0){let r=g.createRadialGradient(0,0,0,0,0,30);r.addColorStop(0,"#fff");r.addColorStop(.45,"rgba(255,255,255,.95)");r.addColorStop(.62,"rgba(150,184,226,.5)");r.addColorStop(1,"rgba(120,160,210,0)");g.fillStyle=r;g.fillRect(-32,-32,64,64)}
 else{const arms=()=>{for(let i=0;i<6;i++){g.save();g.rotate(i*Math.PI/3);g.beginPath();g.moveTo(0,0);g.lineTo(0,-25);
   (kind===1?[[9,6],[16,7]]:[[7,4],[13,8],[19,5]]).forEach(([p,l])=>{g.moveTo(0,-p);g.lineTo(l*.8,-p-l*.75);g.moveTo(0,-p);g.lineTo(-l*.8,-p-l*.75)});g.stroke();g.restore()}};
  g.lineCap="round";g.strokeStyle="rgba(105,148,204,.55)";g.lineWidth=5.6;arms();g.strokeStyle="#fff";g.lineWidth=2.6;arms()}
 return c};
const SP=[sprite(0),sprite(1),sprite(2)];
const flake=init=>{const z=Math.random(),k=z>.7?(Math.random()<.5?1:2):0;return{x:Math.random()*W,y:init?Math.random()*Hh:-30,z,k,s:k?9+z*13:3+z*6,v:(k?20:26)+z*38,a:.4+z*.45,p:Math.random()*6.28,r:Math.random()*6.28,w:(Math.random()-.5)*.9,m:8+Math.random()*20}};
const size=()=>{const h=innerHeight;if(W===innerWidth&&Math.abs(h-Hh)<120)return;dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;Hh=h;cv.width=W*dpr;cv.height=Hh*dpr;let n=Math.round(Math.min(100,W*Hh/7600));if((navigator.hardwareConcurrency||4)<=2||calm)n=Math.round(n*.55);F=Array.from({length:n},()=>flake(1))};
function burst(bx,by){if(H.classList.contains("wx-off"))return;for(let i=0;i<22;i++){const a=Math.random()*6.28,s=60+Math.random()*170;B.push({x:bx,y:by,vx:Math.cos(a)*s,vy:Math.sin(a)*s-90,l:1,k:i%3,s:6+Math.random()*11,r:a})}}
const draw=(k,px,py,s,r,a)=>{x.globalAlpha=a;const c=Math.cos(r)*dpr,q=Math.sin(r)*dpr;x.setTransform(c,q,-q,c,px*dpr,py*dpr);x.drawImage(SP[k],-s/2,-s/2,s,s)};
function tick(now){raf=requestAnimationFrame(tick);const dt=Math.min(.05,(now-last)/1000||.016);last=now;t+=dt;
 const ns=scrollY,ds=Math.max(-60,Math.min(60,ns-sy));sy=ns;const gust=(Math.sin(t*.23)+Math.sin(t*.61+2)*.5)*12;wind+=(gust-wind)*dt;
 x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,cv.width,cv.height);const sp=calm?.55:1;
 for(const f of F){f.y+=f.v*dt*sp-ds*(.12+f.z*.3);f.x+=(wind*(.4+f.z)+Math.sin(t*.9+f.p)*f.m*.6)*dt*sp;f.r+=f.w*dt*sp;
  if(f.y>Hh+20){f.y=-20;f.x=Math.random()*W}else if(f.y<-40)f.y=Hh+10;if(f.x>W+20)f.x=-20;else if(f.x<-20)f.x=W+20;draw(f.k,f.x,f.y,f.s,f.k?f.r:0,f.a)}
 for(let i=B.length;i--;){const b=B[i];b.l-=dt*.95;if(b.l<=0){B.splice(i,1);continue}b.vy+=190*dt;b.vx*=.985;b.x+=b.vx*dt;b.y+=b.vy*dt;draw(b.k,b.x,b.y,b.s,b.r+b.l*3,Math.min(1,b.l*1.6))}
 x.globalAlpha=1}
const run=()=>{cancelAnimationFrame(raf);if(!D.hidden&&!H.classList.contains("wx-off")){last=performance.now();raf=requestAnimationFrame(tick)}};
if(store.get("slv_snow")==="off")H.classList.add("wx-off");
size();addEventListener("resize",size,{passive:true});D.addEventListener("visibilitychange",run);run();
D.addEventListener("click",e=>{const b=e.target.closest("[data-quick],[data-bundle],[data-dadd],[data-addv]");if(b){const r=b.getBoundingClientRect();burst(r.left+r.width/2,r.top)}});

/* visitor can switch the snow off */
const lg=$(".legal span");if(lg){const b=D.createElement("button");b.type="button";b.className="wx-tog";const lab=()=>b.textContent=H.classList.contains("wx-off")?(ar?"تشغيل الثلج":"Turn snow on"):(ar?"إيقاف الثلج":"Turn snow off");lab();b.onclick=()=>{const off=H.classList.toggle("wx-off");store.set("slv_snow",off?"off":"on");lab();run()};lg.append(" • ",b)}
})();
