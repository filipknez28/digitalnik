// Datoteke: vse, na kar se koda sklicuje, obstaja; nastavitve so berljive; v kodi ni skrivnosti.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const KOREN=fileURLToPath(new URL('..',import.meta.url)),beri=f=>fs.readFileSync(path.join(KOREN,f),'utf8'),je=f=>fs.existsSync(path.join(KOREN,f));
const seznam=(d,re)=>fs.readdirSync(path.join(KOREN,d),{withFileTypes:true}).flatMap(e=>/^(\.git|node_modules)$/.test(e.name)?[]:e.isDirectory()?seznam(path.join(d,e.name),re):re.test(e.name)?[path.join(d,e.name)]:[]);

test('uvozi v skriptah obstajajo',()=>{
  for(const f of [...seznam('js',/\.m?js$/),...seznam('api',/\.mjs$/)])
    for(const [,u] of beri(f).matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g))assert.ok(je(path.join(path.dirname(f),u)),f+' → '+u);
});
test('datoteke v HTML in slogih obstajajo',()=>{
  for(const f of [...seznam('.',/\.html$/),...seznam('css',/\.css$/),'api/_html.mjs','site.webmanifest'])
    for(const [,u] of beri(f).matchAll(/(?:href="|src="|"src": "|url\("?)(\/[\w./-]+\.\w+)/g))
      assert.ok(je(u.slice(1))||/^\/(rss|sitemap|podcast)[\w-]*\.xml$/.test(u),f+' → '+u);
  for(const f of ['og.png','kvadrat.png','podcast.png','icon-512.png','favicon.ico','404.html','robots.txt'])assert.ok(je(f),f);
});
test('nastavitve so veljavni JSON in preusmeritve kažejo na funkcije',()=>{
  for(const f of ['vercel.json','package.json','site.webmanifest','firestore.indexes.json'])JSON.parse(beri(f));
  const v=JSON.parse(beri('vercel.json'));
  for(const r of v.rewrites)assert.ok(je(r.destination.split('?')[0].slice(1)+'.mjs'),r.destination);
  for(const f of Object.keys(v.functions))assert.ok(je(f),f);
});
test('v javnih datotekah ni skrivnosti',()=>{
  for(const f of seznam('.',/\.(m?js|html|css|json|md|txt|rules)$/))
    assert.doesNotMatch(beri(f),/BEGIN (RSA )?PRIVATE KEY|"private_key"\s*:\s*"|gh[pousr]_\w{30}|AKIA[0-9A-Z]{16}/,f);
  // e-naslov lastnika je samo v pravilih baze, ki se na strani ne objavijo (.vercelignore)
  const lastnik=/token\.email == '([^']+)'/.exec(beri('firestore.rules'))[1];
  for(const f of [...seznam('js',/js$/),...seznam('api',/js$/),...seznam('.',/\.html$/)])assert.ok(!beri(f).includes(lastnik),f);
  for(const f of ['firestore.rules','README.md','tests'])assert.ok(beri('.vercelignore').split('\n').includes(f),f);
});
