# Digitalnik

Slovenski tehnološki medij. Statična stran (HTML/CSS/JS brez build koraka) + Firebase (Auth, Firestore) + Cloudinary (slike in podcasti). Gostuje na Vercelu.

## Zgradba
- `index.html`, `clanek.html`, `kategorija.html`, `iskanje.html`, `profil.html`, `admin.html`
- `css/` (`base.css` osnova, `portal.css` javne strani, `admin.css` nadzorna plošča)
- Glava (`<header class="site-head">`) je vpisana v vsaki HTML datoteki, da je vidna takoj; če jo spreminjaš, jo spremeni v vseh in v `headerHTML()` v `js/shell.js`.
- `js/` (`firebase.js` init, `auth.js` računi, `shell.js` glava/noga/prijava/hitro iskanje (brez statičnega uvoza Firebase, da se glava pokaže takoj), `searchcore.js` skupna logika iskanja, `data.js` branje, `admin/*` nadzorna plošča)
- `api/` strežniške funkcije na Vercelu: `meta.js` (meta oznake, kanonični URL in strukturirani podatki za `/clanek/*` in `/kategorija/*`, pravi 404), `sitemap.js` (`/sitemap.xml`), `rss.js` (`/rss.xml`), `_lib.js` (branje Firestore prek REST)
- `firestore.rules`, `firestore.indexes.json`, `vercel.json`, `robots.txt`, `site.webmanifest`, `og.png` (privzeta slika za predoglede), `404.html`

## Enkratna nastavitev (Firebase konzola, projekt digitalnik-slovenia)
1. **Authentication → Sign-in method**: vklopi *Email/Password* (Google je že vklopljen).
2. **Authentication → Settings → Authorized domains**: dodaj `digitalnik.top` in `www.digitalnik.top` (brez tega prijava z Google na domeni ne deluje).
3. **Firestore → Rules**: prilepi vsebino `firestore.rules` in objavi.
4. **Firestore → Indexes**: ustvari indekse iz `firestore.indexes.json` (ali klikni povezavo v konzoli brskalnika ob prvi napaki »requires an index«).
5. Prijavi se z `filip.knez28@gmail.com`, odpri `/admin` → *Uvoz starih novic*, če imaš novice iz prejšnje različice.

## SEO
- Glavni naslov je `https://www.digitalnik.top` (`digitalnik.top` na Vercelu preusmeri na www, `digitalnik.vercel.app` preusmeri `vercel.json`). Naslov je zapisan v `api/_lib.js` (`ORIGIN`), `js/util.js` (`ORIGIN`), `robots.txt` in v blokih `<!--seo-->` v HTML datotekah.
- V **Google Search Console** dodaj lastnost `https://www.digitalnik.top` (ali domeno `digitalnik.top` prek DNS) in oddaj `https://www.digitalnik.top/sitemap.xml`. Enako v Bing Webmaster Tools.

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
- Profil: uporabnik lahko prenese svoje podatke (JSON) in izbriše račun s komentarji.
- Pisave so gostovane lokalno (`/fonts`), brez Google Fonts. Piškotkov za sledenje ni, zato pasica ni potrebna; če dodaš analitiko ali oglase, dodaj pasico s soglasjem in posodobi `/piskotki`.
- Po spremembi `firestore.rules` jih ponovno objavi v Firebase konzoli.
