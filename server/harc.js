/* =====================================================================
   ELLENFELEK ÉS HARC – közös kód (a böngészős játék és a szerver is ezt használja)
   Koordináták: x = közép, y = talp (felfelé nő), képpontban. 1 csempe = 32 képpont.
   ===================================================================== */
(function (gyoker) {
  'use strict';
  const CS = 32;
  // hp = élet, dmg = sebzés érintésre, w/h = ütközési doboz, ellenallas = lökés-ellenállás (0..1)
  const TIPUS = {
    1: { nev: 'Nyálka', hp: 14, dmg: 8, w: 28, h: 22, ellenallas: 0.1 },
    2: { nev: 'Zombi', hp: 40, dmg: 14, w: 22, h: 56, ellenallas: 0.3 },
    3: { nev: 'Denevér', hp: 10, dmg: 10, w: 24, h: 14, ellenallas: 0 },
  };
  function uj(tip, x, y, id, varians) {
    return { id, t: tip, x, y, vx: 0, vy: 0, hp: TIPUS[tip].hp, nez: 1, foldon: false, blokk: false, anim: 0, ido: 30, hurt: 0, kor: 0, v: varians || 0, sebCd: {} };
  }
  function dobozUtkozik(c, x, y, w, h) {
    const x0 = Math.floor((x - w / 2) / CS), x1 = Math.floor((x + w / 2 - 0.001) / CS), y0 = Math.floor(y / CS), y1 = Math.floor((y + h - 0.001) / CS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (c.szilard(tx, ty)) return true;
    return false;
  }
  function mozgat(e, c) {
    const t = TIPUS[e.t], w = t.w, h = t.h;
    e.x += e.vx; e.blokk = false;
    if (dobozUtkozik(c, e.x, e.y, w, h)) {
      e.x -= e.vx; const s = Math.sign(e.vx);
      for (let k = 0, n = Math.ceil(Math.abs(e.vx)); k < n && !dobozUtkozik(c, e.x + s, e.y, w, h); k++) e.x += s;
      e.vx = 0; e.blokk = true;
    }
    e.y += e.vy; e.foldon = false;
    if (dobozUtkozik(c, e.x, e.y, w, h)) {
      e.y -= e.vy; const s = Math.sign(e.vy);
      for (let k = 0, n = Math.ceil(Math.abs(e.vy)); k < n && !dobozUtkozik(c, e.x, e.y + s, w, h); k++) e.y += s;
      if (e.vy < 0) e.foldon = true; e.vy = 0;
    }
  }
  function legkozelebbi(jatekosok, x, y) {
    let b = null, bd = Infinity;
    for (const p of jatekosok) { if (p.halott) continue; const dx = p.x - x, dy = p.y + 31 - y, d = Math.hypot(dx, dy); if (d < bd) { bd = d; b = { x: p.x, y: p.y + 31, dx, dy, tav: d }; } }
    return b;
  }
  function lep(e, c) {
    e.kor++; if (e.hurt > 0) e.hurt--;
    const cel = legkozelebbi(c.jatekosok, e.x, e.y + TIPUS[e.t].h / 2);
    if (e.t === 1) {                                              // nyálka: ugrál a játékos felé
      if (e.foldon) {
        e.vx *= 0.7; if (Math.abs(e.vx) < 0.2) e.vx = 0;
        if (--e.ido <= 0 && cel && cel.tav < 1100) {
          const d = Math.sign(cel.dx) || 1; e.nez = d; e.vx = d * (2.4 + c.rng() * 1.2); e.vy = 8 + c.rng() * 2.5; e.foldon = false; e.ido = 45 + Math.floor(c.rng() * 50);
        } else if (e.ido <= 0) e.ido = 30;
      }
      e.vy = Math.max(e.vy - 0.5, -16);
    } else if (e.t === 2) {                                       // zombi: közeledik, átugorja az akadályokat
      if (cel && cel.tav < 1000) { const d = Math.sign(cel.dx) || 1; e.nez = d; e.vx = Math.max(-1.5, Math.min(1.5, e.vx + d * 0.15)); } else e.vx *= 0.85;
      if (e.blokk && e.foldon) { e.vy = 8.5; e.foldon = false; }
      e.vy = Math.max(e.vy - 0.5, -16);
      if (e.foldon && Math.abs(e.vx) > 0.3) e.anim++;
    } else {                                                      // denevér: kerengve repül
      if (cel && cel.tav < 900) {
        const dx = cel.x - e.x, dy = cel.y + 40 - e.y, d = Math.hypot(dx, dy) || 1;
        e.vx += dx / d * 0.10 + Math.cos(e.kor * 0.11) * 0.06; e.vy += dy / d * 0.10 + Math.sin(e.kor * 0.17) * 0.06;
      } else { e.vx += (c.rng() - 0.5) * 0.1; e.vy += (c.rng() - 0.5) * 0.1; }
      const v = Math.hypot(e.vx, e.vy); if (v > 2.6) { e.vx *= 2.6 / v; e.vy *= 2.6 / v; }
      e.vx *= 0.99; e.vy *= 0.99; if (Math.abs(e.vx) > 0.2) e.nez = Math.sign(e.vx);
    }
    mozgat(e, c);
    if (e.x < 20) e.x = 20; if (e.x > c.W * CS - 20) e.x = c.W * CS - 20; if (e.y < 0) { e.y = 0; e.vy = 0; }
  }
  function sebez(e, dmg, kx) {                                    // igaz, ha az ellenfél meghalt
    e.hp -= dmg; e.hurt = 12;
    const k = 1 - TIPUS[e.t].ellenallas; e.vx = kx * 4.5 * k; e.vy = Math.max(e.vy, 3.5 * k); e.foldon = false;
    return e.hp <= 0;
  }
  function utkozik(e, px, py) {                                   // a játékos (24 x 62) és az ellenfél doboza
    const t = TIPUS[e.t];
    return px - 12 < e.x + t.w / 2 && px + 12 > e.x - t.w / 2 && py < e.y + t.h && py + 62 > e.y;
  }
  function spawnKiserlet(c, ellenek) {
    const ps = c.jatekosok.filter(p => !p.halott);
    if (!ps.length || ellenek.length >= (c.max || 12)) return null;
    const p = ps[Math.floor(c.rng() * ps.length)];
    let kozel = 0; for (const e of ellenek) if (Math.abs(e.x - p.x) < 1900 && Math.abs(e.y - p.y) < 1300) kozel++;
    if (kozel >= 5) return null;
    const ri = (a, b) => a + Math.floor(c.rng() * (b - a + 1));
    const ptx = Math.floor(p.x / CS), pty = Math.floor(p.y / CS);
    for (let k = 0; k < 14; k++) {
      const tx = ptx + (c.rng() < 0.5 ? -1 : 1) * ri(34, 48); if (tx < 6 || tx > c.W - 7) continue;     // a képernyőn kívül
      const h = c.magassag[tx];
      if (pty >= h - 22 && c.rng() < 0.55) {                       // felszín: nyálka
        const ty = h + 1;
        if (!c.szilard(tx, ty) && !c.szilard(tx, ty + 1) && c.szilard(tx, h)) return uj(1, tx * CS + 16, ty * CS, c.kovId(), c.biom(tx));
      } else {                                                     // föld alatt: denevér, zombi
        const ty = pty + ri(-16, 14); if (ty < 6 || ty > h - 7) continue;
        if (c.szilard(tx, ty) || c.szilard(tx, ty + 1) || c.szilard(tx, ty + 2)) continue;
        if (c.rng() < 0.4) return uj(3, tx * CS + 16, ty * CS + 4, c.kovId(), 0);
        if (c.szilard(tx, ty - 1)) return uj(2, tx * CS + 16, ty * CS, c.kovId(), 0);
      }
    }
    return null;
  }
  function kellEltavolit(e, c) {
    let min = Infinity; for (const p of c.jatekosok) min = Math.min(min, Math.hypot(p.x - e.x, p.y - e.y));
    return min > 4500 || (e.kor > 60 * 90 && min > 1900);
  }
  // Zsákmány: [[tárgy-azonosító, darab], ...]. 304 zselé, 305 gyógyital, 8 szén
  function zsakmany(e, rng) {
    const ri = (a, b) => a + Math.floor(rng() * (b - a + 1)), l = [];
    if (e.t === 1) l.push([304, ri(1, 3)]);
    else if (e.t === 2) { l.push([8, ri(1, 3)]); if (rng() < 0.1) l.push([305, 1]); }
    else if (rng() < 0.5) l.push([304, 1]);
    return l;
  }
  const api = { CS, TIPUS, uj, lep, sebez, utkozik, spawnKiserlet, kellEltavolit, zsakmany, mozgat };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else gyoker.HARC = api;
})(typeof window !== 'undefined' ? window : globalThis);
