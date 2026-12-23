# Digitalnik

Slovenski tehnološki medij. Statična stran (HTML/CSS/JS brez build koraka) + Firebase (Auth, Firestore) + Cloudinary (slike in podcasti). Gostuje na Vercelu.

## Zgradba
- `index.html`, `clanek.html`, `kategorija.html`, `iskanje.html`, `profil.html`, `admin.html`
- `css/` (`base.css` osnova, `portal.css` javne strani, `admin.css` nadzorna plošča)
- Glava (`<header class="site-head">`) je vpisana v vsaki HTML datoteki, da je vidna takoj; če jo spreminjaš, jo spremeni v vseh in v `headerHTML()` v `js/shell.js`.
- `js/` (`firebase.js` init, `auth.js` računi, `shell.js` glava/noga/prijava/hitro iskanje (brez statičnega uvoza Firebase, da se glava pokaže takoj), `searchcore.js` skupna logika iskanja, `data.js` branje, `admin/*` nadzorna plošča)
- `api/` strežniške funkcije na Vercelu: `meta.js` (meta oznake, kanonični URL in strukturirani podatki za `/clanek/*` in `/kategorija/*`, pravi 404), `sitemap.js` (`/sitemap.xml`), `rss.js` (`/rss.xml`), `_lib.js` (branje Firestore prek REST), `comment.js` (objava komentarjev s preverjanjem blokad računa in IP-ja), `_fb.js` (dostop do Firestore s servisnim računom)
- `firestore.rules`, `firestore.indexes.json`, `vercel.json`, `robots.txt`, `site.webmanifest`, `og.png` (privzeta slika za predoglede), `404.html`

## Prikaz novic
Tri pravila, ki se jih drži celotna stran:
1. **Slika je vedno cela.** Okvir dobi razmerje slike. V zidu (`wall()` v `js/cards.js`) se vrsta polni do ciljne vsote razmerij, plošče pa so široke v razmerju svojih slik, zato so slike v vrsti enako visoke in neobrezane. Drobnih slik ne povečamo čez 1,5-kratnik.
2. **Novica ima barvo svoje slike.** `js/slika.js` poišče prevladujočo barvo in jo zaokroži na eno od sedmih (`INKS`; iste vrednosti so v `css/base.css` in `api/meta.js`). Ob nalaganju naslovne slike urejevalnik v članek zapiše `cover.w`, `cover.h` in `ink`; barvo lahko tam izbereš tudi ročno. Pri starih člankih se mere in barva izračunajo v brskalniku; če članek enkrat odpreš in shraniš, se zapišejo.
3. **Pika iz logotipa** zaključi velike naslove (`withDot()`) in loči kratke novice. Naslovi z `?`, `!` ali `…` je ne dobijo.

Pisavi: Bricolage Grotesque (naslovi, vmesnik) in Schibsted Grotesk (besedilo), obe OFL in gostovani lokalno.

## Testni članki
`/admin` → **Testni članki** objavi ali izbriše tri izmišljene članke (`js/admin/test.js`, slike v `/test`). Imajo `test:true`, zato so `noindex` in jih ni v `sitemap.xml` ter `rss.xml`. Fotografiji `kava.jpg` (Rachel Michetti) in `macka.jpg` (Stefan van der Walt) sta CC0, ostale slike so narejene za ta namen.

## Enkratna nastavitev (Firebase konzola, projekt digitalnik-slovenia)
1. **Authentication → Sign-in method**: vklopi *Email/Password* (Google je že vklopljen).
2. **Authentication → Settings → Authorized domains**: dodaj `digitalnik.top` in `www.digitalnik.top` (brez tega prijava z Google na domeni ne deluje).
3. **Firestore → Rules**: prilepi vsebino `firestore.rules` in objavi.
4. **Firestore → Indexes**: ustvari indekse iz `firestore.indexes.json` (ali klikni povezavo v konzoli brskalnika ob prvi napaki »requires an index«).
5. Prijavi se z `filip.knez28@gmail.com`, odpri `/admin` → *Uvoz starih novic*, če imaš novice iz prejšnje različice.

## SEO
- Glavni naslov je `https://www.digitalnik.top` (`digitalnik.top` na Vercelu preusmeri na www, `digitalnik.vercel.app` preusmeri `vercel.json`). Naslov je zapisan v `api/_lib.js` (`ORIGIN`), `js/util.js` (`ORIGIN`), `robots.txt` in v blokih `<!--seo-->` v HTML datotekah.
- V **Google Search Console** dodaj lastnost `https://www.digitalnik.top` (ali domeno `digitalnik.top` prek DNS) in oddaj `https://www.digitalnik.top/sitemap.xml`. Enako v Bing Webmaster Tools.

## Blokada IP (komentarji)
Firebase odjemalec IP-ja ne vidi, zato gredo komentarji prek `/api/comment`. Strežnik preveri prijavo, blokado računa in blokado IP-ja ter komentar zapiše s servisnim računom. IP se ne shrani: v `commentMeta` gre samo HMAC-zgoščena vrednost (30 dni), admin pa blokira to zgoščeno vrednost (gumb **Blokiraj IP** pri komentarju, zavihek **Blokirani IP** za odblokado). Blokada velja za objavo komentarjev z vsakim računom; branja strani ne omeji. Za IPv6 se šteje omrežje /64.

Vklop (enkrat, brez tega komentarji delujejo kot prej, neposredno prek Firestore):
1. Firebase konzola → Project settings → Service accounts → **Generate new private key** (prenese JSON).
2. Vercel → Project → Settings → Environment Variables: `FIREBASE_SERVICE_ACCOUNT` = celotna vsebina JSON (ali base64 te vsebine), okolje Production. Neobvezno `IP_HASH_SECRET` = poljuben dolg naključen niz (sicer se ključ izpelje iz servisnega računa). Nato ponovno objavi (redeploy).
3. Objavi `firestore.rules` v Firebase konzoli, preveri, da komentiranje deluje, nato v pravilih pri `comments` spremeni `allow create: if isVerified() ...` v `allow create: if false;` in ponovno objavi. Šele s tem koraka komentarji ne gredo več mimo blokad.
4. Ključa JSON nikoli ne shranjuj v git (`.gitignore` ga ščiti).

Pravne strani opisujejo to obdelavo (zgoščen IP 30 dni, blokade do 365 dni); ne vklapljaj blokade IP, če besedil ne objaviš.

## Varnostne glave (Vercel)
`vercel.json` vsebuje HSTS, Permissions-Policy in CSP. Polna CSP je vklopljena (`Content-Security-Policy`). Lokalno je preverjena za vse lastne strani; prijava z Google, Firestore in nalaganje v Cloudinary delujejo prek gstatic.com, googleapis.com, firebaseapp.com in api.cloudinary.com, ki so v njej naštete. Po objavi enkrat preizkusi prijavo z Google, komentar, članek z videom in nalaganje slike z odprto konzolo; če se pojavi opozorilo »Content Security Policy« za legitimen vir, ga dodaj v ustrezno direktivo v `vercel.json`.

## Admin
Dostop ima samo račun `filip.knez28@gmail.com` s potrjeno e-pošto. To preverjajo Firestore pravila, ne samo vmesnik.

## Lokalni predogled
```bash
python3 -m http.server 8000
```
Čisti URL-ji (`/clanek/slug`) delujejo šele na Vercelu (`vercel.json`).

## Pravno (zasebnost, piškotki, pogoji)
- Strani `/zasebnost`, `/piskotki`, `/pogoji`. **Pred javno objavo v `js/site.js` vpiši podatke izdajatelja** (ime, naslov, e-pošta, matična št.); do tedaj so na straneh označeni z rdečim `[dopolni: …]`.
- Registracija zahteva kljukico soglasja; v `users/{uid}` se shranita `consentAt` in `policyVersion`. Ob spremembi besedil povečaj `POLICY_VERSION` in `datum` v `js/site.js`.
- Profil: uporabnik lahko prenese svoje podatke (JSON) in izbriše račun s komentarji (in zgoščenimi IP-ji ob njih). Blokiran uporabnik račun lahko izbriše; blokada ostane v `bans/{uid}` (samo oznaka in čas).
- Ob skritju komentarja admin vpiše razlog; avtor ga vidi pod člankom (obrazložitev odločitve). Videi v člankih so samo `youtube-nocookie` (tako piše politika).
- Vdelani YouTube/Vimeo v starih člankih: `youtube.com/embed` se samodejno pretvori v `youtube-nocookie`, Vimeo se ne prikaže.
- Pisave so gostovane lokalno (`/fonts`), brez Google Fonts. Piškotkov za sledenje ni, zato pasica ni potrebna; če dodaš analitiko ali oglase, dodaj pasico s soglasjem in posodobi `/piskotki`.
- Po spremembi `firestore.rules` jih ponovno objavi v Firebase konzoli.
