#!/usr/bin/env python3
"""Home hero: tap anywhere opens the offer, autoplay stops for good once the visitor scrolls or touches it, whole offer fits a phone screen. Run between winter.py off / on (once)."""
import re,glob,hashlib,sys,os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));sys.path.insert(0,'_tools')
rd=lambda p:open(p,encoding='utf8',newline='').read()
def wr(p,s):open(p,'w',encoding='utf8',newline='').write(s)
def one(s,a,b):
  if s.count(a)!=1:sys.exit(f'{a[:60]}: {s.count(a)}')
  return s.replace(a,b)
a=rd('assets/js/app.js')
a=one(a,'if(clearTimeout(qe),ke)return it(ot);','if(clearTimeout(qe),ke||hH)return it(1);')
a=one(a,'function Ma(){if(!d("#hero"))return;de(0);let e=null;','''var hH=!1;function hP(){hH||(hH=!0,clearTimeout(qe),_e&&(_e.v.removeEventListener("timeupdate",_e.f),_e=null),A("#hero video").forEach(e=>{e.loop=!0}),it(1))}function Ma(){if(!d("#hero"))return;de(0);let e=null;let hT=()=>{let n=window.scrollY>120;K.classList.toggle("hero-top",!n),window.scrollY>6&&hP()};hT(),addEventListener("scroll",hT,{passive:!0}),d(".hero").addEventListener("pointerdown",hP,{passive:!0}),d("#hero").addEventListener("click",n=>{if(n.target.closest("a,button"))return;let r=n.target.closest(".slide"),s=r&&r.querySelector('.cta a[href*="/p/"]');s&&s.click()});''')
wr('assets/js/app.js',a)
c=rd('assets/app.css');K='/* hero-fit */'
c=c.split(K)[0]+K+'''.slide{cursor:pointer}@media(max-width:899px){.hero-top .wa{opacity:0;pointer-events:none}.slide .media:after{background:linear-gradient(180deg,rgba(236,228,214,0) 84%,var(--stage) 100%)}.slide .copy{margin-top:0;padding:4px 18px 38px}.slide .eyebrow{border:0;padding:0;margin:0 0 2px;letter-spacing:0;font-size:13px;font-weight:600}.slide h1,.slide h2{font-size:clamp(22px,6.35vw,32px);margin-bottom:4px}.slide p{font-size:14.5px;margin-bottom:8px}.hprice{margin-bottom:10px}.hprice b{font-size:28px}.slide .cta{flex-wrap:nowrap}.slide .cta .btn{flex:1;padding-inline:10px}.hero-ui{bottom:8px;inset-inline:0;justify-content:center}}@media(max-width:899px) and (max-height:740px){.slide p{display:none}}.slide .media img,.slide.on .media img{transform:none;animation:none}.ann span{transition:opacity .2s,transform .2s}.ann span.on{transition:opacity .4s .22s,transform .4s .22s}@media(max-width:899px) and (max-height:640px){.slide .copy{padding-top:0;padding-bottom:32px}.slide .eyebrow{margin:0;line-height:1.35}.slide h1,.slide h2{margin-bottom:0}.hprice{margin-bottom:6px}.hprice b{font-size:24px;line-height:1.35}.slide .cta .btn{height:42px;min-height:0;padding-block:0}.hero-ui{bottom:4px}}'''
wr('assets/app.css',c)
w=rd('assets/winter/winter.css');K='/* hero-fit */'
w=w.split(K)[0].rstrip()+'\n'+K+'''@media(max-width:899px){.wx-gar{top:-34px}.slide .media{padding-top:22px}.slide .media picture{-webkit-mask-image:linear-gradient(180deg,transparent,#000 12%);mask-image:linear-gradient(180deg,transparent,#000 12%)}.slide .media:after{height:9%;background:linear-gradient(180deg,#e6effa00,var(--stage))}.slide .copy{margin-top:0}}
@media(max-width:899px) and (max-height:640px){.wx-gar{top:-40px}.slide .media{padding-top:6px}}
'''
wr('assets/winter/winter.css',w)
v=hashlib.md5(c.encode()).hexdigest()[:8]
for p in glob.glob('**/*.html',recursive=True):
  s=rd(p);n=re.sub(r'/assets/app\.css\?v=\w+','/assets/app.css?v='+v,s)
  if n!=s:wr(p,n)
import store_edit;store_edit.bump_version()
