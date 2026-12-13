/* =====================================================================
   TÖBBJÁTÉKOS SZERVER – Terraria-szerű játék 0.5
   Indítás (a server mappában):   npm install   majd   node server.js
   Ezután a böngészőben nyisd meg:  http://localhost:8080   (a barátaid: http://A-GÉPED-IP-CÍME:8080)
   A játékot GitHub Pages-ről is megnyithatod, ott a menüben a Csatlakozás szerverhez pontnál add meg a szerver címét.
   Beállítások (környezeti változók):  PORT=8080   MAG=12345 (a világ magja)   VILAG_FAJL=vilag.dat
   A világot a szerver 60 másodpercenként elmenti, leállításkor is (Ctrl+C).
   A szerver a világot és az eldobott tárgyakat kezeli; a mozgás és a leltár a játékosnál van
   (barátok közti játékra való, nem csalásbiztos).
   ===================================================================== */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const G = require('./vilaggen.js');
const { W, H, T, TILE_DROP } = G;

const PORT = Number(process.env.PORT) || 8080;
const FAJL = process.env.VILAG_FAJL || path.join(__dirname, 'vilag.dat');
const CS = 32, ELERES = 7 * CS;

// ---------- a világ betöltése / létrehozása / mentése ----------
let vilag, magassag, biomok, mag, valtozott = false;
function betolt() {
  try {
    const b = fs.readFileSync(FAJL);
    if (b.length === 4 + W * H + W * 2 + W) {
      mag = b.readUInt32LE(0);
      vilag = new Uint8Array(b.subarray(4, 4 + W * H)); magassag = new Int16Array(W);
      for (let i = 0; i < W; i++) magassag[i] = b.readInt16LE(4 + W * H + i * 2);
      biomok = new Uint8Array(b.subarray(4 + W * H + W * 2));
      console.log('Világ betöltve:', FAJL, '(mag ' + mag + ')'); return true;
    }
  } catch (e) { /* nincs mentés */ }
  return false;
}
function ujVilag() {
  mag = process.env.MAG ? Number(process.env.MAG) : Math.floor(Math.random() * 4e9);
  const g = G.generalVilag(mag); vilag = g.v; magassag = g.mh; biomok = g.bm; valtozott = true;
  console.log('Új világ létrehozva, mag:', mag);
}
function mentes() {
  if (!valtozott) return;
  const b = Buffer.alloc(4 + W * H + W * 2 + W);
  b.writeUInt32LE(mag >>> 0, 0); Buffer.from(vilag.buffer, vilag.byteOffset, vilag.length).copy(b, 4);
  for (let i = 0; i < W; i++) b.writeInt16LE(magassag[i], 4 + W * H + i * 2);
  Buffer.from(biomok.buffer, biomok.byteOffset, biomok.length).copy(b, 4 + W * H + W * 2);
  const tmp = FAJL + '.tmp'; fs.writeFileSync(tmp, b); fs.renameSync(tmp, FAJL); valtozott = false;
}
if (!betolt()) ujVilag();
const kezdoX = (W >> 1) * CS + 16, kezdoY = (magassag[W >> 1] + 1) * CS;

// ---------- HTTP: a játék kiszolgálása ----------
const HTML_JELOLTEK = [path.join(__dirname, '..', 'index.html'), path.join(__dirname, 'index.html')];   // a repó gyökerében vagy a szerver mellett
const HTML = HTML_JELOLTEK.find(f => fs.existsSync(f)) || HTML_JELOLTEK[0];
const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/?') || req.url === '/index.html') {
    fs.readFile(HTML, (err, data) => {
      if (err) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Hiányzik az index.html (a szerver mappa mellől vagy a repó gyökeréből).'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(data);
    });
  } else { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Nincs ilyen oldal.'); }
});
const wss = new WebSocketServer({ server, maxPayload: 8192 });

// ---------- játékosok, eldobott tárgyak ----------
const jatekosok = new Map();          // ws -> { id, nev, x, y, ... }
const dobottak = new Map();           // sid -> { sid, id, n, x, y, vx, vy, keses, ido }
let kovJatekosId = 1, kovDobottId = 1;
const kuld = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const mindenkinek = (o, kiveve) => { const s = JSON.stringify(o); for (const ws of jatekosok.keys()) if (ws !== kiveve && ws.readyState === 1) ws.send(s); };
const egesz = v => Number.isInteger(v);
const szam = v => (typeof v === 'number' && isFinite(v)) ? v : 0;

function dobottLetrehoz(id, n, x, y, vx, vy, keses) {
  if (dobottak.size > 400) { const elso = dobottak.keys().next().value; dobottak.delete(elso); mindenkinek({ t: 'eltunt', sid: elso }); }
  const d = { sid: kovDobottId++, id, n, x, y, vx, vy, keses, ido: Date.now() };
  dobottak.set(d.sid, d);
  mindenkinek({ t: 'dobott', sid: d.sid, id, n, x, y, vx, vy, keses });
}
function jatekoslista() { return [...jatekosok.values()].map(p => ({ id: p.id, nev: p.nev })); }

wss.on('connection', (ws) => {
  const p = { id: kovJatekosId++, nev: 'Játékos' + kovJatekosId, x: kezdoX, y: kezdoY, uzenetek: 0, utolsoMp: 0 };
  let belepett = false;
  ws.on('message', (adat, binaris) => {
    if (binaris) return;
    const most = Date.now(); if (most - p.utolsoMp > 1000) { p.utolsoMp = most; p.uzenetek = 0; } if (++p.uzenetek > 150) return;     // üzenetkorlát
    let m; try { m = JSON.parse(adat.toString()); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (!belepett) {
      if (m.t !== 'hello') return;
      p.nev = String(m.nev || p.nev).replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || p.nev; belepett = true;
      jatekosok.set(ws, p);
      kuld(ws, { t: 'udv', id: p.id, mag, W, H, kezdoX, kezdoY, jatekosok: jatekoslista(),
        dobottak: [...dobottak.values()].map(d => ({ sid: d.sid, id: d.id, n: d.n, x: d.x, y: d.y, vx: d.vx, vy: d.vy, keses: 0 })) });
      const b = Buffer.alloc(W * H + W * 2 + W);                       // a teljes világ egyetlen bináris üzenetben
      Buffer.from(vilag.buffer, vilag.byteOffset, vilag.length).copy(b, 0);
      for (let i = 0; i < W; i++) b.writeInt16LE(magassag[i], W * H + i * 2);
      Buffer.from(biomok.buffer, biomok.byteOffset, biomok.length).copy(b, W * H + W * 2);
      ws.send(b);
      mindenkinek({ t: 'belepett', id: p.id, nev: p.nev }, ws);
      mindenkinek({ t: 'chat', nev: '*', msg: p.nev + ' csatlakozott.' });
      console.log(p.nev + ' csatlakozott (' + jatekosok.size + ' játékos)');
      return;
    }
    switch (m.t) {
      case 'poz':
        p.x = szam(m.x); p.y = szam(m.y);
        mindenkinek({ t: 'poz', id: p.id, x: p.x, y: p.y, vx: szam(m.vx), vy: szam(m.vy), nez: m.nez < 0 ? -1 : 1, foldon: !!m.foldon, anim: szam(m.anim) | 0, swing: szam(m.swing) | 0, kez: egesz(m.kez) ? m.kez : 0 }, ws);
        break;
      case 'tile': {
        const tx = m.tx, ty = m.ty, id = m.id;
        if (!egesz(tx) || !egesz(ty) || !egesz(id) || tx < 0 || tx >= W || ty < 3 || ty >= H || id < 0 || id >= TILE_DROP.length) return;
        const regi = vilag[ty * W + tx];
        const jo = id !== regi && (id === 0 ? regi !== 0 : regi === 0) &&
                   Math.abs(tx * CS + 16 - p.x) < ELERES + 32 && Math.abs(ty * CS + 16 - (p.y + 31)) < ELERES + 32;
        if (!jo) { kuld(ws, { t: 'tile', tx, ty, id: regi }); return; }       // elutasítva: a kliens visszakapja a valódi állapotot
        vilag[ty * W + tx] = id; valtozott = true;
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
      case 'chat': {
        const msg = String(m.msg || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120); if (!msg) return;
        mindenkinek({ t: 'chat', nev: p.nev, msg }); console.log('[chat] ' + p.nev + ': ' + msg);
        break;
      }
    }
  });
  ws.on('close', () => {
    if (!belepett) return;
    jatekosok.delete(ws);
    mindenkinek({ t: 'kilepett', id: p.id }); mindenkinek({ t: 'chat', nev: '*', msg: p.nev + ' kilépett.' });
    console.log(p.nev + ' kilépett (' + jatekosok.size + ' játékos)');
  });
  ws.on('error', () => {});
});
setInterval(() => { const most = Date.now(); for (const d of [...dobottak.values()]) if (most - d.ido > 300000) { dobottak.delete(d.sid); mindenkinek({ t: 'eltunt', sid: d.sid }); } }, 10000);
setInterval(mentes, 60000);
function leallit() { try { mentes(); } catch (e) { console.error(e); } process.exit(0); }
process.on('SIGINT', leallit); process.on('SIGTERM', leallit);
server.listen(PORT, () => {
  console.log('Szerver fut: http://localhost:' + PORT + '  (a hálózaton: http://<a-géped-IP-címe>:' + PORT + ')');
});
module.exports = { server, wss, mentes, get vilag() { return vilag; } };
