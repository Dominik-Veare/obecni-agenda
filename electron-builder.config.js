// Instalator pro Windows (npm run instalator). Slozka mistni/ je nepovinna, viz profil.js.
const profil = require('./profil');

console.log(profil.udaje.ic ? `Instalátor obsahuje místní profil (${profil.SLOZKA}).` : 'Instalátor bez místního profilu.');
module.exports = {
  appId: profil.APP_ID,
  productName: 'Obecní agenda',
  copyright: 'Obecní agenda',
  directories: {
    output: 'dist'
  },
  files: [
    'main.js',
    'server.js',
    'uloziste.js',
    'nazvy.js',
    'profil.js',
    'mistni/**/*',
    'email.js',
    'datovka.js',
    'demo.js',
    'zaloha.js',
    'sdileni.js',
    'ai.js',
    'gkalendar.js',
    'webdeska.js',
    'texty.js',
    'texty-prace.js',
    'skeny.js',
    'vychozi-data.json',
    'ikona.ico',
    'ikona.png',
    'package.json',
    'public/**/*',
    '!node_modules/tesseract.js-core/*.wasm.js',
    '!node_modules/tesseract.js/dist/**',
    '!node_modules/@tesseract.js-data/ces/4.0.0/**'
  ],
  win: {
    target: 'nsis',
    icon: 'ikona.ico',
    artifactName: 'Obecni-agenda-instalace-${version}.${ext}'
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'Obecní agenda',
    uninstallDisplayName: 'Obecní agenda',
    deleteAppDataOnUninstall: false,
    installerIcon: 'ikona.ico',
    uninstallerIcon: 'ikona.ico'
  }
};
