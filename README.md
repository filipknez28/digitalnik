# Digitalnik

Slovenski tehnološki medij, [www.digitalnik.top](https://www.digitalnik.top). HTML, CSS in JavaScript brez gradnje in brez zunanjih paketov; gostuje na Vercelu, podatki so v Firebase (računi in baza), slike in zvok na Cloudinaryju.

Besedila, slike in nastavitve urejaš v **nadzorni plošči** (`/admin`). Kode za to ni treba spreminjati.

## Kaj znaš v nadzorni plošči

| Stran | Kaj tam narediš |
|---|---|
| **Pregled** | Številke, ogledi zadnjih 30 dni, načrtovane objave, nedokončani osnutki in opozorila, če kaj potrebuje pozornost. |
| **Članki** | Pišeš, urejaš, načrtuješ, podvajaš, umikaš in vračaš iz koša. **Stalne strani** (O nas, Oglaševanje …) imajo svoj zavihek in se same pokažejo v nogi. |
| **Prva stran** | Udarno, glavna novica, izpostavljeno in priporočila. Vse lahko časovno omejiš; prazno se zapolni samo. |
| **Komentarji** | Pregled prijavljenih, skrivanje z razlogom, izbris, blokada računa ali omrežja. Gumb »Obveščaj me« na tej napravi vklopi obvestila o prijavljenih komentarjih. |
| **Novičnik** | Sestaviš pismo iz člankov, ga vidiš v predogledu, pošlješ preizkus sebi in nato naročnikom. Seznam naročnikov, izvoz in odstranitev naslova. Obvestilo o posameznem članku nastaviš pri članku (*Obvestilo naročnikom*): ob objavi ali izbrano število ur prej. |
| **Vprašanja** | Vprašanja, ki jih bralci pošljejo na `/vprasaj`. Iz vprašanja z enim klikom nastane osnutek članka z oznako »Vprašaj Digitalnik«. |
| **Slovarček** | Izrazi z razlago. Prva omemba v vsakem članku se podčrta, ob kliku se pokaže razlaga; vsi so tudi na `/slovarcek`. |
| **Rubrike** | Dodajanje, ime, opis, vrstni red. Ob izbrisu se članki preselijo, stara povezava pa preusmeri. |
| **Uporabniki** | Iskanje, blokada in dodajanje urednikov. |
| **Nastavitve** | Obvestilo na vrhu, družbena omrežja, komentarji da/ne, štetje ogledov in »Najbolj brano«, novičnik, izdajatelj, avtorji. |
| **Orodja** | Stanje strani, samodejne in ročne varnostne kopije, obnova, testni članki. |

V urejevalniku: slike se vedno prikažejo cele, z napisom, virom in opisom; galerije; videi z YouTuba (prilepi povezavo); preglednice (prilepiš jih iz Excela); okvir z dodatnimi podatki; povzetek »Na kratko« na vrhu, primerjava dveh izdelkov in ocena izdelka; lepljenje iz Worda in Google Dokumentov ohrani oblikovanje. Besedilo se sproti shranjuje v brskalniku, zadnjih deset različic pa v bazi. Osnutek lahko pošlješ drugim s povezavo za predogled. Če spremeniš povezavo članka, stara še naprej deluje.

**Vlogi.** Lastnik strani (e-naslov v `firestore.rules`) lahko vse. Urednik, ki ga lastnik doda pod Uporabniki, ureja članke, prvo stran in komentarje.

## Enkratna nastavitev

**Firebase** (projekt `digitalnik-slovenia`)
1. *Authentication → Sign-in method*: vklopljena naj bosta Email/Password in Google.
2. *Authentication → Settings → Authorized domains*: `digitalnik.top` in `www.digitalnik.top`.
3. *Firestore → Rules*: prilepi celotno vsebino `firestore.rules` in klikni **Publish**. To ponovi po vsaki spremembi te datoteke. Ali so objavljena najnovejša pravila, pove *Orodja → Stanje strani*.
4. *Firestore → Indexes*: indeksi iz `firestore.indexes.json`.

**Vercel** (*Settings → Environment Variables*, okolje Production)
- `FIREBASE_SERVICE_ACCOUNT`: celotna vsebina JSON (Firebase → Project settings → Service accounts → Generate new private key) ali njen zapis base64. Brez nje stran deluje, komentarji in sprotna osvežitev pa ne.
- `IP_HASH_SECRET` (ni obvezno): dolg naključen niz za zgoščevanje IP-naslovov.
- `RESEND_API_KEY`: ključ za pošiljanje novičnika (glej spodaj). Brez njega je obrazec za prijavo skrit, vse drugo deluje.
- `NOVICNIK_OD` (ni obvezno): drug pošiljatelj, na primer `Digitalnik <pisma@digitalnik.top>`; privzeto je `novice@digitalnik.top`.
- Ključa JSON nikoli ne shranjuj v git (`.gitignore` ga ščiti).

**Novičnik** (Resend; brezplačno do 100 sporočil na dan in 3.000 na mesec, decembra 2026)
1. Na [resend.com](https://resend.com) naredi račun in pod *Domains* dodaj `digitalnik.top` (regija Ireland).
2. Zapise DNS, ki jih izpiše, dodaj tam, kjer urejaš DNS domene, in klikni *Verify*.
3. Pod *API Keys* naredi ključ s pravico *Sending access*, ga na Vercelu shrani kot `RESEND_API_KEY` (Production) in stran znova objavi.
4. V nadzorni plošči odpri *Novičnik → Novo pismo → Pošlji preizkus meni*.

Obvestila o člankih gredo sama, brez urnika: preveri jih vsak obisk strani in vsako shranjevanje v plošči. Ob zelo malo obiska zato načrtovano obvestilo lahko zamudi; zunanji nadzor, ki stran odpre vsakih nekaj minut, to odpravi. Če zmanjka dnevne količine, se pošiljanje samo nadaljuje. Naročniki članek pred objavo odprejo s podpisano povezavo (`?prej=`), ki po objavi vodi na običajen naslov.

Odgovori bralcev pridejo na e-pošto iz *Nastavitve → Izdajatelj*. Ko je dnevna količina porabljena, se pošiljanje ustavi in ga naslednji dan nadaljuješ z enim klikom.

**Iskalniki**: v Google Search Console in Bing Webmaster Tools oddaj `sitemap.xml` in `sitemap-news.xml`.

## Če gre kaj narobe

1. Odpri *Orodja → Stanje strani*. Tam piše, kaj ne deluje in kaj narediti.
2. Baza ne odgovarja: bralci še teden dni vidijo zadnjo različico strani, vse ostalo se popravi samo, ko se baza vrne.
3. Po objavi nove kode je kaj narobe: Vercel → Deployments → prejšnja objava → **Instant Rollback**.
4. Izbrisan ali pokvarjen članek: *Koš*, *Prejšnje različice* v urejevalniku ali *Obnovi iz kopije* v Orodjih.
5. Če želiš ob izpadu dobiti sporočilo: v brezplačni storitvi za nadzor strani (na primer UptimeRobot) dodaj naslov `https://www.digitalnik.top/api/page?t=stanje`. Odgovor 200 pomeni, da stran in baza delata, 503 pa, da baza ne odgovarja.

Varnostna kopija člankov, rubrik in nastavitev nastane sama, največ enkrat na dan, ko odpreš nadzorno ploščo ali kaj objaviš. Ostane zadnjih 14 in po ena za zadnjih 12 mesecev. Hranijo se v isti bazi, zato eno približno enkrat na mesec prenesi še na računalnik (Orodja). Enkrat na leto preveri, ali je domena podaljšana.

## Zgradba

- `api/page.mjs`: vse javne strani, XML in podatki za skripte (naslove nanj usmeri `vercel.json`); `api/_html.mjs` ovoj strani, `api/_feeds.mjs` XML, `api/_index.mjs` kazalo člankov, `api/_db.mjs` dostop do baze.
- `api/comment.mjs`: objava komentarjev (preveri prijavo, blokade in hitrost). `api/refresh.mjs`: osveži stran po spremembi v nadzorni plošči. `api/ogled.mjs` in `api/_stats.mjs`: štetje ogledov. `api/kopija.mjs` in `api/_kopije.mjs`: varnostne kopije. `api/obvestila.mjs` in `obvestila.js`: obvestila urednikom (Web Push brez vsebine, brez zunanjega računa).
- `api/novicnik.mjs`: prijava, potrditev in odjava (`/novicnik`). `api/pisma.mjs`: osnutki in pošiljanje za nadzorno ploščo. `api/_pismo.mjs`: videz e-sporočil. `api/_posta.mjs`: klic ponudnika in podpisane povezave; ob menjavi ponudnika popraviš samo `post()`.
- `api/bralci.mjs`: vprašanja bralcev in shranjeni članki prijavljenih. `js/saved.js`: gumb »Shrani za pozneje« in stran `/shranjeno`; brez prijave je seznam samo v brskalniku.
- `js/boxes.mjs`: okvirji v članku (na kratko, primerjava, ocena). `js/glossary.mjs`: slovarček in iskanje izrazov v besedilu.
- `js/render.mjs`: prikaz novic. Uporabljajo ga strežnik, brskalnik in predogled v nadzorni plošči, zato je novica povsod enaka. `js/clean.mjs`: čiščenje besedil (varnost in zgradba).
- `js/shell.js` glava, meni, prijava in iskanje; `js/enhance.js` dodatki na straneh; `js/comments.js`, `js/profile.js`, `js/auth.js`; `js/admin/` nadzorna plošča.
- `css/base.css` osnova, `css/portal.css` javne strani, `css/admin.css` nadzorna plošča.
- Statične so samo `404.html`, `admin.html`, `profil.html`, `pogoji.html`, `zasebnost.html` in `piskotki.html`. Glava je vpisana v vsaki; če jo spreminjaš v `header()` (`js/render.mjs`), jo popravi tudi tam.

### Kako ostane hitra in poceni
Strežnik ima seznam vseh člankov pripravljen v pomnilniku in shranjen v `sistem/kazalo`, zato obiski baze skoraj ne berejo (brezplačno je 50.000 branj na dan). CDN hrani strani minuto. Nadzorna plošča ob spremembi zapiše `layout/stanje` in pokliče `/api/refresh`, ki predpomnilnik počisti. Enkrat na dan se kazalo sestavi na novo. Predogledi vej na Vercelu berejo isto bazo, vanjo pa ne pišejo.

### Iskalniki in umetna inteligenca
- Vsaka stran dobi naslov, opis, kanonično povezavo in strukturirane podatke na strežniku (`api/page.mjs`). Prazne rubrike, oznake z manj kot tremi članki in članki z »Skrij pred Googlom« so `noindex` in jih ni v sitemapu.
- Ob objavi ali spremembi `api/_indexnow.mjs` naslov članka sporoči Bingu in drugim iskalnikom (IndexNow). Datoteka `<ključ>.txt` v korenu mora ostati; ključ v njej ni skrivnost. Google objave najde sam prek sitemapa.
- `kvadrat.png` je slika, ki jo za sličico ob zadetku predlagamo Googlu (`primaryImageOfPage`); `og.png` ostane za deljenje na omrežjih. Vir je `logoti/slike/kvadrat.svg`.
- `/llms.txt` je pregled strani za pomočnike z umetno inteligenco. Google ga ne upošteva.
- Zunanje povezave v člankih so navadne, v oglasnih vsebinah pa `sponsored nofollow`. Za plačane povezave zato vedno izberi vrsto »Oglasna vsebina«.

### Podatki v bazi
`articles` (članki, stalne strani `kind:'page'`, prejšnje različice `status:'version'`), `categories`, `layout` (`home` prva stran, `site` nastavitve, `slovar` slovarček, `stanje`, `kopija`), `comments`, `commentMeta` (zgoščen IP, 30 dni), `users`, `bans`, `ipbans`, `sistem`, `statistika`, `kopije`, `naprave`, `narocniki`, `pisma`, `vprasanja` in `shranjeno` (samo strežnik). Stanja članka: `published`, `scheduled`, `draft`, `trash`, `version`.

### Prikaz novic: tri pravila
1. **Slika je vedno cela.** Okvir dobi razmerje slike; v zidu (`wall()`) so plošče široke v razmerju svojih slik, zato so slike v vrsti enako visoke in neobrezane.
2. **Ena barva.** Meta zelena iz logotipa (`--mint`). Rožnata (`--signal`) je samo za »Udarno«, opozorila in piko.
3. **Pika iz logotipa** zaključi velike naslove in loči kratke novice. Naslovi z `?`, `!` ali `…` je ne dobijo.

Animacija v e-sporočilu ob prijavi (`posta-pismo.gif`) je narejena z Remotionom; vir in ukaz za nov izris sta v `animacije/`.

Pisavi Bricolage Grotesque in Schibsted Grotesk (obe OFL) gostujeta v `/fonts`. Ob zamenjavi `og.png` povečaj `?v=` v HTML in `api/_html.mjs`.

### Preizkusi
```bash
npm test
```
Tečejo v sekundi, brez interneta in brez prave baze (`tests/baza.mjs` jo posnema). Poženi jih pred vsako objavo kode. Vsaka veja na GitHubu dobi na Vercelu svoj predogled. `package.json` nima odvisnosti; `engines` skrbi, da nova objava vedno dobi podprto različico Node.js.

### Varnost
- Pravice določajo pravila baze, ne vmesnik. `.vercelignore` pove, katere datoteke niso javno dostopne na strani.
- Glave (CSP, HSTS …) so v `vercel.json`. Nova zunanja storitev potrebuje dovoljenje v `Content-Security-Policy`.
- IP-naslovi se ne shranijo. Komentar ima ob sebi 30 dni zgoščeno vrednost (HMAC), s katero je mogoče omrežje blokirati, ne da bi ga kdo videl. Pri IPv6 velja za omrežje /64.
- Nalaganje v Cloudinary uporablja nepodpisan preset, ki je viden v kodi. V nastavitvah Cloudinaryja naj ima omejene vrste in velikost datotek.

## Pravne strani
`/zasebnost`, `/piskotki` in `/pogoji` opisujejo natanko to, kar koda dela. Podatke izdajatelja spremeniš v Nastavitvah. Ko spremeniš besedila, povečaj `datum` in `POLICY_VERSION` v `js/site.js`. Stran ne uporablja piškotkov za sledenje, zato pasice ni; pred analitiko ali oglasi moraš dodati soglasje in popraviti besedila.

Štetje ogledov je privzeto izklopljeno. Ko ga vklopiš v Nastavitvah, se odstavek o njem v Politiki zasebnosti in na strani Piškotki pokaže sam. Šteje se odprt članek (osem sekund), shrani pa samo število: brez piškotkov, naslova IP in oznake bralca. Urednikovih ogledov ne šteje, prav tako ne bralcev z vklopljeno nastavitvijo »Ne sledi«.

## Testni članki
*Orodja → Testni članki* objavi ali izbriše tri izmišljene članke (`js/admin/test.js`, slike v `/test`). Iskalnikom so skriti. Fotografiji `kava.jpg` (Rachel Michetti) in `macka.jpg` (Stefan van der Walt) sta CC0, ostale slike so narejene za ta namen.
