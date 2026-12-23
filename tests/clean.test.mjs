// Čiščenje besedil: na stran ne sme priti nič nevarnega, zgradba mora ostati urejena, ponovno čiščenje ne sme ničesar spremeniti.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanHTML,safeUrl} from '../js/clean.mjs';

const enako=(vhod,izhod)=>assert.equal(cleanHTML(vhod),izhod);

test('besedilo brez oznak dobi odstavke',()=>{
  enako('Prva vrstica.\n\nDruga & tretja < četrta.','<p>Prva vrstica.</p><p>Druga &amp; tretja &lt; četrta.</p>');
  enako('<div>ena<br><br>dve</div>tri','<p>ena</p><p>dve</p><p>tri</p>');
  enako('<p>&nbsp;</p><p><br></p><p>a</p>','<p>a</p>');
});
test('dovoljeno oblikovanje ostane',()=>{
  const h='<h2>Naslov</h2><p>a <strong>b</strong> <em>c</em> <u>d</u> <s>e</s> H<sub>2</sub>O</p><ul><li>ena</li><li>dve<ol><li>tri</li></ol></li></ul><blockquote>izjava</blockquote><hr><pre><code>x = 1</code></pre>';
  enako(h,h);
  enako('<h1>a</h1><b>b</b><i>c</i>','<h2>a</h2><p><strong>b</strong><em>c</em></p>');
});
test('skripte, slogi in dogodki izginejo',()=>{
  for(const x of ['<script>alert(1)</script>','<style>p{}</style>','<svg onload=alert(1)><script>1</script></svg>','<iframe src="https://zlo.si"></iframe>','<object data=x></object>','<img src=x onerror=alert(1)>','<!--<img src="--><img src=x onerror=alert(1)//">'])
    enako(x,'');
  enako('<p onclick="x()" style="color:red" class="a">b</p>','<p>b</p>');
  enako('<a href="javascript:alert(1)">b</a>','<p>b</p>');
  enako('<a href="java&#10;script:alert(1)">b</a>','<p>b</p>');
});
test('naslovi povezav',()=>{
  for(const u of ['https://a.si/b?c=d&e=f','http://a.si','/clanek/x'])assert.equal(safeUrl(u),u);
  for(const u of ['javascript:x','data:text/html,x','//zlo.si','/\\zlo.si','https://a.si/"x','mailto:a@b.si',''])assert.equal(safeUrl(u),null);
  assert.equal(safeUrl('mailto:a@b.si',true),'mailto:a@b.si');
  enako('<p><a href="https://www.digitalnik.top/clanek/x">a</a></p>','<p><a href="/clanek/x">a</a></p>');
  enako('<p><a href="https://a.si">a</a></p>','<p><a href="https://a.si" target="_blank" rel="noopener noreferrer nofollow">a</a></p>');
  assert.match(cleanHTML('<a href="https://a.si">a</a>',{ad:true}),/rel="sponsored noopener noreferrer nofollow"/);
  enako('<a href="https://a.si"><a href="https://b.si">x</a></a>','<p><a href="https://b.si" target="_blank" rel="noopener noreferrer nofollow">x</a></p>');
});
test('slike, videi in preglednice',()=>{
  enako('<figure><img src="/a.jpg" width="3" height="2" alt="b"><figcaption><p>Napis</p></figcaption></figure>','<figure><img src="/a.jpg" alt="b" width="3" height="2" loading="lazy"><figcaption>Napis</figcaption></figure>');
  assert.match(cleanHTML('<iframe src="https://www.youtube.com/embed/abcdefghijk"></iframe>'),/^<div class="vidwrap"><iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk"/);
  enako('<table><tr><th>a<th>b<tr><td>1<td>2</table>','<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>');
  const prikaz=cleanHTML('<img src="https://res.cloudinary.com/x/image/upload/v1/a.jpg" width="1600" height="900">',{show:true});
  assert.match(prikaz,/srcset="[^"]+400w, [^"]+800w, [^"]+1200w, [^"]+1600w"/);assert.match(prikaz,/data-polna="https:\/\/res\.cloudinary\.com\/x\/image\/upload\/v1\/a\.jpg"/);
});
test('naključni vnosi: varno in vedno enako',()=>{
  let s=7;const r=()=>(s=(s*1664525+1013904223)>>>0)/4294967296,iz=a=>a[Math.floor(r()*a.length)];
  const T='p div span b em a img br hr h1 h2 ul ol li blockquote figure figcaption table tr td th iframe script style svg math template textarea title noscript xmp pre code form input'.split(' ');
  const A=['href="javascript:x"','href="/a"','href="https://a.si"','src="/a.jpg"','src=x','onerror=alert(1)','class="okvir"','class="galerija"','style="x"','colspan=2','alt=\'"><script>\'','"','<'],B=['a','<','>','&','&lt;','&nbsp;','"','</p>','</a>','<!--','-->','\n',' ','</table>','</script>'];
  const naredi=g=>{let h='';for(let i=0;i<1+r()*4;i++){if(r()<.4)h+=iz(B);else{const t=iz(T);h+='<'+t+(r()<.5?' '+iz(A):'')+(r()<.3?' '+iz(A):'')+'>'+(g?naredi(g-1):iz(B))+(r()<.8?`</${t}>`:'')}}return h};
  for(let i=0;i<4000;i++){
    const v=naredi(3),o=cleanHTML(v);
    assert.equal(cleanHTML(o),o,'ni stabilno: '+v);
    const brez=o.replace(/"[^"]*"/g,'""'); // atributi so vedno v narekovajih, zato zunaj njih ne sme biti nič sumljivega
    assert.doesNotMatch(brez,/<(script|style|svg|math|form|input|textarea|template|object|title)|\son\w+=|javascript:/i,v);
    for(const [,u] of o.matchAll(/(?:href|src)="([^"]*)"/g))assert.match(u,/^(https?:\/\/|\/(?!\/)|mailto:|#)/,v);
  }
});
