// Prace na vice pocitacich: spolecna slozka na Disku. Karta v zalozce Obec, hlaseni nad obsahem okna, stav vlevo dole.
// Sluzba (sdileni.js) stav prubezne odesila sama; rozhrani hlida, kdy je na Disku novejsi stav, a necha ho nacist.
let sdilStav = null;       // posledni stav ze sluzby
let sdilHlaska = '';
let sdilPracuje = false;
const sdilSkryte = new Set();   // hlaseni zavrena v tomto behu aplikace
let sdilPreskoceno = false;     // uzivatel pri spusteni nacitani z Disku preskocil: samo se uz nespusti, jen se nabidne
let sdilKontrolovano = 0;
let sdilZaviraSe = false;       // okno se zavira a stav se jeste odesila na Disk

const casKratce = (isoCas) => {
  if (!isoCas) return '';
  const d = new Date(isoCas);
  const cas = `${d.getHours()}:${pad(d.getMinutes())}`;
  return iso(d) === dnes() ? `dnes ${cas}` : `${d.getDate()}. ${d.getMonth() + 1}. ${cas}`;
};
const sdilOdkud = (x) => (x ? `${esc(x.pocitac || 'neznámý počítač')}, ${casKratce(x.cas)}` : '');

// ---------- start aplikace: nejdriv nacist novejsi stav z Disku, teprve potom data ----------
async function sdilPriprava() {
  let hotovo = false;
  // kdyz nacitani trva (stahuji se prilohy), ukaze se, co se deje, a jde ho preskocit
  setTimeout(() => {
    if (hotovo) return;
    $('#app').innerHTML = `<div class="card" style="max-width:720px"><h2>Načítám stav z Disku</h2>
      <p>Aplikace kontroluje společnou složku a stahuje novější data a přílohy. Chvíli to může trvat.</p>
      <p><button class="btn" id="sdil-preskocit">Pokračovat bez načtení</button></p></div>`;
    $('#sdil-preskocit').addEventListener('click', () => { sdilPreskoceno = true; fetch('/api/sdileni/prerusit', { method: 'POST', body: '{}' }).catch(() => {}); });
  }, 1200);
  try { sdilStav = await api('/api/sdileni/priprava', {}); } catch (e) { /* bez Disku se pokracuje s mistnimi daty */ }
  hotovo = true;
}

// ---------- prubezna kontrola ----------
async function sdilKontrola(vynutit) {
  if (sdilPracuje || !db || !pinStav.odemceno) return;
  const poprve = !sdilStav;
  // navrat do okna spousti uplnou kontrolu (cte data a prilohy); pri rychlem prepinani oken staci jednou za chvili
  if (vynutit && Date.now() - sdilKontrolovano < 10000) vynutit = false;
  if (vynutit) sdilKontrolovano = Date.now();
  try { sdilStav = vynutit ? await api('/api/sdileni/zkontrolovat', {}) : await api('/api/sdileni/stav'); } catch (e) { return; }
  if (sdilStav.stav === 'novejsi' && !sdilPreskoceno) return sdilNactiNovejsi();
  sdilZobraz();
  if (poprve && view.tab === 'obec') render();
}
// Na Disku je novejsi stav a tady nejsou zadne zmeny: nacte se bez ptani. Ukladani je po tu dobu zastavene,
// aby opozdeny zapis ze starych dat v pameti neprepsal nactena data.
async function sdilNactiNovejsi(rozhodnuti) {
  if (sdilPracuje) return;
  sdilPracuje = true;
  // Na dobehnuti zapisu se ceka vzdy: i zapis, ktery uz bezi (ulozeniCeka je pri nem false), musi skoncit drive,
  // nez sluzba porovna mistni data se stavem na Disku. Jinak by dobehl az po nacteni a nactena data prepsal.
  await ulozitHned();
  if (ulozeniCeka && !rozhodnuti) { sdilPracuje = false; return; }   // rozepsana zmena: sluzba ohlasi dvoji stav
  ulozeniStop = true;
  document.body.classList.add('sdil-nacita');
  let nacteno = false;
  try {
    sdilStav = await api(rozhodnuti ? '/api/sdileni/rozhodnout' : '/api/sdileni/priprava', rozhodnuti ? { co: rozhodnuti } : {});
    nacteno = !!sdilStav.prave;
  } catch (e) { sdilHlaska = e.message; }
  if (nacteno) return location.reload();
  document.body.classList.remove('sdil-nacita');
  sdilPracuje = false;
  pokracujVUkladani();   // co uzivatel mezitim napsal, se ulozi; nezmenena data se znovu nezapisuji
  sdilZobraz(); if (view.tab === 'obec') render();
}

// ---------- hlaseni nad obsahem a stav vlevo dole ----------
function sdilHlaseni() {
  const s = sdilStav, out = [];
  if (!s || s.vyvoj) return out;
  const pridej = (klic, druh, html, zavrit) => { if (!sdilSkryte.has(klic)) out.push({ klic, druh, html, zavrit }); };
  if (sdilZaviraSe) pridej('zavira', 'info', '<b>Odesílám stav na Disk, okno se pak samo zavře.</b> Když nechcete čekat, zavřete okno ještě jednou; odeslání pak proběhne při příštím spuštění.');
  const akt = s.aktualizace;
  const tlAkt = akt ? (akt.lzeSpustit ? ` <button class="btn" data-act="sdil-aktualizovat">Nainstalovat verzi ${esc(akt.verze)}</button>` : ` Instalátor verze ${esc(akt.verze)} je ve složce s instalacemi.`) : '';
  if (s.stav === 'konflikt') {
    pridej('konflikt', 'bad', `<b>Dvojí stav dat.</b> ${s.rozesly ? `Stav na Disku (${sdilOdkud(s.disk)}) nevychází z toho, co tento počítač naposledy odeslal: poslední odeslání odsud na Disk nejspíš nedorazilo včas a druhý počítač pracoval se starším stavem` : `Na Disku je stav z jiného počítače (${sdilOdkud(s.disk)}) a v tomto počítači jsou změny, které na Disku nejsou${s.mistniZmena ? ` (poslední ${casKratce(s.mistniZmena)})` : ''}`}. Nic se nepřepsalo; vyberte, který stav platí.
      <button class="btn" data-act="sdil-rozhodnout" data-co="disk">Načíst stav z Disku</button> <button class="btn" data-act="sdil-rozhodnout" data-co="pocitac">Ponechat stav z tohoto počítače</button>`);
  }
  if (s.stav === 'novy-format') pridej('format', 'bad', `<b>Stav na Disku zapsala novější verze aplikace</b> a tato verze (${esc(s.verze)}) ho neumí přečíst. Aktualizujte aplikaci.${tlAkt}`);
  else if (s.novejsiVerzeDat) pridej('verze-dat', 'bad', `<b>Tento počítač má starší verzi aplikace (${esc(s.verze)})</b>, než jaká data naposledy upravila (${esc(s.novejsiVerzeDat)}, ${sdilOdkud(s.disk)}). Nejdřív aplikaci aktualizujte, jinak nemusí novější části dat zobrazit správně.${tlAkt}`);
  else if (akt) pridej('akt-' + akt.verze, 'info', `K dispozici je novější verze aplikace ${esc(akt.verze)} (tento počítač má ${esc(s.verze)}).${akt.lzeSpustit ? tlAkt : ' Tato kopie se aktualizuje vydáním, instalátor je určený pro nainstalovanou aplikaci.'}`, true);
  if (s.starsiVerzeJinde) pridej('starsi-' + s.starsiVerzeJinde.verze, 'info', `Počítač ${esc(s.starsiVerzeJinde.pocitac)} naposledy pracoval ve starší verzi ${esc(s.starsiVerzeJinde.verze)}, tento má ${esc(s.verze)}. Aktualizujte aplikaci i tam.`, true);
  if (s.stav === 'chybi-heslo') pridej('heslo', 'warn', `${s.spatne ? 'Heslo v tomto počítači nesouhlasí s heslem, kterým je zašifrovaný stav na Disku.' : 'Stav na Disku je zašifrovaný a v tomto počítači chybí heslo.'} <button class="btn" data-act="sdil-otevrit">Zadat heslo</button>`);
  if (s.stav === 'neuplne') pridej('neuplne', 'warn', `Na Disku je jiný stav${s.disk ? ` (${sdilOdkud(s.disk)})` : ''}, ale ještě se na tento počítač nestáhl celý. ${esc(s.podrobnosti || '')} Zkouším to znovu; do té doby tu raději nic neměňte.`);
  if ((s.stav === 'novejsi' || s.stav === 'preruseno') && sdilPreskoceno) pridej('preskoceno', 'warn', `Na Disku je novější stav (${sdilOdkud(s.disk)}), jeho načtení jste při spuštění přeskočili. Dokud ho nenačtete, raději tu nic neměňte, jinak vznikne dvojí stav. <button class="btn" data-act="sdil-nacist">Načíst teď</button>`);
  if (s.stav === 'chyba') pridej('chyba', 'warn', `Sdílení s Diskem se nedaří: ${esc(s.podrobnosti || '')}`);
  for (const j of s.jinde || []) pridej('jinde-' + j.pocitac, 'warn', `Aplikace je nejspíš otevřená i na počítači ${esc(j.pocitac)} (naposledy ${casKratce(j.naposledy)}). Pracujte vždy jen na jednom, jinak vznikne dvojí stav dat.`, true);
  if (s.nacteno) pridej('nacteno-' + s.nacteno.kdy, 'ok', `Načten stav z Disku: ${sdilOdkud(s.nacteno)}${s.nacteno.verze && s.nacteno.verze !== s.verze ? `, verze ${esc(s.nacteno.verze)}` : ''}.`, true);
  return out;
}
let sdilUkazane = new Set(), sdilHtmlMinule = '';
const sdilCasovace = new Map();
function sdilZobraz() {
  const s = sdilStav;
  const el = $('#oznameni');
  const hlaseni = sdilHlaseni();
  for (const h of hlaseni) {
    if (h.klic.startsWith('nacteno-') && !sdilCasovace.has(h.klic)) {
      sdilCasovace.set(h.klic, setTimeout(() => {
        sdilSkryte.add(h.klic);
        sdilCasovace.delete(h.klic);
        sdilZobraz();
      }, 10000));
    }
  }
  // stav se zjistuje opakovane: pruh se prepise jen pri zmene a sjede jen hlaseni, ktere je nove
  const html = hlaseni.map((h) => `<div class="ozn ${h.druh}"><span>${h.html}</span>${h.zavrit ? `<button class="link" data-act="sdil-zavrit" data-k="${esc(h.klic)}" title="Zavřít">zavřít</button>` : ''}</div>`).join('');
  if (html !== sdilHtmlMinule) {
    el.innerHTML = html;
    [...el.children].forEach((d, i) => { if (!sdilUkazane.has(hlaseni[i].klic)) d.classList.add('objevit'); });
    sdilHtmlMinule = html;
  }
  sdilUkazane = new Set(hlaseni.map((h) => h.klic));
  el.hidden = !hlaseni.length;
  const text = !s || s.stav === 'vypnuto' ? '' : {
    'v-poradku': s.synchronizovano ? `Disk: ${casKratce(s.synchronizovano)}` : 'Disk: v pořádku', ceka: 'Disk: čeká', nedostupna: 'Disk: nedostupný', konflikt: 'Disk: dvojí stav',
    novejsi: 'Disk: načítám', neuplne: 'Disk: stahuje se', 'chybi-heslo': 'Disk: chybí heslo', 'jina-slozka': 'Disk: pozastaveno', chyba: 'Disk: chyba', 'novy-format': 'Disk: novější verze', preruseno: 'Disk: nenačteno',
  }[s.stav] || '';
  const st = $('#stav-disku');
  st.textContent = text;
  st.classList.toggle('chyba', !!s && ['konflikt', 'chyba', 'novy-format'].includes(s.stav));
  st.title = s && s.disk ? `Na Disku: ${s.disk.pocitac || ''}, ${casKratce(s.disk.cas)}, verze ${s.disk.verze || ''}` : '';
}
// pred zavrenim okna (vola main.js)
function sdilZavira() {
  if (sdilStav && sdilStav.zapnuto) {
    sdilZaviraSe = true;
    sdilZobraz();
    $('#stav-disku').textContent = 'Odesílám na Disk…';
  }
  return true;
}

// upozorneni pro Prehled
function sdilUpozorneni() {
  const s = sdilStav;
  if (!s || s.vyvoj || !s.zapnuto) return [];
  const out = [], kam = { act: 'sdil-otevrit', id: 'sdileni' };
  if (s.stav === 'nedostupna') out.push([`Společná složka na Disku není dostupná (${s.slozka}). Změny zůstávají jen v tomto počítači.`, '<span class="tag warn">nedostupná</span>', kam]);
  if (s.stav === 'jina-slozka') out.push(['Sdílení s Diskem je pozastavené: data byla zkopírována z jiného místa.', '<span class="tag warn">zapnout</span>', kam]);
  if (s.stav === 'konflikt') out.push(['Dvojí stav dat na Disku a v tomto počítači. Vyberte, který platí.', '<span class="tag bad">rozhodnout</span>', kam]);
  if (s.cloud && !s.sifrovat) out.push(['Společná složka v cloudu není šifrovaná a obsahuje osobní údaje občanů. Zapněte šifrování heslem.', '<span class="tag warn">zapnout šifrování</span>', kam]);
  if (s.stav === 'chybi-heslo') out.push(['Stav na Disku je zašifrovaný a chybí heslo.', '<span class="tag warn">zadat heslo</span>', kam]);
  return out;
}

// ---------- karta v zalozce Obec ----------
function vSdileni() {
  const s = sdilStav;
  if (!s) { sdilKontrola(); return '<div class="card" id="karta-sdileni"><h2>Práce na více počítačích</h2><p class="muted">Načítám…</p></div>'; }
  if (s.vyvoj) return '<div class="card" id="karta-sdileni"><h2>Práce na více počítačích</h2><p class="muted">Vývojová verze se zkušebními daty se s Diskem nesdílí.</p></div>';
  const tag = !s.zapnuto ? '<span class="tag plain">vypnuto</span>' : {
    'v-poradku': `<span class="tag ok">na Disku je aktuální stav${s.synchronizovano ? ' · ' + casKratce(s.synchronizovano) : ''}</span>`, ceka: '<span class="tag plain">čeká na odeslání</span>',
    nedostupna: '<span class="tag warn">složka není dostupná</span>', konflikt: '<span class="tag bad">dvojí stav</span>', novejsi: '<span class="tag warn">na Disku je novější stav</span>',
    neuplne: '<span class="tag warn">Disk ještě stahuje</span>', 'chybi-heslo': '<span class="tag warn">chybí heslo</span>', 'jina-slozka': '<span class="tag warn">pozastaveno</span>',
    chyba: '<span class="tag bad">chyba</span>', 'novy-format': '<span class="tag bad">novější verze dat</span>', preruseno: '<span class="tag warn">nenačteno</span>',
  }[s.stav] || '';
  // stav na Disku uz sifrovany je: sifrovani zustava zapnute, dokud ho uzivatel sam nevypne
  const sifrovat = view.sdilSifrovat ?? (s.stav === 'chybi-heslo' || (s.disk && s.disk.sifrovano) ? true : s.zapnuto ? s.sifrovat : true);
  const heslaPole = sifrovat && (!s.maHeslo || s.spatne || view.sdilZmenaHesla);
  return `<div class="card" id="karta-sdileni"><div class="between"><h2>Práce na více počítačích</h2>${tag}</div>
    <p class="muted" style="margin-top:12px">Aplikace průběžně odkládá data a přílohy do společné složky na Disku (Google Disk pro počítač, OneDrive) a při zavření to udělá ještě jednou.
      Na druhém počítači stačí nastavit stejnou složku: při spuštění si sama načte novější stav. Hesla k e-mailu, datové schránce a AI se nepřenášejí, zadáte je na každém počítači jednou.</p>
    <div class="row"><label style="flex:4">Společná složka<input type="text" id="sdil-slozka" value="${esc(view.sdilSlozka ?? s.slozka)}" placeholder="např. G:\\Můj disk\\Obecní agenda data"></label>
      <label style="flex:none"><span style="visibility:hidden">.</span><button class="btn" data-act="sdil-vybrat" style="display:block;margin-top:4px">Vybrat složku…</button></label></div>
    ${(s.cloudy || []).length && !(view.sdilSlozka ?? s.slozka) ? `<p style="margin-top:10px">${s.cloudy.map((c) => `<button class="btn" data-act="sdil-cloud" data-s="${esc(c.slozka)}">Použít ${esc(c.sluzba)}</button>`).join(' ')}</p>` : ''}
    <label class="inline"><input type="checkbox" id="sdil-sifrovat" data-act-change="sdil-sifrovat" ${sifrovat ? 'checked' : ''}> Šifrovat obsah společné složky heslem k zálohám (doporučeno, složka obsahuje osobní údaje občanů)</label>
    ${sifrovat && s.maHeslo && !heslaPole ? '<span class="tag ok">heslo je v tomto počítači nastavené</span> <button class="link" data-act="sdil-zmena-hesla">zadat jiné</button>' : ''}
    ${heslaPole ? `<div class="row"><label>Heslo k zálohám a společné složce (aspoň 10 znaků)<input type="password" id="sdil-heslo" autocomplete="new-password"></label>
        <label>Heslo znovu<input type="password" id="sdil-heslo2" autocomplete="new-password"></label></div>
      <p class="muted" style="margin:8px 0 0">Na všech počítačích musí být stejné heslo. Je to totéž heslo, kterým se šifrují zálohy; bez něj obsah složky nejde přečíst.</p>` : ''}
    <div class="row" style="margin-top:6px"><label style="flex:4">Složka s instalacemi nových verzí (nepovinné)<input type="text" id="sdil-instalace" value="${esc(view.sdilInstalace ?? s.instalace)}" placeholder="${esc(s.instalaceNalezena || 'např. G:\\Můj disk\\Obecní agenda instalace')}"></label>
      <label style="flex:none"><span style="visibility:hidden">.</span><button class="btn" data-act="sdil-vybrat" data-instalace="1" style="display:block;margin-top:4px">Vybrat složku…</button></label></div>
    ${!s.instalace && s.instalaceNalezena ? `<p class="muted" style="margin:6px 0 0">Používá se složka ${esc(s.instalaceNalezena)} nalezená vedle společné složky.</p>` : ''}
    <p><button class="btn primary" data-act="sdil-ulozit" data-zap="1" ${sdilPracuje ? 'disabled' : ''}>${s.zapnuto ? 'Uložit nastavení' : 'Zapnout sdílení'}</button>
      ${s.zapnuto ? '<button class="btn" data-act="sdil-ted">Zkontrolovat teď</button> <button class="link" data-act="sdil-ulozit" data-zap="0">Vypnout sdílení</button>' : ''}</p>
    ${sdilHlaska ? `<p class="hlaska">${esc(sdilHlaska)}</p>` : ''}
    ${s.stav === 'jina-slozka' ? '<p class="hlaska">Tato data byla zkopírována z jiného místa (jiná složka nebo jiný počítač), proto se sama na Disk neodesílají. Sdílení tu znovu zapnete tlačítkem Uložit nastavení.</p>' : ''}
    ${s.stav === 'konflikt' ? `<p class="hlaska" style="border-left-color:var(--red)">${s.rozesly ? `Stav na Disku (${sdilOdkud(s.disk)}) nevychází z toho, co tento počítač naposledy odeslal: poslední odeslání odsud na Disk nejspíš nedorazilo včas.` : `Na Disku je stav z jiného počítače (${sdilOdkud(s.disk)}) a tady jsou změny, které na Disku nejsou.`} Vyberte, který stav platí; druhý se odloží mezi kopie v tomto počítači, případně zůstane v historii na Disku.<br>
      <button class="btn" data-act="sdil-rozhodnout" data-co="disk" style="margin-top:8px">Načíst stav z Disku</button> <button class="btn" data-act="sdil-rozhodnout" data-co="pocitac" style="margin-top:8px">Ponechat stav z tohoto počítače</button></p>` : ''}
    ${s.zapnuto ? `<table style="margin-top:8px"><tr><th>Kde</th><th>Počítač</th><th>Naposledy</th><th>Verze aplikace</th></tr>
      <tr><td>Stav na Disku</td><td>${s.disk ? esc(s.disk.pocitac || '') : '—'}</td><td>${s.disk ? casKratce(s.disk.cas) : '—'}</td><td>${s.disk ? esc(s.disk.verze || '') : '—'}</td></tr>
      <tr><td>Tento počítač</td><td>${esc(s.pocitac)}</td><td>${s.synchronizovano ? 'odesláno ' + casKratce(s.synchronizovano) : '—'}</td><td>${esc(s.verze)}</td></tr></table>` : ''}
    <p class="muted">Pracujte vždy jen na jednom počítači a před jeho vypnutím nechte Disk dokončit synchronizaci. Kdyby se přesto změnila data na obou místech, aplikace nic nepřepíše a zeptá se, který stav platí.
      Před každým načtením z Disku si dosavadní stav odloží do složky data\\zalohy. Sdílení nenahrazuje zálohy.</p></div>`;
}

function sdilFormular(zapnout) {
  const n = { slozka: $('#sdil-slozka').value, instalace: $('#sdil-instalace').value, sifrovat: $('#sdil-sifrovat').checked, zapnuto: zapnout };
  if ($('#sdil-heslo')) {
    const h = $('#sdil-heslo').value, h2 = $('#sdil-heslo2').value;
    if (h || h2) { if (h !== h2) throw new Error('Hesla se neshodují.'); n.heslo = h; }
  }
  return n;
}
async function sdilPrace(popis, prace) {
  sdilPracuje = true; sdilHlaska = popis; render();
  try { sdilHlaska = (await prace()) || ''; } catch (e) { sdilHlaska = e.message; }
  sdilPracuje = false;
  sdilZobraz(); render();
  if (sdilStav && sdilStav.stav === 'novejsi') sdilNactiNovejsi();
}

Object.assign(akce, {
  'sdil-otevrit': () => { view = { tab: 'obec', nastSekce: 'sdileni', cilKarta: 'karta-sdileni' }; },
  'sdil-zavrit': (d) => { sdilSkryte.add(d.k); sdilZobraz(); return false; },
  'sdil-nacist': () => { sdilPreskoceno = false; sdilNactiNovejsi(); return false; },
  'sdil-zmena-hesla': () => { view.sdilZmenaHesla = true; },
  'sdil-cloud': (d) => { view.sdilSlozka = d.s; },
  'sdil-vybrat': (d) => {
    sdilPrace('', async () => { const r = await api('/api/sdileni/vybrat', { instalace: !!d.instalace }); if (r.slozka) view[d.instalace ? 'sdilInstalace' : 'sdilSlozka'] = r.slozka; return ''; });
    return false;
  },
  'sdil-ulozit': (d) => {
    let n;
    try { n = sdilFormular(d.zap === '1'); } catch (e) { sdilHlaska = e.message; return; }
    if (!n.zapnuto && !confirm('Vypnout sdílení s Diskem?\n\nData v tomto počítači i na Disku zůstanou, jen se přestanou sama odesílat a načítat.')) return false;
    sdilPrace('Ukládám…', async () => {
      await ulozitHned();
      sdilStav = await api('/api/sdileni/nastav', n);
      view.sdilSlozka = undefined; view.sdilInstalace = undefined; view.sdilSifrovat = undefined; view.sdilZmenaHesla = false;
      if (!sdilStav.zapnuto) return 'Sdílení je vypnuté.';
      return { 'v-poradku': sdilStav.odeslano ? 'Sdílení je zapnuté, stav z tohoto počítače je na Disku.' : 'Sdílení je zapnuté.', novejsi: 'Ve složce už je stav z jiného počítače, načítám ho…',
        konflikt: 'Ve složce už je stav z jiného počítače a tento počítač má vlastní data. Vyberte níže, který stav platí.', nedostupna: 'Nastavení je uložené, ale složka teď není dostupná.',
        'chybi-heslo': sdilStav.spatne ? 'Heslo nesouhlasí s heslem, kterým je stav na Disku zašifrovaný.' : 'Stav ve složce je zašifrovaný, zadejte heslo.', neuplne: 'Stav ve složce ještě není stažený celý, zkusím to za chvíli znovu.' }[sdilStav.stav] || sdilStav.podrobnosti || '';
    });
    return false;
  },
  'sdil-ted': () => { sdilPrace('Kontroluji…', async () => { await ulozitHned(); sdilStav = await api('/api/sdileni/zkontrolovat', {}); return sdilStav.stav === 'v-poradku' ? 'Na Disku je aktuální stav.' : ''; }); return false; },
  'sdil-rozhodnout': (d) => {
    const disk = d.co === 'disk';
    if (!confirm(disk ? 'Načíst stav z Disku?\n\nData a přílohy v tomto počítači se nahradí stavem z Disku. Dosavadní stav tohoto počítače se odloží do složky data\\zalohy.'
      : 'Ponechat stav z tohoto počítače?\n\nOdešle se na Disk jako platný. Stav z druhého počítače zůstane ještě v historii společné složky, ale druhý počítač si při příštím spuštění načte tento.')) return false;
    sdilNactiNovejsi(d.co);
    return false;
  },
  'sdil-aktualizovat': () => {
    const a = sdilStav && sdilStav.aktualizace;
    if (!a || !confirm(`Nainstalovat verzi ${a.verze}?\n\nAplikace uloží data, odešle je na Disk, spustí instalátor a zavře se. Po instalaci ji spusťte znovu.`)) return false;
    ulozitHned().then(() => api('/api/sdileni/aktualizovat', {})).then(() => { sdilHlaska = 'Instalátor je spuštěný, aplikace se zavírá…'; }).catch((e) => alert(`Aktualizaci se nepodařilo spustit: ${e.message}`));
    return false;
  },
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'sdil-slozka') view.sdilSlozka = e.target.value;
  if (e.target.id === 'sdil-instalace') view.sdilInstalace = e.target.value;
});
document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.actChange === 'sdil-sifrovat') { view.sdilSifrovat = e.target.checked; render(); }
});
// pravidelne a pri navratu do okna: je na Disku novejsi stav?
setInterval(() => sdilKontrola(false), 15000);
window.addEventListener('focus', () => sdilKontrola(true));
