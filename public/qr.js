// QR kod bez knihoven (ISO/IEC 18004): bajtovy rezim, uroven oprav M, verze 1 az 10 (do 213 bajtu).
// Pouziva se pro QR platbu; delsi text nez 213 bajtu se nezakoduje a funkce vrati null.
const QR_BLOKY = [null, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]],
  [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
const QR_ZAROVNANI = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

// pocitani v telese GF(256) s polynomem 0x11d
const QR_EXP = new Uint8Array(512), QR_LOG = new Uint8Array(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { QR_EXP[i] = x; QR_LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) QR_EXP[i] = QR_EXP[i - 255]; })();
const qrKrat = (a, b) => (a && b ? QR_EXP[QR_LOG[a] + QR_LOG[b]] : 0);

// opravne bajty Reed-Solomon pro jeden blok
function qrOpravy(data, pocet) {
  let gen = [1];
  for (let i = 0; i < pocet; i++) {
    const dalsi = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { dalsi[j] ^= g; dalsi[j + 1] ^= qrKrat(g, QR_EXP[i]); });
    gen = dalsi;
  }
  const zb = new Array(pocet).fill(0);
  for (const b of data) {
    const f = b ^ zb.shift();
    zb.push(0);
    for (let j = 0; j < pocet; j++) zb[j] ^= qrKrat(gen[j + 1], f);
  }
  return zb;
}

// datove a opravne bajty v poradi, v jakem se ukladaji do kodu
function qrBajty(bajty, verze) {
  const [oprav, skupiny] = QR_BLOKY[verze];
  const kapacita = skupiny.reduce((s, [n, d]) => s + n * d, 0);
  const bity = [];
  const pridej = (hodnota, delka) => { for (let i = delka - 1; i >= 0; i--) bity.push((hodnota >>> i) & 1); };
  pridej(4, 4); pridej(bajty.length, verze < 10 ? 8 : 16);
  for (const b of bajty) pridej(b, 8);
  pridej(0, Math.min(4, kapacita * 8 - bity.length));
  while (bity.length % 8) bity.push(0);
  const data = [];
  for (let i = 0; i < bity.length; i += 8) data.push(bity.slice(i, i + 8).reduce((s, b) => (s << 1) | b, 0));
  for (let i = 0; data.length < kapacita; i++) data.push(i % 2 ? 0x11 : 0xec);
  const bloky = [];
  let od = 0;
  for (const [n, d] of skupiny) for (let i = 0; i < n; i++) { const blok = data.slice(od, od + d); od += d; bloky.push({ data: blok, opravy: qrOpravy(blok, oprav) }); }
  const vystup = [];
  const nejdelsi = Math.max(...bloky.map((b) => b.data.length));
  for (let i = 0; i < nejdelsi; i++) for (const b of bloky) if (i < b.data.length) vystup.push(b.data[i]);
  for (let i = 0; i < oprav; i++) for (const b of bloky) vystup.push(b.opravy[i]);
  return vystup;
}

const QR_MASKY = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];

// trestne body podle normy: cim mene, tim lepe se kod cte
function qrTrest(m) {
  const n = m.length;
  let body = 0, tmavych = 0;
  const rada = (cti) => {
    for (let a = 0; a < n; a++) {
      let beh = 1;
      for (let b = 1; b <= n; b++) {
        if (b < n && cti(a, b) === cti(a, b - 1)) beh++;
        else { if (beh >= 5) body += beh - 2; beh = 1; }
      }
      for (let b = 0; b + 10 < n; b++) {
        const v = []; for (let k = 0; k < 11; k++) v.push(cti(a, b + k) ? 1 : 0);
        const s = v.join('');
        if (s === '10111010000' || s === '00001011101') body += 40;
      }
    }
  };
  rada((a, b) => m[a][b]); rada((a, b) => m[b][a]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) tmavych++;
    if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) body += 3;
  }
  return body + Math.floor(Math.abs((tmavych * 100) / (n * n) - 50) / 5) * 10;
}

// Vrati ctvercovou matici (true = tmavy bod), nebo null, kdyz se text do kodu nevejde.
function qrMatice(text) {
  const bajty = [...new TextEncoder().encode(String(text))];
  let verze = 0;
  for (let v = 1; v <= 10 && !verze; v++) {
    const kapacita = QR_BLOKY[v][1].reduce((s, [n, d]) => s + n * d, 0);
    if (bajty.length + (v < 10 ? 2 : 3) <= kapacita) verze = v;
  }
  if (!verze) return null;
  const n = 17 + 4 * verze;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const pevne = Array.from({ length: n }, () => new Array(n).fill(false));
  const bod = (x, y, tmavy) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = !!tmavy; pevne[y][x] = true; } };
  // tri rohove znacky s oddelovacem
  for (const [sx, sy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    bod(sx + dx, sy + dy, d !== 2 && d !== 4);
  }
  // zarovnavaci znacky (krome mist, kde jsou rohove)
  const z = QR_ZAROVNANI[verze];
  for (const sy of z) for (const sx of z) {
    if ((sx === 6 && sy === 6) || (sx === 6 && sy === n - 7) || (sx === n - 7 && sy === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) bod(sx + dx, sy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // casovaci linky
  for (let i = 8; i < n - 8; i++) { if (!pevne[6][i]) bod(i, 6, i % 2 === 0); if (!pevne[i][6]) bod(6, i, i % 2 === 0); }
  // udaj o formatu (uroven M a maska) na dvou mistech; nejdriv se jen vyhradi misto
  const format = (maska) => {
    let zb = maska;
    for (let i = 0; i < 10; i++) zb = (zb << 1) ^ ((zb >>> 9) * 0x537);
    const b = ((maska << 10) | zb) ^ 0x5412;
    const bit = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) bod(8, i, bit(i));
    bod(8, 7, bit(6)); bod(8, 8, bit(7)); bod(7, 8, bit(8));
    for (let i = 9; i < 15; i++) bod(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) bod(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) bod(8, n - 15 + i, bit(i));
    bod(8, n - 8, true);
  };
  format(0);
  if (verze >= 7) {
    let zb = verze;
    for (let i = 0; i < 12; i++) zb = (zb << 1) ^ ((zb >>> 11) * 0x1f25);
    const b = (verze << 12) | zb;
    for (let i = 0; i < 18; i++) { const tmavy = ((b >>> i) & 1) === 1, a = n - 11 + (i % 3), c = Math.floor(i / 3); bod(a, c, tmavy); bod(c, a, tmavy); }
  }
  // data cik-cak od praveho dolniho rohu
  const data = qrBajty(bajty, verze);
  let i = 0;
  for (let vpravo = n - 1; vpravo >= 1; vpravo -= 2) {
    if (vpravo === 6) vpravo = 5;
    for (let svisle = 0; svisle < n; svisle++) for (let j = 0; j < 2; j++) {
      const x = vpravo - j, nahoru = ((vpravo + 1) & 2) === 0, y = nahoru ? n - 1 - svisle : svisle;
      if (!pevne[y][x] && i < data.length * 8) { m[y][x] = ((data[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
  // maska s nejmensim poctem trestnych bodu
  const maskuj = (k) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!pevne[y][x] && QR_MASKY[k](x, y)) m[y][x] = !m[y][x]; };
  let nejlepsi = 0, nejmene = Infinity;
  for (let k = 0; k < 8; k++) {
    maskuj(k); format(k);
    const t = qrTrest(m);
    if (t < nejmene) { nejmene = t; nejlepsi = k; }
    maskuj(k);
  }
  maskuj(nejlepsi); format(nejlepsi);
  return m;
}

// Obrazek QR kodu (PNG vlozeny do stranky), ktery prevede prohlizec, tisk i Word. Kolem kodu je klidova zona 4 body.
function qrObrazek(text, velikost = 150, popis = 'QR kód') {
  const m = qrMatice(text);
  if (!m) return '';
  const bod = 8, okraj = 4, n = m.length;
  const c = document.createElement('canvas');
  c.width = c.height = (n + 2 * okraj) * bod;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) g.fillRect((x + okraj) * bod, (y + okraj) * bod, bod, bod);
  return `<img class="qr" src="${c.toDataURL('image/png')}" width="${velikost}" height="${velikost}" alt="${esc(popis)}">`;
}
