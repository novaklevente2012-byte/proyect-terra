/* =====================================================================
   KÖZÖS TÖBBJÁTÉKOS SZERVER – proyect-terra 0.7-alfa (20 000 000 csempés világ, PvP)
   Indítás (a server mappában):   npm install   majd   node server.js
   A szerver kiszolgálja a játékot is:  http://localhost:8080
   Egy szerver, mindenki ugyanazon a világon; a világ és a játékosok (leltár, hely, élet) megmaradnak.

   Beállítások (környezeti változók):
     PORT=8080            a szerver portja
     MAG=12345            a világ magja (csak ha még nincs mentés)
     VILAG_FAJL=...       a helyi mentés fájlja (alap: vilag-mentes.json a szerver mappájában)
     GITHUB_TOKEN=...     GitHub token (csak a "gist" jogosultság kell) } ha mindkettő meg van adva,
     GIST_ID=...          egy (titkos) Gist azonosítója                 } a mentés a Gistbe is felkerül:
                          így az ingyenes tárhelyek újraindítása után sem vész el a világ.
   ===================================================================== */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { WebSocketServer } = require('ws');
if (process.env.VILAG_W && process.env.VILAG_H) globalThis.__PT_MERET__ = { W: Number(process.env.VILAG_W), H: Number(process.env.VILAG_H) };   // csak teszteléshez: kisebb világ
const G = require('./vilaggen.js'), HC = require('./harc.js');
const { W, H, TILE_DROP, SZILARD, GEN_VERZIO } = G;

const PORT = Number(process.env.PORT) || 8080;
const FAJL = process.env.VILAG_FAJL || path.join(__dirname, 'vilag-mentes.json');
const API = (process.env.GITHUB_API || 'https://api.github.com').replace(/\/$/, '');
const TOKEN = process.env.GITHUB_TOKEN || '', GIST = process.env.GIST_ID || '', GIST_FAJL = 'proyect-terra-vilag.json';
const CS = 32, ELERES = 7 * CS;
const MENT_MP = Number(process.env.MENTES_MP) || 60, GIST_MP = Number(process.env.GIST_MENTES_MP) || 180;

// ---------- a világ és a játékosok mentése / betöltése ----------
// A világ a magból újra előállítható, ezért a mentés csak a mag + a játékosok által végzett módosítások (szerk) + a játékosok adatai.
let vilag, magassag, biomok, mag, alapGz = null, valtozott = false, utolsoGist = 0, gistRendben = false;   // gistRendben: a Gist elérhető volt induláskor, ezért biztonságos írni
const szerk = new Map();                                   // csempe-index -> új csempe-azonosító
const jatekosAdat = {};                                    // név -> { kulcs, leltar, felszereles, x, y, hp, ido }
const gz = b => zlib.gzipSync(Buffer.from(b.buffer, b.byteOffset, b.byteLength)).toString('base64');
const ungz = s => zlib.gunzipSync(Buffer.from(s, 'base64'));
function szerkBuffer() {                                   // [n: u32][idx: u32 x n][id: u8 x n]
  const n = szerk.size, b = Buffer.alloc(4 + n * 5); b.writeUInt32LE(n, 0); let i = 0;
  for (const [idx, id] of szerk) { b.writeUInt32LE(idx, 4 + i * 4); b[4 + n * 4 + i] = id; i++; }
  return b;
}
function szerkVisszatolt(buf) { const n = buf.readUInt32LE(0); for (let i = 0; i < n; i++) { const idx = buf.readUInt32LE(4 + i * 4), id = buf[4 + n * 4 + i]; if (idx < vilag.length) { vilag[idx] = id; szerk.set(idx, id); } } }
function pillanatkep() { return JSON.stringify({ v: 2, gen: GEN_VERZIO, w: W, h: H, mag, szerk: zlib.gzipSync(szerkBuffer()).toString('base64'), jatekosok: jatekosAdat }); }
function alapotLetrehoz(magErtek) {                        // a világ előállítása a magból + a letöltés-gyorsítótár
  const t0 = Date.now(); mag = magErtek; const g = G.generalVilag(mag); vilag = g.v; magassag = g.mh; biomok = g.bm;
  const be = Buffer.alloc(W * H + W * 2 + W); Buffer.from(vilag.buffer, vilag.byteOffset, vilag.length).copy(be, 0);
  for (let i = 0; i < W; i++) be.writeInt16LE(magassag[i], W * H + i * 2);
  Buffer.from(biomok.buffer, biomok.byteOffset, biomok.length).copy(be, W * H + W * 2);
  alapGz = Buffer.concat([Buffer.from('BASE'), zlib.gzipSync(be, { level: 6 })]);      // a belépő játékosok ezt töltik le (módosítások nélkül)
  console.log('Világ előállítva a magból (' + mag + '): ' + (W * H).toLocaleString('hu-HU') + ' csempe, ' + (Date.now() - t0) + ' ms, letöltési csomag ' + Math.round(alapGz.length / 1024) + ' KB');
}
function visszaallit(szoveg) {
  const o = JSON.parse(szoveg); if (!o || typeof o !== 'object') throw new Error('ismeretlen formátum');
  if (o.v === 1) {                                          // régi (kis világú) mentés: a játékosok készlete megmarad, a világ újra készül
    for (const k of Object.keys(jatekosAdat)) delete jatekosAdat[k];
    for (const [n, a] of Object.entries(o.jatekosok || {})) jatekosAdat[n] = Object.assign({}, a, { x: null, y: null, hp: 100 });
    const e = new Error('RÉGI'); e.regi = true; throw e;
  }
  if (o.v !== 2) throw new Error('ismeretlen formátum');
  if (o.w !== W || o.h !== H) throw new Error('a mentett világ mérete más (' + o.w + 'x' + o.h + ')');
  if (o.gen !== GEN_VERZIO) console.warn('Figyelem: a mentés világgenerátor-verziója (' + o.gen + ') más, mint a mostani (' + GEN_VERZIO + ').');
  for (const k of Object.keys(jatekosAdat)) delete jatekosAdat[k]; Object.assign(jatekosAdat, o.jatekosok || {});
  alapotLetrehoz(o.mag); szerk.clear(); szerkVisszatolt(zlib.gunzipSync(Buffer.from(o.szerk, 'base64')));
}
async function gistBetolt() {
  const r = await fetch(API + '/gists/' + GIST, { headers: { Authorization: 'Bearer ' + TOKEN, 'User-Agent': 'proyect-terra-szerver', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('Gist HTTP ' + r.status);
  const j = await r.json(), f = j.files && j.files[GIST_FAJL]; if (!f) return null;
  if (f.truncated && f.raw_url) { const rr = await fetch(f.raw_url, { headers: { 'User-Agent': 'proyect-terra-szerver' } }); return await rr.text(); }
  return f.content;
}
async function gistMent(szoveg) {
  const r = await fetch(API + '/gists/' + GIST, { method: 'PATCH', headers: { Authorization: 'Bearer ' + TOKEN, 'User-Agent': 'proyect-terra-szerver', Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: { [GIST_FAJL]: { content: szoveg } } }) });
  if (!r.ok) throw new Error('Gist HTTP ' + r.status);
}
async function gistProba() {                      // néhány próbálkozás: ha a Gist nem érhető el, nem szabad felülírni
  for (let i = 0; i < 4; i++) {
    try { return { ok: true, s: await gistBetolt() }; }
    catch (e) { console.error('A Gist betöltése nem sikerült (' + (i + 1) + '/4):', e.message); await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
  return { ok: false };
}
async function betolt() {
  if (TOKEN && GIST) {
    const r = await gistProba();
    if (r.ok) {
      if (r.s && r.s.includes('"v"') && r.s.trim().startsWith('{')) {
        try { visszaallit(r.s); gistRendben = true; console.log('Világ betöltve a GitHub Gistből (mag ' + mag + ', ' + szerk.size + ' módosítás, ' + Object.keys(jatekosAdat).length + ' mentett játékos)'); return; }
        catch (e) {
          if (e.regi) { gistRendben = true; console.log('A Gist régi (kis világú) mentést tartalmaz: új, nagy világ jön létre, a játékosok leltára megmarad.'); }
          else console.error('A Gist tartalma hibás (' + e.message + ') – a Gist-mentés ki van kapcsolva, hogy ne írjuk felül.');
        }
      } else { gistRendben = true; console.log('A Gist még üres.'); }
    } else console.error('A Gist nem érhető el – ebben a futásban a Gist-mentés ki van kapcsolva, hogy ne írjuk felül a meglévő mentést.');
  }
  if (!vilag) {
    try { visszaallit(fs.readFileSync(FAJL, 'utf8')); console.log('Világ betöltve:', FAJL, '(mag ' + mag + ', ' + szerk.size + ' módosítás)'); return; } catch (e) { if (e.code !== 'ENOENT' && !e.regi) console.error('A helyi mentés nem olvasható:', e.message); }
  }
  if (!vilag) { alapotLetrehoz(process.env.MAG ? Number(process.env.MAG) : Math.floor(Math.random() * 4e9)); valtozott = true; console.log('Új világ létrehozva, mag:', mag); }
}
async function mentes(kenyszer) {
  if (!valtozott && !kenyszer) return;
  const szoveg = pillanatkep(); valtozott = false;
  try { fs.writeFileSync(FAJL + '.tmp', szoveg); fs.renameSync(FAJL + '.tmp', FAJL); } catch (e) { console.error('Helyi mentés hiba:', e.message); valtozott = true; }
  if (TOKEN && GIST && gistRendben && (kenyszer || Date.now() - utolsoGist > GIST_MP * 1000)) {
    try { await gistMent(szoveg); utolsoGist = Date.now(); console.log('Mentve a GitHub Gistbe (' + Math.round(szoveg.length / 1024) + ' KB)'); } catch (e) { console.error('Gist mentés hiba:', e.message); valtozott = true; }
  }
}

// ---------- HTTP: a játék kiszolgálása, állapot ----------
const HTML_JELOLTEK = [path.join(__dirname, '..', 'index.html'), path.join(__dirname, 'index.html')];
const HTML = HTML_JELOLTEK.find(f => fs.existsSync(f)) || HTML_JELOLTEK[0];
const server = http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  if (req.url === '/' || req.url.startsWith('/?') || req.url === '/index.html') {
    fs.readFile(HTML, (err, data) => {
      if (err) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Hiányzik az index.html (a szerver mappa mellől vagy a repó gyökeréből).'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(data);
    });
  } else if (req.url === '/allapot' || req.url === '/health') {
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors)); res.end(JSON.stringify({ ok: true, jatekosok: jatekosok.size, nevek: [...jatekosok.values()].map(p => p.nev) }));
  } else { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Nincs ilyen oldal.'); }
});
const wss = new WebSocketServer({ server, maxPayload: 16384 });

// ---------- játékosok, eldobott tárgyak, ellenfelek ----------
const jatekosok = new Map();          // ws -> { id, nev, x, y, hp, halott, ... }
const dobottak = new Map();           // sid -> { sid, id, n, x, y, vx, vy, ido }
const ellensegek = [];
let kovJatekosId = 1, kovDobottId = 1, kovEllenId = 1, szimSzam = 0;
const kuld = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const mindenkinek = (o, kiveve) => { const s = JSON.stringify(o); for (const ws of jatekosok.keys()) if (ws !== kiveve && ws.readyState === 1) ws.send(s); };
const egesz = v => Number.isInteger(v);
const szam = v => (typeof v === 'number' && isFinite(v)) ? v : 0;
const r1 = v => Math.round(v * 10) / 10;

function dobottLetrehoz(id, n, x, y, vx, vy, keses) {
  if (dobottak.size > 400) { const elso = dobottak.keys().next().value; dobottak.delete(elso); mindenkinek({ t: 'eltunt', sid: elso }); }
  const d = { sid: kovDobottId++, id, n, x, y, vx, vy, keses, ido: Date.now() };
  dobottak.set(d.sid, d);
  mindenkinek({ t: 'dobott', sid: d.sid, id, n, x, y, vx, vy, keses });
}
function jatekoslista() { return [...jatekosok.values()].map(p => ({ id: p.id, nev: p.nev })); }
function leltarJo(l) {
  if (!Array.isArray(l) || l.length !== 40) return false;
  return l.every(s => s === null || (s && egesz(s.id) && egesz(s.n) && s.id > 0 && s.id < 1000 && s.n > 0 && s.n < 1000));
}
function felszerelesJo(f) {
  return f && typeof f === 'object' && ['fej', 'test', 'lab', 'kieg'].every(k => f[k] === null || f[k] === undefined || (egesz(f[k].id) && f[k].id > 0 && f[k].id < 1000 && f[k].n === 1));
}
function mentJatekos(p) {
  const a = jatekosAdat[p.nev]; if (!a) return;
  a.x = r1(p.x); a.y = r1(p.y); a.hp = p.halott || p.hp <= 0 ? 100 : Math.max(1, Math.round(p.hp)); a.ido = Date.now(); valtozott = true;
}

// --- ellenfelek szimulációja (60 lépés/mp)
const szilardF = (tx, ty) => (tx < 0 || tx >= W || ty < 0) ? true : (ty >= H ? false : SZILARD[vilag[ty * W + tx]] === 1);
const harcCtx = { W, H, szilard: szilardF, get magassag() { return magassag; }, biom: tx => biomok[tx], jatekosok: [], rng: Math.random, kovId: () => kovEllenId++, max: 12 };
function szimLepes() {
  szimSzam++;
  if (jatekosok.size === 0) { if (ellensegek.length) ellensegek.length = 0; return; }
  harcCtx.jatekosok = [...jatekosok.values()].map(p => ({ x: p.x, y: p.y, halott: p.halott, id: p.id }));
  if (szimSzam % 90 === 0) { const n = HC.spawnKiserlet(harcCtx, ellensegek); if (n) ellensegek.push(n); }
  for (let i = ellensegek.length - 1; i >= 0; i--) {
    const e = ellensegek[i]; HC.lep(e, harcCtx);
    if (HC.kellEltavolit(e, harcCtx)) { ellensegek.splice(i, 1); continue; }
    for (const [ws, p] of jatekosok) {
      if (p.halott || !HC.utkozik(e, p.x, p.y)) continue;
      const cd = e.sebCd[p.id]; if (cd !== undefined && e.kor - cd < 45) continue;
      e.sebCd[p.id] = e.kor; kuld(ws, { t: 'seb', dmg: HC.TIPUS[e.t].dmg, kx: Math.sign(p.x - e.x) || 1 });
    }
  }
  if (szimSzam % 3 === 0) mindenkinek({ t: 'ell', l: ellensegek.map(e => [e.id, e.t, Math.round(e.x), Math.round(e.y), r1(e.vx), r1(e.vy), e.hp, e.nez, e.anim, e.v, e.hurt]) });
}
let szimUtolso = Date.now(), szimAcc = 0;
const szimIdozito = setInterval(() => { const most = Date.now(); szimAcc += Math.min(most - szimUtolso, 250); szimUtolso = most; while (szimAcc >= 1000 / 60) { szimAcc -= 1000 / 60; szimLepes(); } }, 8);

function csatlakozasKezel(ws) {
  const p = { id: kovJatekosId++, nev: '', x: 0, y: 0, hp: 100, halott: false, uzenetek: 0, utolsoMp: 0 };
  let belepett = false;
  ws.on('message', (adat, binaris) => {
    if (binaris) return;
    const most = Date.now(); if (most - p.utolsoMp > 1000) { p.utolsoMp = most; p.uzenetek = 0; } if (++p.uzenetek > 150) return;
    let m; try { m = JSON.parse(adat.toString()); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (!belepett) {
      if (m.t !== 'hello') return;
      const nev = String(m.nev || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || ('Játékos' + p.id);
      const kulcs = String(m.kulcs || '').slice(0, 64);
      const a = jatekosAdat[nev];
      if ([...jatekosok.values()].some(q => q.nev.toLowerCase() === nev.toLowerCase())) { kuld(ws, { t: 'hiba', msg: 'Ez a név éppen használatban van. Válassz másikat.' }); ws.close(); return; }
      if (a && a.kulcs && a.kulcs !== kulcs) { kuld(ws, { t: 'hiba', msg: 'Ez a név már foglalt egy másik játékosnál (más böngészőből vagy gépről csatlakozott).' }); ws.close(); return; }
      if (!a && Object.keys(jatekosAdat).length >= 500) { kuld(ws, { t: 'hiba', msg: 'A szerver játékos-tárhelye megtelt.' }); ws.close(); return; }
      p.nev = nev; belepett = true;
      const kezdoX = (W >> 1) * CS + 16, kezdoY = (magassag[W >> 1] + 1) * CS;
      if (a && (typeof a.x !== 'number' || typeof a.y !== 'number')) { a.x = kezdoX; a.y = kezdoY; }
      if (!a) { jatekosAdat[nev] = { kulcs, leltar: null, felszereles: null, x: kezdoX, y: kezdoY, hp: 100, ido: Date.now() }; valtozott = true; }
      const mentett = jatekosAdat[nev]; p.x = mentett.x; p.y = mentett.y; p.hp = mentett.hp;
      jatekosok.set(ws, p);
      kuld(ws, { t: 'udv', id: p.id, mag, W, H, kezdoX, kezdoY, jatekosok: jatekoslista(),
        mentett: mentett.leltar ? { leltar: mentett.leltar, felszereles: mentett.felszereles, x: mentett.x, y: mentett.y, hp: mentett.hp } : null,
        dobottak: [...dobottak.values()].map(d => ({ sid: d.sid, id: d.id, n: d.n, x: d.x, y: d.y, vx: d.vx, vy: d.vy, keses: 0 })) });
      ws.send(alapGz);                                                                                  // 1. a tömörített alapvilág (mindenkinek ugyanaz, egyszer készül)
      ws.send(Buffer.concat([Buffer.from('EDIT'), zlib.gzipSync(szerkBuffer())]));                      // 2. a játékosok eddigi módosításai
      mindenkinek({ t: 'belepett', id: p.id, nev: p.nev }, ws);
      mindenkinek({ t: 'chat', nev: '*', msg: p.nev + (a ? ' visszatért.' : ' csatlakozott.') });
      console.log(p.nev + (a ? ' visszatért' : ' csatlakozott') + ' (' + jatekosok.size + ' játékos)');
      return;
    }
    switch (m.t) {
      case 'poz':
        p.x = szam(m.x); p.y = szam(m.y); p.hp = szam(m.hp); p.halott = p.hp <= 0;
        mindenkinek({ t: 'poz', id: p.id, x: p.x, y: p.y, vx: szam(m.vx), vy: szam(m.vy), nez: m.nez < 0 ? -1 : 1, foldon: !!m.foldon, anim: szam(m.anim) | 0, swing: szam(m.swing) | 0, kez: egesz(m.kez) ? m.kez : 0, hp: p.hp, mhp: szam(m.mhp) || 100 }, ws);
        break;
      case 'ment':
        if (typeof m.hp === 'number' && isFinite(m.hp)) { p.hp = m.hp; p.halott = p.hp <= 0; }
        if (leltarJo(m.leltar) && felszerelesJo(m.felszereles)) { const a = jatekosAdat[p.nev]; a.leltar = m.leltar; a.felszereles = { fej: m.felszereles.fej || null, test: m.felszereles.test || null, lab: m.felszereles.lab || null, kieg: m.felszereles.kieg || null }; mentJatekos(p); }
        break;
      case 'tile': {
        const tx = m.tx, ty = m.ty, id = m.id;
        if (!egesz(tx) || !egesz(ty) || !egesz(id) || tx < 0 || tx >= W || ty < 3 || ty >= H || id < 0 || id >= TILE_DROP.length) return;
        const regi = vilag[ty * W + tx];
        const jo = id !== regi && (id === 0 ? regi !== 0 : regi === 0) &&
                   Math.abs(tx * CS + 16 - p.x) < ELERES + 32 && Math.abs(ty * CS + 16 - (p.y + 31)) < ELERES + 32;
        if (!jo) { kuld(ws, { t: 'tile', tx, ty, id: regi }); return; }
        vilag[ty * W + tx] = id; szerk.set(ty * W + tx, id); valtozott = true;
        mindenkinek({ t: 'tile', tx, ty, id }, ws);
        if (id === 0 && TILE_DROP[regi]) dobottLetrehoz(TILE_DROP[regi], 1, tx * CS + 16, ty * CS + 16, Math.round((Math.random() * 2 - 1) * 100) / 100, 2.5, 15);
        break;
      }
      case 'dobas':
        if (!egesz(m.id) || !egesz(m.n) || m.n < 1 || m.n > 999 || m.id < 1 || m.id > 999) return;
        dobottLetrehoz(m.id, m.n, szam(m.x), szam(m.y), szam(m.vx), szam(m.vy), 60);
        break;
      case 'felvesz': {
        const d = dobottak.get(m.sid); if (!d) return;
        dobottak.delete(d.sid);
        kuld(ws, { t: 'kapott', id: d.id, n: d.n });
        mindenkinek({ t: 'eltunt', sid: d.sid });
        break;
      }
      case 'tamad': {                                   // a játékos eltalált egy ellenfelet
        const e = ellensegek.find(x => x.id === m.id);
        if (!e || !egesz(m.dmg) || m.dmg < 1 || m.dmg > 90) return;
        if (Math.abs(e.x - p.x) > 460 || Math.abs(e.y - p.y) > 460) return;
        let kx = Math.max(-1.6, Math.min(1.6, szam(m.kx))); if (!kx) kx = 1;
        const t = HC.TIPUS[e.t];
        mindenkinek({ t: 'talalat', id: e.id, dmg: m.dmg, x: Math.round(e.x), y: Math.round(e.y + t.h), krit: !!m.krit });
        if (HC.sebez(e, m.dmg, kx)) {
          ellensegek.splice(ellensegek.indexOf(e), 1);
          for (const [id, n] of HC.zsakmany(e, Math.random)) dobottLetrehoz(id, n, e.x, e.y + 20, Math.round((Math.random() - 0.5) * 300) / 100, 3, 15);
          mindenkinek({ t: 'ellhalal', id: e.id });
        }
        break;
      }
      case 'pvp': {                                     // játékos támad játékost (a PvP mindig aktív)
        let cel = null, celWs = null; for (const [w2, q] of jatekosok) if (q.id === m.id) { cel = q; celWs = w2; }
        if (!cel || cel === p || p.halott || cel.halott) return;
        if (!egesz(m.dmg) || m.dmg < 1 || m.dmg > 90) return;
        if (Math.abs(cel.x - p.x) > 640 || Math.abs(cel.y - p.y) > 640) return;
        const mp = Math.floor(Date.now() / 1000); if (p.pvpMp !== mp) { p.pvpMp = mp; p.pvpSzam = 0; } if (++p.pvpSzam > 8) return;
        kuld(celWs, { t: 'seb', dmg: m.dmg, kx: m.kx < 0 ? -1 : 1, tamado: p.nev, pvp: true });
        mindenkinek({ t: 'talalat', id: -1, dmg: m.dmg, x: Math.round(cel.x), y: Math.round(cel.y + 70), krit: !!m.krit });
        break;
      }
      case 'lov':
        mindenkinek({ t: 'lov', x: szam(m.x), y: szam(m.y), vx: szam(m.vx), vy: szam(m.vy) }, ws);
        break;
      case 'meghalt': {
        p.halott = true; p.hp = 0; const ki = [...jatekosok.values()].find(q => q.nev === m.tamado && q !== p);
        mindenkinek({ t: 'chat', nev: '*', msg: ki ? p.nev + ' elesett: ' + ki.nev + ' legyőzte.' : p.nev + ' meghalt.' });
        break;
      }
        break;
      case 'chat': {
        const msg = String(m.msg || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120); if (!msg) return;
        mindenkinek({ t: 'chat', nev: p.nev, msg }); console.log('[chat] ' + p.nev + ': ' + msg);
        break;
      }
    }
  });
  ws.on('close', () => {
    if (!belepett) return;
    mentJatekos(p); jatekosok.delete(ws);
    mindenkinek({ t: 'kilepett', id: p.id }); mindenkinek({ t: 'chat', nev: '*', msg: p.nev + ' kilépett.' });
    console.log(p.nev + ' kilépett (' + jatekosok.size + ' játékos)');
  });
  ws.on('error', () => {});
}
wss.on('connection', csatlakozasKezel);
setInterval(() => { const most = Date.now(); for (const d of [...dobottak.values()]) if (most - d.ido > 300000) { dobottak.delete(d.sid); mindenkinek({ t: 'eltunt', sid: d.sid }); } }, 10000);
setInterval(() => { for (const p of jatekosok.values()) mentJatekos(p); }, 30000);
setInterval(() => { mentes(false); }, MENT_MP * 1000);
let leall = false;
async function leallit() {
  if (leall) return; leall = true; clearInterval(szimIdozito);
  for (const p of jatekosok.values()) mentJatekos(p);
  try { await Promise.race([mentes(true), new Promise(r => setTimeout(r, 8000))]); } catch (e) { console.error(e); }
  process.exit(0);
}
process.on('SIGINT', leallit); process.on('SIGTERM', leallit);
betolt().then(() => {
  server.listen(PORT, () => console.log('Szerver fut: http://localhost:' + PORT + '  (a hálózaton: http://<a-géped-IP-címe>:' + PORT + ')'));
});
module.exports = { server, wss };
