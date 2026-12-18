/* =====================================================================
   VILÁGGENERÁLÁS – közös kód: ugyanezt használja a böngészős játék és a szerver is.
   (A HTML-fájlba be van ágyazva, a szerver pedig require()-rel tölti be.)
   ===================================================================== */
(function (gyoker) {
  'use strict';
  const W = 1250, H = 160, CX = W >> 1;                       // 1250 x 160 = 200 000 csempe
  const T = { LEVEGO: 0, FU: 1, FOLD: 2, KO: 3, HOMOK: 4, HOMOKKO: 5, HO: 6, JEG: 7, SZEN: 8, REZ: 9, VAS: 10, ARANY: 11, TORZS: 12, LOMB: 13, FA: 14, MUNKAPAD: 15, KEMENCE: 16, ULLO: 17, UVEG: 18 };
  // Mit ad egy kibányászott csempe (tárgy-azonosító; 0 = semmit). Index = csempe-azonosító.
  const TILE_DROP = [0, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 0, 14, 15, 16, 17, 18];
  const RAD = Math.PI / 180;
  function mulberry32(a) {
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function generalVilag(magErtek) {
    const rng = mulberry32(magErtek), ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
    const SC = W / 400;
    const v = new Uint8Array(W * H), mh = new Int16Array(W), bm = new Uint8Array(W), rt = new Uint8Array(W);
    const p1 = ri(0, 359), p2 = ri(0, 359), p3 = ri(0, 359), a1 = ri(4, 8), a2 = ri(2, 4);
    const lb = ri(1, 2), rb = 3 - lb, bxl = ri(W * 0.15 | 0, W * 0.25 | 0), bxr = ri(W * 0.75 | 0, W * 0.85 | 0);
    for (let x = 0; x < W; x++) {
      const w = Math.min(1, Math.abs(x - CX) / 35);              // a kezdőpont körül lapos
      mh[x] = Math.floor(100 + w * (a1 * Math.sin((x * 3 + p1) * RAD) + a2 * Math.sin((x * 8 + p2) * RAD) + 1.5 * Math.sin((x * 19 + p3) * RAD)));
      bm[x] = x < bxl ? lb : (x > bxr ? rb : 0);                  // 0 erdő, 1 sivatag, 2 havas
      rt[x] = Math.floor(4 + 1.5 * Math.sin((x * 11 + p3) * RAD));
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const h = mh[x], d = h - y; let t = T.KO;
      if (y > h) t = T.LEVEGO;
      else if (bm[x] === 0) { if (d === 0) t = T.FU; else if (d <= rt[x]) t = T.FOLD; }
      else if (bm[x] === 1) { if (d < rt[x] + 11) t = T.HOMOKKO; if (d < rt[x] + 7) t = T.HOMOK; }
      else { if (d === 0) t = T.HO; else if (d <= rt[x]) t = T.JEG; }
      v[y * W + x] = t;
    }
    function barlang(x, y, hossz, bejarat) {
      let wx = x, wy = y, ang = ri(0, 359);
      if (bejarat) ang = 270 + (ri(0, 1) * 2 - 1) * ri(35, 65);
      for (let i = 0; i < hossz; i++) {
        wx += Math.cos(ang * RAD); wy += Math.sin(ang * RAD); ang += ri(-25, 25) * (1 - bejarat * 0.5);
        if (wx < 4) { wx = 4; ang = ri(-40, 40); }
        if (wx > W - 5) { wx = W - 5; ang = ri(140, 220); }
        if (wy < 8) { wy = 8; ang = ri(20, 160); }
        if (!bejarat && wy > mh[Math.round(wx)] - 8) ang = ri(200, 340);
        const rr = ri(1, 2);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy >= rr * rr + 1) continue;
          const qx = Math.round(wx) + dx, qy = Math.round(wy) + dy;
          if (qx >= 0 && qx < W && qy > 2 && qy < H && (bejarat || qy < mh[qx] - 3)) v[qy * W + qx] = 0;
        }
      }
    }
    function ureg(x, y, r) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy >= r * r + ri(-2, r)) continue;
        const qx = x + dx, qy = y + dy;
        if (qx >= 0 && qx < W && qy > 2 && qy < H && qy < mh[qx] - 3) v[qy * W + qx] = 0;
      }
    }
    for (let n = 0; n < (22 * SC | 0); n++) { const x = ri(10, W - 11); barlang(x, mh[x] - ri(12, 70), ri(40, 110), 0); }
    for (let n = 0; n < (6 * SC | 0); n++) { let x = ri(10, W - 11); if (x > CX - 20 && x < CX + 20) x += 50; barlang(x, mh[x], ri(50, 100), 1); }
    for (let n = 0; n < (28 * SC | 0); n++) { const x = ri(10, W - 11); ureg(x, mh[x] - ri(20, 75), ri(3, 5)); }
    function erc(tip, db, dmin, dmax, meret) {
      for (let n = 0; n < db; n++) {
        let ox = ri(0, W - 1), oy = Math.max(4, mh[ox] - ri(dmin, dmax));
        for (let k = ri(2, meret); k > 0; k--) {
          if (ox >= 0 && ox < W && oy > 2 && oy < H && v[oy * W + ox] === T.KO) v[oy * W + ox] = tip;
          ox += ri(-1, 1); oy += ri(-1, 1);
        }
      }
    }
    erc(T.SZEN, 170 * SC | 0, 8, 80, 7); erc(T.REZ, 110 * SC | 0, 12, 70, 6);
    erc(T.VAS, 70 * SC | 0, 30, 100, 5); erc(T.ARANY, 40 * SC | 0, 55, 100, 4);
    // a kezdőpont körül a felszín mindig ép marad: a barlangbejáratok itt nem nyithatnak lyukat
    for (let x = CX - 10; x <= CX + 10; x++) {
      const h = mh[x];
      for (let y = Math.max(3, h - 10); y <= h; y++) {
        const d = h - y; let t = T.KO;
        if (bm[x] === 0) { if (d === 0) t = T.FU; else if (d <= rt[x]) t = T.FOLD; }
        else if (bm[x] === 1) { if (d < rt[x] + 11) t = T.HOMOKKO; if (d < rt[x] + 7) t = T.HOMOK; }
        else { if (d === 0) t = T.HO; else if (d <= rt[x]) t = T.JEG; }
        v[y * W + x] = t;
      }
    }
    let utolso = -10;
    for (let x = 4; x < W - 4; x++) {
      if (bm[x] !== 0 || x - utolso <= 4 || (x >= CX - 2 && x <= CX + 2) || ri(1, 100) >= 24 || v[mh[x] * W + x] !== T.FU) continue;
      utolso = x; const hh = mh[x], th = ri(4, 7);
      for (let k = 1; k <= th; k++) if (v[(hh + k) * W + x] === 0) v[(hh + k) * W + x] = T.TORZS;
      for (let dy = -1; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) > 1 && (dy === -1 || dy === 2)) continue;
        const qx = x + dx, qy = hh + th + dy;
        if (qx >= 0 && qx < W && qy > 2 && qy < H && v[qy * W + qx] === 0) v[qy * W + qx] = T.LOMB;
      }
    }
    return { v, mh, bm };
  }
  // Szilárd csempék (a játékos és az ellenfelek nem mehetnek át rajtuk): 1-11, 14 (fa), 18 (üveg)
  const SZILARD = new Uint8Array(32); [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 18].forEach(i => { SZILARD[i] = 1; });
  const api = { W, H, CX, T, TILE_DROP, SZILARD, mulberry32, generalVilag };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else gyoker.VILAGGEN = api;
})(typeof window !== 'undefined' ? window : globalThis);
