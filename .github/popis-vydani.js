// Popis vydani pro GitHub: navod k instalaci a oddil teto verze ze ZMENY.md.
const fs = require('fs');
const path = require('path');
const koren = path.join(__dirname, '..');
const { version } = require('../package.json');

const oddil = fs.readFileSync(path.join(koren, 'ZMENY.md'), 'utf8').replace(/\r/g, '').split(/^## /m)
  .find((o) => o.startsWith(`${version} `));
if (!oddil) throw new Error(`V ZMENY.md chybí oddíl verze ${version}.`);

process.stdout.write(`Stáhněte soubor \`Obecni-agenda-instalace-${version}.exe\` a spusťte ho (Windows, 64 bitů).

Instalátor není podepsaný certifikátem, Windows proto zobrazí varování. Pokračujte přes **Další informace** a **Přesto spustit**. Pro export do Wordu je potřeba [LibreOffice](https://www.libreoffice.org/).

## Změny

${oddil.slice(oddil.indexOf('\n')).trim()}
`);
