// Spusti zkousky jednu po druhe a vypise souhrn.
//   node zkousky/vse.js                 vsechny zkousky
//   node zkousky/vse.js zalohy posta    jen zkousky, ktere maji v nazvu nektere z uvedenych slov
//   node zkousky/vse.js --podrobne      vypise i kazdou jednotlivou kontrolu
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const podrobne = process.argv.includes('--podrobne');
const vyber = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const poradi = (n) => +/^z(\d+)/.exec(n)[1] * 100 + (/^z\d+([a-z])/.exec(n) ? /^z\d+([a-z])/.exec(n)[1].charCodeAt(0) - 96 : 0);
const soubory = fs.readdirSync(__dirname).filter((n) => /^z\d+[a-z]?-.+\.js$/.test(n)).sort((a, b) => poradi(a) - poradi(b))
  .filter((n) => !vyber.length || vyber.some((v) => n.includes(v)));
if (!soubory.length) { console.error('Výběru neodpovídá žádná zkouška.'); process.exit(3); }

// Zkousky okna aplikace potrebuji obrazovku. Na Linuxu bez ni (server, kontejner) se pusti pres xvfb-run.
const bezObrazovky = process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
const maXvfb = bezObrazovky && spawnSync('xvfb-run', ['--help'], { stdio: 'ignore' }).error === undefined;

let celkem = 0, vynechano = 0;
const selhane = [], preskocene = [];
const zacatek = Date.now();
for (const n of soubory) {
  const cesta = path.join(__dirname, n);
  const sOknem = /spustOkno/.test(fs.readFileSync(cesta, 'utf8'));
  if (sOknem && bezObrazovky && !maXvfb) { preskocene.push(n); console.log(`${n.padEnd(28)} PŘESKOČENO (chybí obrazovka i xvfb-run)`); continue; }
  const [prikaz, parametry] = sOknem && bezObrazovky ? ['xvfb-run', ['-a', process.execPath, cesta]] : [process.execPath, [cesta]];
  const t = Date.now();
  const r = spawnSync(prikaz, parametry, { encoding: 'utf8', timeout: 8 * 60000, maxBuffer: 64 * 1024 * 1024 });
  const vystup = `${r.stdout || ''}${r.stderr || ''}`;
  const proslo = +(/\((\d+) kontrol proslo/.exec(vystup) || [0, 0])[1];
  vynechano += +(/vynechano (\d+)\)/.exec(vystup) || [0, 0])[1];
  celkem += proslo;
  const dobre = r.status === 0;
  if (!dobre) selhane.push(n);
  console.log(`${n.padEnd(28)} ${dobre ? 'v pořádku' : r.error && r.error.code === 'ETIMEDOUT' ? 'NEDOBĚHLA' : 'SELHALA '}  ${String(proslo).padStart(3)} kontrol  ${((Date.now() - t) / 1000).toFixed(0).padStart(3)} s`);
  if (podrobne) console.log(vystup.trimEnd().split('\n').map((x) => '    ' + x).join('\n'));
  else {
    // u nepovedene zkousky vypsat, co selhalo, a konec vystupu
    const radky = vystup.trimEnd().split('\n');
    const dulezite = radky.filter((x, i) => /CHYBA|SPADLA|VYNECHANO|Chybí Playwright|npm install|npx playwright/.test(x) || (i > 0 && /^\s+-> /.test(x) && /CHYBA/.test(radky[i - 1])));
    if (dulezite.length) console.log(dulezite.map((x) => '    ' + x.trim()).join('\n'));
    if (!dobre && !dulezite.some((x) => /CHYBA/.test(x))) console.log(radky.slice(-25).map((x) => '    ' + x).join('\n'));
  }
}
const cas = Math.round((Date.now() - zacatek) / 1000);
console.log(`\n${selhane.length ? `SELHALO: ${selhane.join(', ')}` : 'VŠECHNY ZKOUŠKY PROŠLY'} – ${celkem} kontrol v ${soubory.length - preskocene.length} zkouškách, ${cas} s`
  + (vynechano ? `; vynecháno kontrol: ${vynechano}` : '') + (preskocene.length ? `; přeskočené zkoušky: ${preskocene.join(', ')}` : ''));
process.exit(selhane.length ? 1 : 0);
