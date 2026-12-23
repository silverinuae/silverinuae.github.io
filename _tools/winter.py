#!/usr/bin/env python3
"""Silverin winter theme switch.
  python3 _tools/winter.py on               live pages get the winter layer
  python3 _tools/winter.py off              live pages return to the classic design, byte for byte
  python3 _tools/winter.py preview          build /preview/ from the live pages with the winter layer (noindex)
Prices, products and scripts are not changed. Everything winter lives in /assets/winter/."""
import sys,re,os,glob,hashlib
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));A=R+'/assets/winter/'
rd=lambda p:open(p,encoding='utf8',newline='').read()
def wr(p,s):
  os.makedirs(os.path.dirname(p),exist_ok=True);open(p,'w',encoding='utf8',newline='').write(s)
KEYS=sorted({f.rsplit('-',1)[0] for f in os.listdir(A+'img') if re.search(r'-\d+\.avif$',f) and not f.startswith(('hero_','tree'))},key=lambda k:(-len(k),k))
ALT='|'.join(KEYS);O,C='<!--wx-->','<!--/wx-->'
vv=lambda n:hashlib.md5(open(A+'v/'+n+'.mp4','rb').read()).hexdigest()[:6]
ver=lambda:hashlib.md5(b''.join(open(A+f,'rb').read() for f in('winter.css','winter.js','app.js'))).hexdigest()[:8]
def patch_js():
  s=rd(R+'/assets/js/app.js');a='re=e=>`${W.base}assets/${e}`';assert s.count(a)==1
  s=s.replace(a,'re=e=>"/assets/"+e.replace(/^img\\/('+ALT+')-(\\d)/,"winter/img/$1-$2")')
  wr(A+'app.js',s)
T={'ar':dict(k='موسم الهدايا',h='اختر هديتك من شجرة سيلفرين',p='المس أي زينة على الشجرة… وتطلع لك هدية تليق بصاحبها',cur='درهم',add='أضف إلى السلة',ch='اختر الريحة',de='التفاصيل',tap='زينة: ',alt='شجرة ثلجية مضيئة',pre='/'),
 'en':dict(k='The gifting season',h='Pick a gift from the Silverin tree',p='Tap any ornament to reveal a gift worthy of its owner',cur='AED',add='Add to cart',ch='Choose a scent',de='Details',tap='Ornament: ',alt='Glowing snow-covered tree',pre='/en/')}
# id, slug, image, ornament, left%, top%, (ar for, en for)
G=[('b-full','offer-full-abaq-collection','full_col-600','navy',50.1,70.6,'لشخص يستاهل كل شي','For someone who deserves it all'),
 ('box-perf','abaq-perfume-box','pbox-600','gold',40.5,41.2,'لعاشق العطور','For the perfume lover'),
 ('b-oudfr','offer-sheikh-french-oud','o_duo-600','ice',33.8,57,'لمجلس عامر بالضيوف','For a majlis full of guests'),
 ('diwan','diwan-al-khaleej-box','diwan-600','gold',60,49.6,'لمحبّ المسك ودهن العود','For the musk and oud oil lover'),
 ('choc','velvet-chocolate-bakhoor','choc-600','navy',65.6,62.6,'لمحبّ الروائح الحلوة والدافية','For the lover of sweet, warm scents'),
 ('spray','abaq-home-sprays','spray-600','ice',29,74.6,'لبيت ريحته ترحّب بضيوفه','For a home that greets its guests')]
def price(slug,lang):
  s=rd(R+('/en' if lang=='en' else '')+f'/p/{slug}/index.html')
  n=re.sub(r'<!--.*?-->','',re.search(r'<h1[^>]*>(.*?)</h1>',s,re.S).group(1)).strip()
  q=re.search(r'class="(?:col-)?price"[^>]*>(.*?)</div>',s,re.S).group(1)
  old=re.search(r'<s>(.*?)</s>',q,re.S);num=lambda t:re.search(r'\d[\d,]*',re.sub(r'<[^>]+>',' ',t)).group(0)
  return n,num(re.sub(r'<s>.*?</s>','',q,flags=re.S)),num(old.group(1)) if old else None
def tree(lang):
  t=T[lang];bs=ts='';first=''
  for i,(id,slug,img,o,l,tp,fa,fe) in enumerate(G):
    n,p,old=price(slug,lang);u=f'{t["pre"]}p/{slug}/';P=(f'{p} <small>{t["cur"]}</small>' if lang=='ar' else f'<small>AED</small> {p}')+(f'<s>{old}</s>' if old else '')
    buy=f'<a class="btn btn-dark" href="{u}">{t["ch"]}</a>' if id=='spray' else f'<button class="btn btn-dark" data-{"bundle" if id.startswith("b-") else "quick"}="{id}">{t["add"]}</button>'
    c=f'<a class="im" href="{u}"><img src="/assets/winter/img/{img}.webp" alt="{n}" width="600" height="{480 if id=="b-full" else 600}" loading="lazy" decoding="async"></a><div><small class="for">{fa if lang=="ar" else fe}</small><h3>{n}</h3><div class="p">{P}</div></div><div class="cta">{buy}<a class="btn btn-line" href="{u}">{t["de"]}</a></div>'
    if i==0:first=c
    bs+=f'<button class="wx-b" type="button" data-wx="wx{i}" aria-pressed="{"true" if i==0 else "false"}" aria-label="{t["tap"]}{n}" style="left:{l}%;top:{tp}%;--w:-{i*.7:.1f}s"><i><img src="/assets/winter/img/b_{o}.webp" alt="" loading="lazy"></i></button>'
    ts+=f'<template id="wx{i}">{c}</template>'
  return f'<section class="wx-tree" aria-labelledby="wxH"><div class="wx-in"><div class="hd"><span class="kicker">{t["k"]}</span><h2 id="wxH">{t["h"]}</h2><p>{t["p"]}</p></div><div class="wx-stage"><picture><source type="image/avif" srcset="/assets/winter/img/tree-800.avif 800w, /assets/winter/img/tree-1300.avif 1300w" sizes="(min-width:900px) 600px, 100vw"><img src="/assets/winter/img/tree-800.webp" alt="{t["alt"]}" width="800" height="1066" loading="lazy" decoding="async"></picture><span class="wx-star"></span>{bs}</div><div class="wx-card" aria-live="polite">{first}</div></div>{ts}</section>'
HERO=['h_gift9','h_duo','full_col','h_col','choc','h_spray']
def on(s,v):
  if O in s:return s
  lang='en' if '<html lang="en"' in s else 'ar'
  if 'data-page="home"' in s:
    i=s.index('<div class="hero-track"');j=s.index('<div class="hero-ui"');h=s[i:j];n=iter(enumerate(HERO))
    def m(x):
      k,name=next(n);lab=re.search(r'(?:aria-label|alt)="([^"]*)"',x.group(2)).group(1);b=f'/assets/winter/img/hero_{name}'
      lz='fetchpriority="high"' if k==0 else 'loading="lazy"'
      return f'{x.group(1)}<!--wxo{x.group(2)}wxo-->{O}<div class="wxm"><picture><source type="image/avif" srcset="{b}-800.avif 800w, {b}-1600.avif 1600w" sizes="(min-width:900px) 60vw, 100vw"><img src="{b}-800.webp" srcset="{b}-800.webp 800w, {b}-1600.webp 1600w" sizes="(min-width:900px) 60vw, 100vw" width="1600" height="1200" alt="{lab}" decoding="async" {lz}></picture><video class="wxv" data-src="/assets/winter/v/{name}.mp4?v={vv(name)}" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video></div>{C}</div><div class="copy">'
    h=re.sub(r'(<div class="media">)(.*?)</div><div class="copy">',m,h,flags=re.S)
    gar=f'{O}<img class="wx-gar" src="/assets/winter/img/garland-900.webp" srcset="/assets/winter/img/garland-900.webp 900w, /assets/winter/img/garland-1800.webp 1800w" sizes="(min-width:900px) 1500px, 520px" width="900" height="219" alt="" aria-hidden="true">{C}'
    s=s[:i]+gar+h+s[j:]
    k=s.index('<section class="trust"');k=s.index('</section>',k)+10
    s=s[:k]+O+tree(lang)+C+s[k:]
    s=re.sub(r'(<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/img/h_gift9-[^>]*>)',lambda x:f'<!--wxo{x.group(1)}wxo-->{O}<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/winter/img/hero_h_gift9-800.avif 800w, /assets/winter/img/hero_h_gift9-1600.avif 1600w" imagesizes="(min-width:900px) 60vw, 100vw" fetchpriority="high">{C}',s)
  s=re.sub(r'(?<!\.com)/assets/img/('+ALT+r')-(\d)',r'/assets/winter/img/\1-\2',s)
  s=s.replace('content="#f7f4ee"','content="#f8fbff"').replace('src="/assets/js/app.js','src="/assets/winter/app.js')
  s=s.replace('</head>',f'{O}<link rel="stylesheet" href="/assets/winter/winter.css?v={v}">{C}</head>',1)
  return s.replace('</body>',f'{O}<script defer src="/assets/winter/winter.js?v={v}"></script>{C}</body>',1)
def off(s):
  s=re.sub(re.escape(O)+'.*?'+re.escape(C),'',s,flags=re.S);s=re.sub(r'<!--wxo(.*?)wxo-->',r'\1',s,flags=re.S)
  return s.replace('content="#f8fbff"','content="#f7f4ee"').replace('/assets/winter/img/','/assets/img/').replace('src="/assets/winter/app.js','src="/assets/js/app.js')
def pages():
  for p in glob.glob(R+'/**/*.html',recursive=True):
    q=os.path.relpath(p,R)
    if q.split('/')[0] in('preview','admin','i','ig'):continue
    yield p,q
def prev(s):
  s=re.sub(r'(\b(?:href|action)=")/(?!/|assets/|preview/|i/|ig/|admin/)',r'\1/preview/',s).replace('data-base="/"','data-base="/preview/"')
  return re.sub(r'<meta name="robots" content="[^"]*">','<meta name="robots" content="noindex, nofollow">',s)
if __name__=='__main__':
  m=sys.argv[1];patch_js();v=ver();n=0
  src={p:off(rd(p)) for p,_ in pages()}
  for p,q in list(pages()):
    if m=='off':
      s=src[p]
    else:
      s=on(src[p],v);assert off(s)==src[p],q
    if m=='preview':wr(R+'/preview/'+q,prev(s))
    elif s!=rd(p):wr(p,s)
    n+=1
  print(m,n,'pages',v)
