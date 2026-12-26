# proyect-terra

Böngészős (HTML + JavaScript) 2D pixeljáték, Terraria-ihlette: **20 000 000 csempés** véletlen világ (10 000 × 2 000), négy biom
(erdő, sivatag, havas, dzsungel), barlangok, ércek, fák, alvilág, bányászás és építés, leltár, barkácsolás,
**ellenfelek, fegyverek, harc és PvP** – és **közös többjátékos szerver**, ahol mindenki ugyanazon a világon játszik,
és a világ meg a játékosok állapota megmarad.
A játék **egyetlen fájl** (`index.html`), telepítés nélkül fut.

## 1. A játék közzététele GitHub Pages-en

1. Készíts egy új, **Public** GitHub repót (pl. `proyect-terra`).
2. A repóban: **Add file → Upload files**, húzd be ennek a mappának a tartalmát (`index.html`, `README.md`, `render.yaml`,
   `.nojekyll`, `.gitignore`, a `server` mappa), majd **Commit changes**.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch**, ág: `main`, mappa: `/ (root)` → **Save**.
4. 1–2 perc múlva elérhető: `https://FELHASZNÁLÓNEVED.github.io/proyect-terra/`

Egyjátékos módban ez azonnal működik (főmenü → *Új játék*; az új világ generálása pár másodperc, közben állapotsáv látszik). Mentés egyjátékos módban még nincs.

## 2. Közös szerver: mindenki egy szerveren, és folytatja, ahol abbahagyta

A GitHub Pages csak statikus fájlokat szolgál ki, ezért a szerver (WebSocket) külön fut. A legegyszerűbb mód:
a szerver **ugyanabból a GitHub-repóból települ** egy ingyenes Node-tárhelyre (Render), a **világot és a játékosok adatait**
pedig egy **titkos GitHub Gistbe** menti. A világ a **magból újra előállítható**, ezért a mentésbe csak a mag, a játékosok által végzett
módosítások és a játékosok adatai kerülnek (pár KB, nem 20 MB). Így az újraindítások és az ingyenes tárhely "alvása" után sem vész el semmi.
A szerver kb. 90 MB memóriát használ, belépéskor a játékos ~1,3 MB tömörített világot tölt le.

**a) Gist a mentésnek** – https://gist.github.com → fájlnév: `proyect-terra-vilag.json`, tartalom: `{}` → **Create secret gist**.
A cím végén lévő hosszú azonosító a `GIST_ID`.

**b) Token** – GitHub → Settings → Developer settings → Personal access tokens → *Tokens (classic)* → **Generate new token**,
csak a **`gist`** jogosultsággal. Ez a `GITHUB_TOKEN`. (Titkos: soha ne tedd a repóba, csak a tárhely beállításába.)

**c) Szerver telepítése Renderen** – https://render.com → **New → Blueprint** → válaszd ki a repót (a `render.yaml` kitölti a
beállításokat) → add meg a két titkos változót (`GITHUB_TOKEN`, `GIST_ID`) → **Deploy**. Kapsz egy címet, pl.
`https://proyect-terra.onrender.com` – ez a szerver a játékot is kiszolgálja, tehát a barátaid közvetlenül itt is játszhatnak.

**d) A GitHub Pages-es oldal bekötése** – az `index.html` elején, a `B` beállításoknál írd át:
`kozosSzerver: 'wss://proyect-terra.onrender.com'` (https → **wss**). Commit után a főmenüben megjelenik a
**„Játék a közös szerveren”** gomb, amely egy kattintással odavisz. A menü megnyitásakor a játék magától "felébreszti" a szervert,
és kiírja, hányan játszanak.

Tudnivalók:
* Az ingyenes Render-szerver tétlenség után elalszik; az első csatlakozás ilyenkor akár 1 percig is tarthat. A játék ezt kijelzi.
* Ha a kapcsolat menet közben megszakad, a játék néhány másodpercenként **újracsatlakozik**.
* A **neved** a böngésződhöz kötött titkos azonosítóval védett: ugyanazzal a névvel másik böngészőből / gépről nem lehet belépni
  (más névvel igen). A szerver megjegyzi a leltáradat, a felszerelésedet, a helyedet és az életedet.
* Ha a Gist indításkor nem érhető el, a szerver **nem írja felül** a meglévő mentést (csak helyben ment).
* A szerver a világot és az ellenfeleket kezeli (a módosításokat ellenőrzi); a mozgás és a leltár a játékosnál van,
  ezért barátok közti játékra való, nem csalásbiztos.

**Más lehetőségek:** saját gépen `cd server && npm install && node server.js` → `http://localhost:8080` (a hálózaton
`http://A-GÉPED-IP-CÍME:8080`); GitHub Codespaces (ideiglenes, a *Ports* fülön a 8080-at tedd Public-ra); alagút
(Cloudflare Tunnel, ngrok). HTTPS-es oldalról csak `wss://` vagy `localhost` cím érhető el.
Szerver-beállítások (környezeti változók): `PORT`, `MAG` (új világ magja), `VILAG_FAJL` (helyi mentés), `GITHUB_TOKEN`, `GIST_ID`.

## 3. Irányítás

| Billentyű | Funkció |
|---|---|
| A / D (nyilak) | mozgás |
| SPACE | ugrás |
| Bal egér (nyomva tartva) | bányászás · kardnál / íjnál: támadás · gyógyitalnál: ivás |
| Jobb egér (Mac: Ctrl+kattintás) | blokk / állomás lerakása |
| E | leltár és felszerelés |
| C | barkácsolás |
| 1–9, 0 / görgő | gyorselérési sáv |
| Q (Shift+Q) | eldob egyet (az egész köteget) |
| Enter | chat (szerveren) |
| K | infósáv (koordináták, FPS) |
| R | vissza a kezdőpontra |
| Esc | ablakok bezárása / szünet menü |

## 4. Világ, biomok, új blokkok

* **Biomok:** erdő (a kezdőpont körül), sivatag (homok, homokkő, kaktusz), havas (hó, jég), **dzsungel** (iszap, dzsungelfű, magas fák).
  Minden biomból mindkét oldalon van; a nyálkák színe is a biomhoz igazodik.
* **Mélység:** a felszín ~1560. sor körül van, alatta barlangok és ércek (szén → réz → vas → arany), egészen mélyen **kristályérc**,
  legalul az **alvilág** (hamu, obszidián, nagy üregek).
* **Új blokkok:** iszap, dzsungelfű, hamu, obszidián (nagyon kemény), kristályérc, tégla (kemencében kőből), kaktusz.
* **Kristály-felszerelés:** kristályrúd (4 kristályérc a kemencében) → kristálykard, -csákány, -fejsze, -páncél az üllőnél.

## 5. PvP

Szerveren a **PvP mindig aktív**: a játékosok kardja és nyila egymást is sebzi (nincs ki- vagy bekapcsolás). A páncél csökkenti a sebzést;
ha egy játékost legyőznek, a chat megnevezi a győztest. Belépés és újraéledés után 2–3 másodpercig sebezhetetlen vagy.
A szerver a távolságot és a támadások gyakoriságát ellenőrzi. Egyjátékos módban nincs PvP.

## 6. Harc és barkácsolás röviden

* **Ellenfelek:** nyálka (a felszínen ugrál), zombi (barlangokban jár, átugrik 1–2 blokkot), denevér (barlangokban repül).
  Zsákmány: zselé, szén, gyógyital.
* **Fegyverek:** fa- / vas- / aranykard (csapás), fa- és vas íj (nyíl kell hozzá). **Élet:** 100, a páncél védelme levonódik a sebzésből,
  5 mp sebződés nélkül lassan gyógyulsz; 0 életnél 3 mp múlva a kezdőponton éledsz újra.
* **Barkácsolás:** Munkapad (10 fa) → Kemence (20 kő + 4 fa) → rudak → Üllő (5 vasrúd) → vas- és aranyeszközök, páncélok, kardok;
  nyíl (1 fa + 1 kő → 15 db), gyógyital (3 zselé + 1 üveg). A recepthez az állomásnak 5 blokkon belül kell lennie.

## 7. Fájlok

* `index.html` – a teljes játék (grafika, világgenerálás, menü, harc, barkácsolás, kliens). A kód elején a `B` objektumban a beállítások.
* `server/server.js` – a közös szerver; `server/vilaggen.js` és `server/harc.js` – a világgenerátor és az ellenfél-/harckód
  (ugyanez a két modul be van ágyazva az `index.html`-be is; ha módosítod, **mindkét helyen** írd át).
* `render.yaml` – a Render-telepítés leírása.
