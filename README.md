# Digitalnik

Slovenski tehnološki medij. Statična stran (HTML/CSS/JS brez build koraka) + Firebase (Auth, Firestore) + Cloudinary (slike in podcasti). Gostuje na Vercelu.

## Zgradba
- `index.html`, `clanek.html`, `kategorija.html`, `iskanje.html`, `profil.html`, `admin.html`, `404.html`
- `css/` (`base.css` osnova, `portal.css` javne strani, `admin.css` nadzorna plošča)
- `js/` (`firebase.js` init, `auth.js` računi, `shell.js` glava/noga/prijava, `data.js` branje, `admin/*` nadzorna plošča)
- `firestore.rules`, `firestore.indexes.json`, `vercel.json`

## Enkratna nastavitev (Firebase konzola, projekt digitalnik-slovenia)
1. **Authentication → Sign-in method**: vklopi *Email/Password* (Google je že vklopljen).
2. **Authentication → Settings → Authorized domains**: dodaj domeno na Vercelu (in svojo, ko jo imaš).
3. **Firestore → Rules**: prilepi vsebino `firestore.rules` in objavi.
4. **Firestore → Indexes**: ustvari indekse iz `firestore.indexes.json` (ali klikni povezavo v konzoli brskalnika ob prvi napaki »requires an index«).
5. Prijavi se z `filip.knez28@gmail.com`, odpri `/admin` → *Uvoz starih novic*, če imaš novice iz prejšnje različice.

## Admin
Dostop ima samo račun `filip.knez28@gmail.com` s potrjeno e-pošto. To preverjajo Firestore pravila, ne samo vmesnik.

## Lokalni predogled
```bash
python3 -m http.server 8000
```
Čisti URL-ji (`/clanek/slug`) delujejo šele na Vercelu (`vercel.json`).
