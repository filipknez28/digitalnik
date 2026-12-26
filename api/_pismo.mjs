// Videz e-sporočil. Poštni programi poznajo samo tabele in sloge v oznakah, zato je zgradba drugačna kot na strani,
// barve in pravila pa so ista: meta zelena plošča z zaobljenim vogalom, cele slike in pika na koncu naslova.
// Gmail v telefonu v temnem načinu zamenja barve ozadij, slik pa ne, zato bi bila logotip in animacija videti izrezana.
// Ozadje zato drži preliv (LOCK, prelivov ne spreminja), barvo besedila na njem pa razred g1/g2: če jo Gmail obrne, jo mešanje obrne nazaj.
// Mete ne zaklepamo: tam Gmail zamenja ozadje in besedilo skupaj, zato ostane berljivo.
// Pika ob odprtju pade na svoje mesto (Apple Mail in še nekateri); drugod preprosto stoji.
import {ORIGIN,esc,clip,articleUrl,hasCover,isCld} from '../js/render.mjs';

const C={bg:'#0b1f17',deep:'#07150f',ink:'#eef3e9',dim:'#a3baaa',mint:'#82dfb2',dot:'#f0476f',line:'#27483a'};
const HEAD="'Bricolage Grotesque','Arial Narrow',Arial,sans-serif",TEXT="'Schibsted Grotesk','Helvetica Neue',Arial,sans-serif";
const head=(size,color)=>`margin:0;font-family:${HEAD};font-stretch:78%;font-weight:800;font-size:${size}px;line-height:1.02;letter-spacing:-.02em;color:${color}`;
const text=(size,color)=>`margin:0;font-family:${TEXT};font-size:${size}px;line-height:1.5;color:${color}`;
const LOCK=`background-color:${C.bg};background-image:linear-gradient(${C.bg},${C.bg})`;
const keep=s=>`<div class="g1"><div class="g2">${s}</div></div>`;
const dot=t=>esc(t)+(/[?!….]$/.test(t)?'':`<span class="pika" style="color:${C.dot};display:inline-block">.</span>`);
const url=a=>a.link||ORIGIN+articleUrl(a); // link: članek pred objavo
// f_jpg, ker nekateri poštni programi novejših zapisov slik ne pokažejo
const pic=(a,w)=>{const u=a.cover.url;return new URL(isCld(u)?u.replace('/upload/',`/upload/c_limit,f_jpg,q_auto,w_${w*2}/`):u,ORIGIN).href};
const img=(a,w,css='')=>`<a href="${esc(url(a))}"><img src="${esc(pic(a,w))}" width="${w}" alt="${esc(a.cover.alt||'')}" style="display:block;width:100%;height:auto;border:0;${css}"></a>`;
const button=(href,label,bg,color)=>`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${bg}" style="border-radius:99px"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;font-family:${TEXT};font-size:16px;font-weight:700;line-height:1.2;color:${color};text-decoration:none">${esc(label)}</a></td></tr></table>`;
/** Uvod: prazna vrstica loči odstavke, naslovi https:// postanejo povezave. */
const paras=s=>String(s||'').split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean)
  .map(p=>`<p style="${text(17,C.ink)};margin:0 0 14px">${p.split(/(https:\/\/[^\s<>"]*[^\s<>".,;:!?)])/).map((x,i)=>i%2?`<a href="${esc(x)}" style="color:${C.mint}">${esc(x.replace(/^https:\/\/(www\.)?/,''))}</a>`:esc(x).replace(/\n/g,'<br>')).join('')}</p>`).join('');

function wrap({title,pre,body,foot}){
  const face=(n,f)=>['latin-ext','latin'].map(s=>`@font-face{font-family:'${n}';font-weight:400 800;font-stretch:75% 100%;src:url(${ORIGIN}/fonts/${f}-normal-${s}.woff2) format('woff2');${s==='latin-ext'?'unicode-range:U+0100-02BA,U+1E00-1EFF':''}}`).join('');
  return `<!DOCTYPE html>
<html lang="sl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(title)}</title>
<style>${face('Bricolage Grotesque','bricolage')}${face('Schibsted Grotesk','schibsted')}:root{color-scheme:dark}@keyframes pade{0%{transform:translateY(-1.2em);opacity:0}60%{transform:none;opacity:1}78%{transform:translateY(-.18em)}100%{transform:none}}@media(prefers-reduced-motion:no-preference){.pika{animation:pade .8s .5s ease-in both}}u+.telo .g1{background:#000;mix-blend-mode:screen}u+.telo .g2{background:#000;mix-blend-mode:difference}@media(max-width:480px){.rob{padding-left:22px!important;padding-right:22px!important}.velik{font-size:34px!important}}</style></head>
<body class="telo" style="margin:0;padding:0;${LOCK};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(pre)}${'&#8199;&#847; '.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="${LOCK}"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td class="rob" style="padding:30px 36px 26px"><a href="${ORIGIN}/"><img src="${ORIGIN}/posta-logo.png" width="151" height="36" alt="Digitalnik" style="display:block;border:0;color:${C.mint};font:800 26px ${HEAD.replace(/'/g,'')}"></a></td></tr>
${body}
<tr><td class="rob" style="padding:26px 36px 44px;border-top:1px solid ${C.line}">${keep(foot)}</td></tr>
</table></td></tr></table></body></html>`;
}
const small=s=>`<p style="${text(13.5,C.dim)};margin:0 0 8px">${s}</p>`;
const link=(href,t)=>`<a href="${esc(href)}" style="color:${C.dim};text-decoration:underline">${esc(t)}</a>`;

/** Pismo naročnikom. items: članki iz kazala (prvi je glavni); off: naslov za odjavo. */
export function letter({subject,intro='',items,off,publisher={}}){
  const [first,...rest]=items;let body='';
  if(intro.trim())body+=`<tr><td class="rob" style="padding:0 36px 16px">${keep(paras(intro))}</td></tr>\n`;
  if(first)body+=`${hasCover(first)?`<tr><td>${img(first,600)}</td></tr>\n`:''}<tr><td class="rob" bgcolor="${C.mint}" style="padding:30px 36px 38px;border-radius:0 0 64px 0">
<h1 class="velik" style="${head(42,C.deep)}"><a href="${esc(url(first))}" style="color:${C.deep};text-decoration:none">${dot(first.title)}</a></h1>
${first.dek?`<p style="${text(17,C.deep)};margin:14px 0 0">${esc(first.dek)}</p>`:''}<div style="height:22px;line-height:22px">&nbsp;</div>${button(url(first),'Preberi članek',C.deep,C.mint)}</td></tr>
<tr><td style="height:36px;line-height:36px">&nbsp;</td></tr>\n`;
  for(const a of rest)body+=`<tr><td class="rob" style="padding:0 36px 30px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${hasCover(a)?`<td width="36%" valign="top" style="padding-right:20px">${img(a,190,'border-radius:0 0 22px 0')}</td>`:''}<td valign="top">${keep(`<h2 style="${head(24,C.ink)};line-height:1.08"><a href="${esc(url(a))}" style="color:${C.ink};text-decoration:none">${dot(a.title)}</a></h2>
${a.dek?`<p style="${text(15,C.dim)};margin:8px 0 0">${esc(clip(a.dek,130))}</p>`:''}`)}</td></tr></table></td></tr>\n`;
  const by=[publisher.name,publisher.address].filter(Boolean).join(', ');
  const foot=small('To pismo dobivaš, ker je bilo s tega naslova potrjeno naročilo na digitalnik.top.')+
    small(`${link(off,'Odjava')} &nbsp; ${link(ORIGIN+'/zasebnost','Politika zasebnosti')}`)+(by?small('Izdaja '+esc(by)):'');
  return {
    html:wrap({title:subject,pre:first?first.dek||first.title:clip(intro.trim(),140),body,foot}),
    text:[intro.trim(),...items.map(a=>[a.title,a.dek,url(a)].filter(Boolean).join('\n')),`--\nOdjava: ${off}`+(by?'\nIzdaja '+by:'')].filter(Boolean).join('\n\n')
  };
}
/** Kratko sporočilo z enim gumbom. */
const note=({subject,title,why,label,href,not,top=''})=>({subject,text:`${why}\n\n${href}\n\n${not}`,
  html:wrap({title:subject,pre:why,foot:small(not),body:`${top}<tr><td class="rob" bgcolor="${C.mint}" style="padding:34px 36px 40px;border-radius:0 0 64px 0"><h1 class="velik" style="${head(42,C.deep)}">${dot(title)}</h1><p style="${text(17,C.deep)};margin:14px 0 24px">${why}</p>${button(href,label,C.deep,C.mint)}</td></tr><tr><td style="height:36px;line-height:36px">&nbsp;</td></tr>`})});
/** Pismo skoči v nabiralnik (vir: animacije/). Kjer se GIF ne predvaja, se vidi prva sličica. */
const JUMP=`<tr><td style="font-size:0;line-height:0"><img src="${ORIGIN}/posta-pismo.gif?v=2" width="600" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>\n`;
export const confirmation=href=>note({top:JUMP,subject:'Potrdi naročilo na Digitalnik',title:'Samo še en klik',why:'Potrdi, da želiš na ta naslov prejemati Digitalnikov novičnik.',label:'Potrdi naročilo',href,
  not:'Če naročilo ni tvoje, tega sporočila ne upoštevaj. Brez potrditve pisem ne pošiljamo.'});
export const goodbye=href=>note({subject:'Potrdi odjavo od Digitalnika',title:'Odjava od novičnika',why:'S klikom potrdiš odjavo. Tvoj naslov bomo izbrisali in pisem ne bo več.',label:'Odjavi me',href,
  not:'Če odjave ne želiš, tega sporočila ne upoštevaj. Naročilo ostane.'});
