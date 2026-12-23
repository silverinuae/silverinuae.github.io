#!/usr/bin/env python3
"""Cross-sell: offer pages show the running year-end offers first in their "other offers" rail. Run between winter.py off / on. Safe to rerun."""
import re,glob,os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
rd=lambda p:open(p,encoding='utf8',newline='').read()
def wr(p,s):open(p,'w',encoding='utf8',newline='').write(s)
for l,pre in(('ar',''),('en','en/')):
  ar=l=='ar'
  base=re.search(r'<article class="offer"><a class="duo" href="/[^"]*offer-abaq-collection/".*?</article>',rd(f'{pre}p/offer-perfumes-diwan/index.html'),re.S)[0]
  def card(slug,bid,n,inc,save,price,full,ims):
    pic=re.search(r'<picture>.*?</picture>',base,re.S)[0]
    im=lambda x,a:re.sub(r'alt="[^"]*"',f'alt="{a}"',re.sub(r'/assets/img/\w+-(600|1200)',lambda m:f'/assets/img/{x}-{m[1]}',pic))
    k=re.sub(r'<picture>.*</picture>(?=<span class="plus">)',lambda _:''.join(im(*x) for x in ims),base,flags=re.S)
    k=re.sub(r'href="/[^"]*offer-abaq-collection/"',f'href="/{pre}p/{slug}/"',k);k=re.sub(r'aria-label="[^"]*"',f'aria-label="{n}"',k,count=1)
    k=re.sub(r'<span class="saveb">.*?</span>',f'<span class="saveb">{save}</span>',k);k=re.sub(r'(<h3><a [^>]*>).*?</a>',lambda m:m[1]+n+'</a>',k);k=re.sub(r'<div class="inc">.*?</div>',f'<div class="inc">{inc}</div>',k)
    k=re.sub(r'<div class="amt">.*?</div>','<div class="amt">'+(f'{price} <small>درهم</small>' if ar else f'<small>AED</small> {price}')+f'<s>{full}</s></div>',k,flags=re.S);return re.sub(r'data-bundle="[^"]*"',f'data-bundle="{bid}"',k)
  sv=(lambda n:f'وفّر {n} درهم') if ar else (lambda n:f'Save AED {n}')
  N=[('offer-perfumes-diwan','b-gift9',*(('هدية التسع روائح','بوكس عطور عبق الخليج + بوكس ديوان الخليج • توصيل مجاني') if ar else ('The nine-scent gift','Abaq Perfume Box + Diwan Al Khaleej Box • Free delivery')),sv(100),250,350,[('pbox',''),('diwan','')]),
     ('offer-sheikh-french-oud','b-oudfr',*(('عرض العودين','عود الشيخ عبدالله + العود الفرنسي المعتّق • توصيل مجاني') if ar else ('The oud duo','Sheikh Abdullah Oud + Aged French Oud • Free delivery')),sv(40),250,290,[('sheikh',''),('fr','')])]
  for p in glob.glob(f'{pre}p/offer-*/index.html'):
    s=rd(p);i=s.find('<div class="rail lite">')
    if i<0:print('no rail',p);continue
    b=s[i:s.index('</section>',i)];c=''.join(card(*v) for v in N if v[0] not in p and f'data-bundle="{v[1]}"' not in b)
    if c:wr(p,s[:i+23]+c+s[i+23:])
