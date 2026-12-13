# Terraria-szerű játék – 0.5

Böngészős (HTML + JavaScript) 2D pixeljáték: véletlen világ, biomok, barlangok, ércek, fák, bányászás és építés,
leltár, barkácsolás, többjátékos mód. A játék **egyetlen fájl** (`index.html`), telepítés nélkül fut.

## 1. Közzététel GitHub Pages-en (a játék GitHub szerverről fut)

1. Készíts egy új, **Public** GitHub repót (pl. `terraria`).
2. A repóban: **Add file → Upload files**, húzd be ennek a mappának a tartalmát
   (`index.html`, `README.md`, `.nojekyll`, `.gitignore`, a `server` mappa), majd **Commit changes**.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch**, ág: `main`, mappa: `/ (root)` → **Save**.
4. 1–2 perc múlva elérhető: `https://FELHASZNÁLÓNEVED.github.io/terraria/`

Egyjátékos módban ez azonnal működik (főmenü → *Új játék*). Mentés még nincs (a 0.7-ben jön).

## 2. Többjátékos mód

A GitHub Pages csak statikus fájlokat szolgál ki, **a szervert (WebSocket) külön kell futtatni**.
A játék főmenüjében: *Csatlakozás szerverhez* → szerver címe → *Csatlakozás*.

**A) Saját gépen (a legegyszerűbb):** Node.js telepítése (https://nodejs.org), majd

```
cd server
npm install
node server.js
```

Ezután `http://localhost:8080` – a szerver magát a játékot is kiszolgálja, és a címet előre kitölti.
A barátaid a hálózatodon: `http://A-GÉPED-IP-CÍME:8080`.
(A GitHub Pages-es oldalról is csatlakozhatsz: `ws://localhost:8080`, de ez csak a saját gépeden megy,
mert HTTPS oldalról más gépre csak `wss://` kapcsolat engedélyezett.)

**B) GitHub Codespaces (felhős, ingyenes keret erejéig):** a repóban *Code → Codespaces → Create codespace*, a terminálban:
`cd server && npm install && node server.js`. A *Ports* fülön a 8080-as port láthatóságát állítsd **Public**-ra, a kapott
`https://…-8080.app.github.dev` címet add oda a barátaidnak – ott a játék és a szerver együtt elérhető,
a cím magától `wss://`-re áll. (A Codespace tétlenség után leáll, a világ a Codespace-szel együtt törlődik.)

**C) Internetre kitett saját szerver:** router portnyitás (8080), vagy alagút (Cloudflare Tunnel, ngrok) –
az alagút `https://…` címéhez a játékban `wss://…` címet használj. Állandó helyre Node-ot futtató szolgáltatás
(Render, Railway, Fly.io…) is jó, a `server` mappa indítóparancsa: `npm install && node server.js`.

Szerver beállítások (környezeti változók): `PORT` (alap 8080), `MAG` (a világ magja), `VILAG_FAJL` (a mentés helye).
A világot a szerver percenként és leállításkor elmenti (`vilag.dat`). Új világhoz töröld ezt a fájlt.

> A szerver a világot és az eldobott tárgyakat kezeli (a módosításokat ellenőrzi), a mozgás és a leltár a játékosnál van,
> ezért barátok közti játékra való, nem csalásbiztos.

## 3. Irányítás

| Billentyű | Funkció |
|---|---|
| A / D (nyilak) | mozgás |
| SPACE | ugrás |
| Bal egér (nyomva tartva) | bányászás |
| Jobb egér | blokk / állomás lerakása |
| E | leltár és felszerelés |
| C | barkácsolás |
| 1–9, 0 / görgő | gyorselérési sáv |
| Q (Shift+Q) | eldob egyet (az egész köteget) |
| Enter | chat (szerveren) |
| K | infósáv (koordináták, FPS) |
| R | vissza a kezdőpontra |
| Esc | ablakok bezárása / szünet menü |
| F4 | teszt-készlet (blokkok, állomások, páncélok) |

## 4. Barkácsolás röviden

Munkapad (10 fa) → Kemence (20 kő + 4 fa, munkapadnál) → rudak (érc a kemencében) → Üllő (5 vasrúd) → vas- és aranyeszközök, páncélok.
A recepthez az állomásnak 5 blokkon belül kell lennie.

## 5. Fájlok

* `index.html` – a teljes játék (grafika, világgenerálás, menü, barkácsolás, kliens). A kód elején a `B` objektum a beállításokkal.
* `server/server.js` – a többjátékos szerver, `server/vilaggen.js` – a közös világgenerátor, `server/package.json` – függőség (`ws`).
* A világgenerátor a `index.html`-ben és a `server/vilaggen.js`-ben is benne van. Ha módosítod, **mindkettőben** írd át.
