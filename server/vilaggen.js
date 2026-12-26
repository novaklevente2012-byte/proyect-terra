/* =====================================================================
   VILÁGGENERÁLÁS – közös kód: ugyanezt használja a böngészős játék és a szerver is.
   (A HTML-fájlba be van ágyazva, a szerver pedig require()-rel tölti be.)
   Méret: alapból 10 000 x 2 000 = 20 000 000 csempe. Tesztekhez kisebb méret is kérhető
   (window.__PT_MERET__ = { W: 1250, H: 160 } a betöltés előtt); minden arány a magassághoz igazodik.
   ===================================================================== */
(function (gyoker) {
  'use strict';
  const M = gyoker.__PT_MERET__ || {};
  const W = M.W || 10000, H = M.H || 2000, CX = W >> 1;
  const GEN_VERZIO = 'pt-2';
  const T = { LEVEGO: 0, FU: 1, FOLD: 2, KO: 3, HOMOK: 4, HOMOKKO: 5, HO: 6, JEG: 7, SZEN: 8, REZ: 9, VAS: 10, ARANY: 11, TORZS: 12, LOMB: 13, FA: 14,
              MUNKAPAD: 15, KEMENCE: 16, ULLO: 17, UVEG: 18, ISZAP: 19, DZSUNGELFU: 20, HAMU: 21, OBSZIDIAN: 22, KRISTALY: 23, TEGLA: 24, KAKTUSZ: 25 };
  // Mit ad egy kibányászott csempe (tárgy-azonosító; 0 = semmit). Index = csempe-azonosító.
  const TILE_DROP = [0, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 0, 14, 15, 16, 17, 18, 19, 19, 21, 22, 23, 24, 25];
  // Szilárd csempék (a játékos és az ellenfelek nem mehetnek át rajtuk)
  const SZILARD = new Uint8Array(64); [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 18, 19, 20, 21, 22, 23, 24].forEach(i => { SZILARD[i] = 1; });
  const RAD = Math.PI / 180;
  // Arányok: a felszín, az alvilág és a föld alatti rész mélysége a magassághoz igazodik
  const SZINT = Math.round(H * 0.78);                     // a felszín átlagos magassága (alulról)
  const UW = Math.max(12, Math.round(H * 0.06));          // az alvilág vastagsága
  const MELY = SZINT - UW;                                // a föld alatti (barlangos) rész mélysége
  const TER = (W * H) / (400 * 160);                      // területi szorzó a darabszámokhoz
  function mulberry32(a) {
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // A generálás lépésenként halad (generátor), hogy a böngésző közben ki tudja rajzolni az állapotsávot.
  function* generalLepesek(magErtek) {
    const rng = mulberry32(magErtek), ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
    const v = new Uint8Array(W * H), mh = new Int16Array(W), bm = new Uint8Array(W), rt = new Uint8Array(W);
    const p0 = ri(0, 359), p1 = ri(0, 359), p2 = ri(0, 359), p3 = ri(0, 359);
    const a0 = ri(Math.max(2, Math.round(H * 0.012)), Math.max(3, Math.round(H * 0.025))), a1 = ri(4, 8), a2 = ri(2, 4);
    // --- biomok: a kezdőpont körül erdő, kétfelé véletlen szakaszok (0 erdő, 1 sivatag, 2 havas, 3 dzsungel)
    const zona = Math.max(40, Math.round(W * 0.03));
    for (let x = Math.max(0, CX - zona); x <= Math.min(W - 1, CX + zona); x++) bm[x] = 0;
    for (const irany of [-1, 1]) {
      let elozo = 0, pos = CX + irany * (zona + 1);
      const elso = [1, 2, 3]; for (let i = 2; i > 0; i--) { const j = ri(0, i); [elso[i], elso[j]] = [elso[j], elso[i]]; }   // mindkét oldalon először mindhárom speciális biom sorra kerül
      while (pos >= 0 && pos < W) {
        let t; if (elso.length) t = elso.shift(); else do { t = ri(0, 3); } while (t === elozo);
        const hossz = ri(Math.round(W * 0.06), Math.round(W * 0.14));
        for (let k = 0; k < hossz; k++) { const x = pos + irany * k; if (x < 0 || x >= W) break; bm[x] = t; }
        pos += irany * hossz; elozo = t;
      }
    }
    for (let x = 0; x < W; x++) {
      const w = Math.min(1, Math.abs(x - CX) / 35);              // a kezdőpont körül lapos
      mh[x] = Math.floor(SZINT + w * (a0 * Math.sin((x * 0.45 + p0) * RAD) + a1 * Math.sin((x * 3 + p1) * RAD) + a2 * Math.sin((x * 8 + p2) * RAD) + 1.5 * Math.sin((x * 19 + p3) * RAD)));
      rt[x] = Math.floor(4 + 1.5 * Math.sin((x * 11 + p3) * RAD));
    }
    yield 0.01;
    // --- rétegek: levegő / fű / föld / kő / sivatag / hó / dzsungel / alvilág (hamu)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const h = mh[x], d = h - y; let t = T.KO;
        if (y > h) t = T.LEVEGO;
        else if (y < UW) t = T.HAMU;
        else switch (bm[x]) {
          case 0: if (d === 0) t = T.FU; else if (d <= rt[x]) t = T.FOLD; break;
          case 1: if (d < rt[x] + 11) t = T.HOMOKKO; if (d < rt[x] + 7) t = T.HOMOK; break;
          case 2: if (d === 0) t = T.HO; else if (d <= rt[x]) t = T.JEG; break;
          default: if (d === 0) t = T.DZSUNGELFU; else if (d <= rt[x] + 8) t = T.ISZAP;
        }
        v[y * W + x] = t;
      }
      if (y % 20 === 0) yield 0.01 + 0.34 * y / H;
    }
    // --- barlangok: kanyargó "férgek" és kerek üregek
    function barlang(x, y, hossz, bejarat) {
      let wx = x, wy = y, ang = ri(0, 359);
      if (bejarat) ang = 270 + (ri(0, 1) * 2 - 1) * ri(35, 65);
      for (let i = 0; i < hossz; i++) {
        wx += Math.cos(ang * RAD); wy += Math.sin(ang * RAD); ang += ri(-25, 25) * (1 - bejarat * 0.5);
        if (wx < 4) { wx = 4; ang = ri(-40, 40); }
        if (wx > W - 5) { wx = W - 5; ang = ri(140, 220); }
        if (wy < UW + 8) { wy = UW + 8; ang = ri(20, 160); }
        if (!bejarat && wy > mh[Math.round(wx)] - 8) ang = ri(200, 340);
        const rr = ri(1, 2);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy >= rr * rr + 1) continue;
          const qx = Math.round(wx) + dx, qy = Math.round(wy) + dy;
          if (qx >= 0 && qx < W && qy > UW && qy < H && (bejarat || qy < mh[qx] - 3)) v[qy * W + qx] = 0;
        }
      }
    }
    function ureg(x, y, r) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy >= r * r + ri(-2, r)) continue;
        const qx = x + dx, qy = y + dy;
        if (qx >= 0 && qx < W && qy > UW && qy < H && qy < mh[qx] - 3) v[qy * W + qx] = 0;
      }
    }
    const nB = Math.floor(22 * TER), nE = Math.floor(6 * W / 400), nU = Math.floor(28 * TER), mely = Math.max(14, MELY - 12);
    for (let n = 0; n < nB; n++) { const x = ri(10, W - 11); barlang(x, mh[x] - ri(12, mely), ri(40, 110), 0); if (n % 100 === 0) yield 0.35 + 0.2 * n / nB; }
    for (let n = 0; n < nE; n++) { let x = ri(10, W - 11); if (x > CX - 20 && x < CX + 20) x += 50; barlang(x, mh[x], ri(50, 100), 1); }
    for (let n = 0; n < nU; n++) { const x = ri(10, W - 11); ureg(x, mh[x] - ri(20, mely), ri(3, 5)); if (n % 100 === 0) yield 0.55 + 0.1 * n / nU; }
    // --- az alvilág: hosszú folyosók és nagy üregek a hamuban, obszidián erekkel
    for (let n = 0; n < Math.floor(W / 25); n++) {
      if (n % 40 === 39) yield 0.62;
      let wx = ri(4, W - 5), wy = ri(5, UW - 4), ang = ri(0, 1) * 180 + ri(-20, 20);
      for (let i = 0; i < ri(60, 160); i++) {
        wx += Math.cos(ang * RAD); wy += Math.sin(ang * RAD); ang += ri(-12, 12);
        if (wy < 5) { wy = 5; ang = ri(10, 60); } if (wy > UW - 3) { wy = UW - 3; ang = ri(-60, -10); } if (wx < 4 || wx > W - 5) break;
        const rr = ri(2, 4); for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const qx = Math.round(wx) + dx, qy = Math.round(wy) + dy; if (dx * dx + dy * dy <= rr * rr && qx >= 0 && qx < W && qy > 2 && qy < UW) v[qy * W + qx] = 0; }
      }
    }
    for (let n = 0; n < Math.floor(W / 40); n++) { // obszidián erek az alvilágban
      let ox = ri(0, W - 1), oy = ri(3, UW - 1);
      for (let k = ri(6, 16); k > 0; k--) { if (ox >= 0 && ox < W && oy > 2 && oy < UW && v[oy * W + ox] === T.HAMU) v[oy * W + ox] = T.OBSZIDIAN; ox += ri(-1, 1); oy += ri(-1, 1); }
    }
    yield 0.68;
    // --- ércek (csak kőbe kerülnek, mélység szerint)
    function* erc(tip, db, dmin, dmax, meret) {
      for (let n = 0; n < db; n++) {
        if (n % 4000 === 3999) yield 0.75;
        let ox = ri(0, W - 1), oy = Math.max(UW + 4, mh[ox] - ri(dmin, dmax));
        for (let k = ri(2, meret); k > 0; k--) {
          if (ox >= 0 && ox < W && oy > UW && oy < H && v[oy * W + ox] === T.KO) v[oy * W + ox] = tip;
          ox += ri(-1, 1); oy += ri(-1, 1);
        }
      }
    }
    const f = a => Math.round(a * MELY);
    yield* erc(T.SZEN, Math.floor(170 * TER), 8, f(0.55), 7); yield 0.72;
    yield* erc(T.REZ, Math.floor(110 * TER), 12, f(0.5), 6); yield 0.76;
    yield* erc(T.VAS, Math.floor(70 * TER), f(0.2), f(0.9), 5); yield 0.8;
    yield* erc(T.ARANY, Math.floor(40 * TER), f(0.45), f(0.92), 4); yield 0.84;
    yield* erc(T.KRISTALY, Math.floor(25 * TER), f(0.7), MELY - 6, 4); yield 0.88;
    // --- a kezdőpont körül a felszín mindig ép marad: a barlangbejáratok itt nem nyithatnak lyukat
    for (let x = CX - 10; x <= CX + 10; x++) {
      const h = mh[x];
      for (let y = Math.max(UW + 1, h - 10); y <= h; y++) {
        const d = h - y; let t = T.KO;
        if (d === 0) t = T.FU; else if (d <= rt[x]) t = T.FOLD;
        v[y * W + x] = t;
      }
    }
    // --- fák (erdő), magas fák (dzsungel), kaktuszok (sivatag)
    let utolso = -10;
    for (let x = 4; x < W - 4; x++) {
      const b = bm[x], h = mh[x], felszin = v[h * W + x];
      if (b === 0 || b === 3) {
        const tav = b === 3 ? 3 : 4;
        if (x - utolso <= tav || (x >= CX - 2 && x <= CX + 2) || ri(1, 100) >= (b === 3 ? 34 : 24) || felszin !== (b === 3 ? T.DZSUNGELFU : T.FU)) continue;
        utolso = x; const th = b === 3 ? ri(7, 13) : ri(4, 7);
        for (let k = 1; k <= th; k++) if (v[(h + k) * W + x] === 0) v[(h + k) * W + x] = T.TORZS;
        for (let dy = -1; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) > 1 && (dy === -1 || dy === 2)) continue;
          const qx = x + dx, qy = h + th + dy;
          if (qx >= 0 && qx < W && qy > 2 && qy < H && v[qy * W + qx] === 0) v[qy * W + qx] = T.LOMB;
        }
      } else if (b === 1 && felszin === T.HOMOK && x - utolso > 6 && ri(1, 100) <= 9) {
        utolso = x; const th = ri(3, 5);
        for (let k = 1; k <= th; k++) if (v[(h + k) * W + x] === 0) v[(h + k) * W + x] = T.KAKTUSZ;
      }
      if (x % 500 === 0) yield 0.88 + 0.11 * x / W;
    }
    yield 1;
    return { v, mh, bm };
  }
  function generalVilag(magErtek) { const it = generalLepesek(magErtek); let r; while (!(r = it.next()).done); return r.value; }
  const api = { W, H, CX, T, TILE_DROP, SZILARD, GEN_VERZIO, SZINT, UW, MELY, mulberry32, generalLepesek, generalVilag };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else gyoker.VILAGGEN = api;
})(typeof window !== 'undefined' ? window : globalThis);
