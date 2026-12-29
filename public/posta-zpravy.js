// Spolecny prehled prichozich zprav: e-maily a datove zpravy v jednom chronologickem seznamu.
// Kazdy kanal se da zapnout a vypnout; zpravy jsou rozlisene znackou kanalu.
const kanalyZprav = () => { const k = (db.posta.kanaly ??= { email: true, datovka: true }); k.email2 ??= true; return k; };
const KANAL_KODU = { em: 'email', e2: 'email2', ds: 'datovka' };
const ZNACKA_KANALU = {
  em: '<span class="zp-kanal em" title="E-mail">EM</span>',
  e2: '<span class="zp-kanal e2" title="Druhý e-mail">E2</span>',
  ds: '<span class="zp-kanal ds" title="Datová zpráva">DS</span>',
};
// Se dvema schrankami se e-maily lisi znackou E1 / E2 a oznacenim schranky; s jednou zustava znacka EM.
const dveSchranky = () => emailNastaven('email2') || db.email2.zpravy.length > 0;
function znackaKanalu(k) {
  if (k === 'ds' || !dveSchranky()) return ZNACKA_KANALU[k === 'ds' ? 'ds' : k] || '';
  return `<span class="zp-kanal ${k}" title="${esc(nazevUctu(ucetPodleKodu(k)))}">${k === 'e2' ? 'E2' : 'E1'}</span>`;
}
const DNI_ZPRAV = [7, 14, 30, 90, 180];
// Dlouhy seznam se nevykresluje cely: starsi zpravy se doplni tlacitkem pod seznamem.
const ZPRAV_NAJEDNOU = 150;
const dniZprav = () => (DNI_ZPRAV.includes(db.posta.dniZprav) ? db.posta.dniZprav : 7);
const IKONA_KOS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>';
// oznacene zpravy (klice "em:<id>" / "ds:<id>") a hledani zpravy podle klice
const vyberZprav = () => (view.zpVyber ??= []);
function zpravaPodleKlice(klic) {
  const k = klic.slice(0, 2), id = klic.slice(3);
  const m = k === 'ds' ? db.datovka.zpravy.find((x) => x.id === id) : db[ucetPodleKodu(k)].zpravy.find((x) => x.mid === id);
  return m ? { k, m } : null;
}
// Kos: zprava zmizi jen z prehledu v aplikaci. Ze schranky ani z datovky se nic nemaze a zaevidovany dokument ve spisu zustava.
const kosTlacitko = (k, klic, m) => `<button class="btn ikona" data-act="${m.kos ? 'zp-obnovit-jednu' : 'zp-smazat-jednu'}" data-klic="${k}:${esc(klic)}" title="${m.kos ? 'Obnovit z koše' : 'Přesunout do koše'}" aria-label="${m.kos ? 'Obnovit z koše' : 'Přesunout do koše'}" style="margin-left:auto">${m.kos ? '↩' : IKONA_KOS}</button>`;
const nazevDne = (den) => (den === dnes() ? 'Dnes' : den === plusDny(dnes(), -1) ? 'Včera' : datum(den).toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', year: den.slice(0, 4) === dnes().slice(0, 4) ? undefined : 'numeric' }));
// cas se vypisuje u kazde zpravy v seznamu: pripraveny tvar je mnohem rychlejsi nez toLocaleTimeString pri kazdem radku
const TVAR_CASU = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit' });
const casZpravy = (m) => { const d = new Date(m.datum); return Number.isNaN(d.getTime()) ? '' : TVAR_CASU.format(d); };
const zbyvaDniDatovky = (m) => 90 - Math.floor((Date.now() - new Date(m.datum)) / 86400000);

function klicCtecky(kl, m) {
  const platnyDok = (typeof vazbyZpravy === 'function' ? vazbyZpravy(m).find((v) => v.dokument)?.dokument : m.dokument) || m.dokument || '';
  return `${kl}:${kl === 'datovka' ? m.id : m.mid}:${platnyDok}`;
}

function loaderZpravy(m, k, kl) {
  return async () => {
    const zeSchranky = () => (k === 'ds' ? api('/api/datovka/nahled', { id: m.id }) : api('/api/email/nahled', { uid: m.uid, mid: m.mid, ucet: ucetParam(kl) }));
    const dokId = (typeof vazbyZpravy === 'function' ? vazbyZpravy(m).find((v) => v.dokument)?.dokument : m.dokument) || m.dokument || '';
    if (!dokId) return zeSchranky();
    try {
      const res = await api('/api/nahled-dok', { dok: dokId });
      if (res && res.chybiSlozka) return zeSchranky();
      return res;
    } catch (e) {
      return zeSchranky();
    }
  };
}

function cteckaEmailu(m, kl = 'email') {
  const k = kodUctu(kl);
  const klic = `${k}:${m.mid}`;
  return vCtecka({
    klic: klicCtecky(kl, m), nadpis: m.predmet,
    radky: [['Kanál', `E-mail${emailNastaven('email2') || db.email2.zpravy.length ? ' · ' + nazevUctu(kl) : ''}`], ['Od', m.od], ['Přijato', `${fmt(iso(new Date(m.datum)))} ${casZpravy(m)}`]],
    radkyZDat: (d) => [['Komu', d.komu], ['Kopie', d.kopie]],
    akceHtml: `${upozorneni106(m)}${vZarazeni(m, k, m.mid, emailPracuje)}<div class="ct-akce">${m.stav === 'nova' && !m.kos ? '' : stavZpravy(m, k, m.mid, emailPracuje)} ${uhradaTlacitko(k, m.mid, m)}
      <button class="btn" data-act="zp-odpovedet" data-klic="${esc(klic)}" title="Odpovědět e-mailem bez založení spisu">Odpovědět</button>
      <button class="btn" data-act="zp-preposlat" data-klic="${esc(klic)}" title="Přeposlat e-mailem včetně příloh">Přeposlat</button>
      ${dalsiAkceCteckyHtml(klic, m)}
      ${kosTlacitko(k, m.mid, m)}</div>${aiShrnutiHtml(klic)}`,
    loader: loaderZpravy(m, k, kl),
    bezTela: 'Zpráva nemá žádný text.',
  });
}

function cteckaDatovky(m) {
  const zbyva = zbyvaDniDatovky(m);
  const klic = `ds:${m.id}`;
  return vCtecka({
    klic: klicCtecky('datovka', m), nadpis: m.predmet,
    radky: [['Kanál', 'Datová schránka'], ['Od', m.od], ['Adresa', m.adresa], ['ID schránky', m.schranka], ['Dodáno', new Date(m.datum).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })],
      ['Jejich č. j.', m.cj], ['Spisová značka', m.znacka], ['ID zprávy', m.id]],
    radkyZDat: (d) => (d.obalka ? [['K rukám', d.obalka.kRukam], ['Naše č. j.', d.obalka.naseCj]] : []),
    akceHtml: `${m.stav === 'nova' && zbyva <= 14 ? `<p><span class="tag ${zbyva <= 3 ? 'bad' : 'warn'}">ze schránky zmizí ${zbyva > 0 ? 'za ' + kolik(zbyva, 'den', 'dny', 'dní') : 'každou chvíli'}, zaevidujte ji</span></p>` : ''}${upozorneni106(m)}${vZarazeni(m, 'ds', m.id, dsPracuje)}<div class="ct-akce">${m.stav === 'nova' && !m.kos ? '' : stavZpravy(m, 'ds', m.id, dsPracuje)} ${uhradaTlacitko('ds', m.id, m)}
      <button class="btn" data-act="zp-odpovedet" data-klic="${esc(klic)}" title="Odpovědět datovou zprávou">Odpovědět</button>
      <button class="btn" data-act="zp-preposlat" data-klic="${esc(klic)}" title="Přeposlat e-mailem včetně příloh">Přeposlat e-mailem</button>
      ${dalsiAkceCteckyHtml(klic, m)}
      ${kosTlacitko('ds', m.id, m)}</div>${aiShrnutiHtml(klic)}`,
    loader: loaderZpravy(m, 'ds', 'datovka'),
    bezTela: 'Datová zpráva nemá vlastní text. Jejím obsahem jsou přiložené dokumenty.',
  });
}

// Zadost o informace se pozna z predmetu jen odhadem, proto „muze jit“; druh podani a lhutu potvrzuje uzivatel v navrhu zarazeni.
function upozorneni106(m) {
  if (m.stav !== 'nova' || !/žádost/i.test(m.predmet) || !/106\/1999|o (poskytnutí )?informac/i.test(m.predmet)) return '';
  return `<p class="hlaska ct-lhuta">Může jít o žádost o informace. Lhůta k vyřízení by byla do ${fmt(posunNaPracovni(plusDny(iso(new Date(m.datum)), DRUHY_PODANI.info106.dni)))} (${DRUHY_PODANI.info106.predpis}). Zkontrolujte ji v návrhu spisu.</p>`;
}
// kdy se ktery kanal naposledy nacital; datovka jen na pokyn uzivatele, proto u ni nejde o chybu, kdyz je to davno
function posledniNacteni() {
  const kdy = (t) => { const d = new Date(t), den = iso(d); return `${den === dnes() ? 'dnes' : den === plusDny(dnes(), -1) ? 'včera' : fmt(den)} v ${TVAR_CASU.format(d)}`; };
  const emaily = EMAIL_UCTY.map((kl) => db[kl].nacteno).filter(Boolean).sort();
  return [emaily.length && `E-mail načtený ${kdy(emaily.at(-1))}`, db.datovka.nacteno && `Datovka naposledy ${kdy(db.datovka.nacteno)}`].filter(Boolean).join('. ');
}

function vZpravy() {
  const hlava = `<div class="between"><h1>Pošta</h1>${prepinacPosty()}</div>`;
  const emNacteno = nactiEmailUcty(), dsNacteno = nactiDsNast();
  if (!emNacteno || !dsNacteno) return `${hlava}<p class="muted" style="margin-top:20px">Načítám nastavení…</p>`;

  // ve zkusebnim rezimu se ukazkove zpravy nactou samy
  const demoUcty = EMAIL_UCTY.filter((kl) => emailNast[kl].demo && !db[kl].zpravy.some((m) => m.demo));
  if (demoUcty.length && !emailPracuje && !view.emDemoNacteno) {
    view.emDemoNacteno = true;
    setTimeout(() => emailPrace('Načítám ukázkové e-maily…', () => nacistUcty(30, demoUcty)), 0);
  }
  if (dsNast.demo && !dsPracuje && !db.datovka.zpravy.some((m) => m.demo) && !view.dsDemoNacteno) {
    view.dsDemoNacteno = true;
    setTimeout(() => dsPrace('Načítám ukázkové datové zprávy…', () => nacistDatovky(90)), 0);
  }

  const k = kanalyZprav();
  const vse = [...EMAIL_UCTY.flatMap((kl) => db[kl].zpravy.map((m) => ({ k: kodUctu(kl), klic: m.mid, m }))), ...db.datovka.zpravy.map((m) => ({ k: 'ds', klic: m.id, m }))];
  // druhy e-mail se v prehledu nabizi, jen kdyz je pripojeny nebo z nej uz neco nacteno
  const maDruhy = emailNastaven('email2') || db.email2.zpravy.length > 0;
  const qHledat = String(view.zpHledat || '').trim().toLowerCase();
  const polozky = vse.filter((p) => {
    if (!k[KANAL_KODU[p.k]]) return false;
    if (view.zpKos ? !p.m.kos : p.m.kos) return false;
    if (view.zpJenNove && p.m.stav !== 'nova') return false;
    if (view.zpJenNeprectene && (p.m.precteno || p.m.stav !== 'nova')) return false;
    if (view.zpJenHvezda && !p.m.hvezda) return false;
    if (view.zpJenPrilohy && !((p.m.priloh || 0) > 0 || p.k === 'ds')) return false;
    if (qHledat && !`${p.m.od || ''} ${p.m.predmet || ''} ${p.m.schranka || ''} ${p.m.cj || ''}`.toLowerCase().includes(qHledat)) return false;
    return true;
  }).sort((a, b) => (Date.parse(b.m.datum) || 0) - (Date.parse(a.m.datum) || 0));
  const vybrana = vse.find((p) => `${p.k}:${p.klic}` === view.zpr);
  // vykresli se jen zacatek seznamu; vybrana zprava je videt vzdy, i kdyz je starsi
  const limit = Math.max(view.zpLimit || ZPRAV_NAJEDNOU, polozky.indexOf(vybrana) + 1);
  const zobrazene = polozky.length > limit ? polozky.slice(0, limit) : polozky;

  const vyber = new Set(vyberZprav());
  let posledniDen = '';
  const seznam = zobrazene.map((p) => {
    const den = iso(new Date(p.m.datum));
    const oddelovac = den !== posledniDen ? `<div class="zp-den">${esc(nazevDne(den))}</div>` : '';
    posledniDen = den;
    const zbyva = zbyvaDniDatovky(p.m);
    const podtitul = p.k !== 'ds' ? `${maDruhy ? `${esc(nazevUctu(ucetPodleKodu(p.k)))} · ` : ''}${casZpravy(p.m)}${p.m.priloh ? ` · ${p.m.priloh} příl.` : ''}` : `${casZpravy(p.m)}${p.m.stav === 'nova' && zbyva <= 14 ? ` · zmizí ${zbyva > 0 ? 'za ' + zbyva + ' d' : 'brzy'}` : ''}`;
    return oddelovac + radekZpravy(p.m, p.k, p.klic, p === vybrana, podtitul, vyber.has(`${p.k}:${p.klic}`));
  }).join('');
  const dalsi = polozky.length > zobrazene.length ? `<div class="zp-dalsi"><button class="btn" data-act="zp-dalsi" data-n="${zobrazene.length}">Zobrazit starší zprávy</button><span class="muted">zobrazeno ${zobrazene.length} z ${polozky.length}</span></div>` : '';
  const vKosi = vse.filter((p) => p.m.kos).length;
  const oznaceno = zobrazene.filter((p) => vyber.has(`${p.k}:${p.klic}`)).length;

  const nove = (zpravy) => zpravy.filter((m) => m.stav === 'nova' && !m.precteno && !m.kos).length;
  const neprectenychCelkem = EMAIL_UCTY.reduce((s, kl) => s + nove(db[kl].zpravy), 0) + nove(db.datovka.zpravy);
  const kanal = (klic, nazev, znacka, zpravy) => `<button class="kanal ${k[klic] ? 'on' : ''}" data-act="zp-kanal" data-k="${klic}" aria-pressed="${k[klic]}">${znacka}${nazev}${nove(zpravy) ? ` <b>${nove(zpravy)}</b>` : ''}</button>`;
  const dsOk = dsNastavena();
  const ctecka = vybrana ? (vybrana.k !== 'ds' ? cteckaEmailu(vybrana.m, ucetPodleKodu(vybrana.k)) : cteckaDatovky(vybrana.m)) : '<p class="muted" style="margin-top:14px">Vyberte zprávu vlevo. Zobrazí se její obsah a přílohy.</p>';

  const pracuje = emailPracuje || dsPracuje, jeEmail = EMAIL_UCTY.some((kl) => emailNastaven(kl) || emailChybiHeslo(kl)), jeDatovka = dsOk || dsChybiHeslo();
  const cip = (jmeno, pole, popis, titulek) => `<label class="cip ${view[pole] ? 'on' : ''}" ${titulek ? `title="${titulek}"` : ''}><input type="checkbox" data-act-change="${jmeno}" ${view[pole] ? 'checked' : ''} ${titulek ? `aria-label="${titulek}"` : ''}>${popis}</label>`;
  const demo = (kl, nazev) => `<p class="hlaska demo"><b>${nazev} ve zkušebním režimu.</b> <button class="link" data-act="demo-vypnout" data-k="${kl}" title="Zprávy jsou vymyšlené, ke skutečné schránce se aplikace nepřipojuje">Ukončit a smazat ukázková data</button></p>`;
  const stav = [
    emailHlaska ? `<p class="hlaska">${emailHlaska.startsWith('E-mail') ? '' : 'E-mail: '}${esc(emailHlaska)}</p>` : '', dsHlaska ? `<p class="hlaska">Datovka: ${esc(dsHlaska)}</p>` : '',
    emailNast.email.demo ? demo('email', 'E-mail') : '', emailNast.email2.demo ? demo('email2', 'Druhý e-mail') : '', dsNast.demo ? demo('datovka', 'Datovka') : ''].join('');
  const nacteno = posledniNacteni();

  // Datovka ma vlastni tlacitko: uz prihlaseni do schranky ma ucinky doruceni, proto se nenacita spolu s e-maily.
  return `<div class="between"><div class="hd-levy"><h1>Pošta</h1>${prepinacPosty()}</div>
      <span class="hd-pravy">${jeEmail || !jeDatovka ? `<button class="btn" data-act="zp-stahnout" ${pracuje ? 'disabled' : ''}>${emailPracuje ? 'Pracuji…' : 'Načíst e-maily'}</button>` : ''}
        ${jeDatovka ? `<button class="btn" data-act="ds-stahnout" title="Přihlásí se do datové schránky. Přihlášením se dodané zprávy považují za doručené (§ 17 odst. 3 zákona č. 300/2008 Sb.)." ${pracuje ? 'disabled' : ''}>${dsPracuje ? 'Pracuji…' : 'Přihlásit k datovce'}</button>` : ''}
        <select id="zp-dni" data-act-change="zp-dni" title="Za jak dlouho zpět se zprávy načtou. Volba se pamatuje do příště." aria-label="Za jak dlouho zpět načíst zprávy" style="display:inline-block;width:auto;margin:0">${DNI_ZPRAV.map((n) => `<option value="${n}" ${n === dniZprav() ? 'selected' : ''}>za ${n} dní</option>`).join('')}</select>
        <span class="menu-wrap"><button class="btn ikona" data-act="zp-menu" title="Připojení e-mailu a datovky" aria-label="Připojení e-mailu a datovky" aria-expanded="${!!view.zpMenu}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-2.9-1.2l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.7 1.7 0 003 14H3a2 2 0 110-4h.1a1.7 1.7 0 001.2-2.9l-.1-.1a2 2 0 112.8-2.8l.1.1A1.7 1.7 0 0010 3V3a2 2 0 114 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1A1.7 1.7 0 0021 10h0a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg></button>
          ${view.zpMenu ? `<div class="menu ${objeveni('zp-menu')}">
            ${EMAIL_UCTY.map((kl) => { const druhy = kl === 'email2', n = emailNast[kl]; return `<button data-act="zp-nastavit" data-k="${kl}" ${n.demo ? 'disabled' : ''}>${n.demo ? `${druhy ? 'Druhý e-mail' : 'E-mail'}: zkušební režim` : emailNastaven(kl) ? `Připojení: ${esc(nazevUctu(kl))}${emailNastaven('email2') && hlavniEmail() === kl ? ' (hlavní)' : ''}` : emailChybiHeslo(kl) ? `Zadat heslo: ${esc(nazevUctu(kl))}` : druhy ? 'Připojit druhý e-mail' : 'Připojit e-mail'}</button>`; }).join('')}
            <button data-act="zp-nastavit" data-k="datovka" ${dsNast.demo ? 'disabled' : ''}>${dsNast.demo ? 'Datovka: zkušební režim' : dsOk ? 'Přihlášení datovky' : dsChybiHeslo() ? 'Zadat heslo k datovce' : 'Připojit datovku'}</button></div>` : ''}</span></span></div>
    ${stav ? `<div class="zp-stav">${stav}</div>` : nacteno ? `<p class="muted zp-nacteno">${nacteno}.</p>` : ''}
    ${kanalyBezHesla().map(([kl, nazev]) => `<p class="hlaska demo"><span><b>${esc(nazev)}: v tomto počítači chybí heslo.</b> Připojení je nastavené, ale hesla se nepřenášejí zálohou ani kopií dat. Bez hesla nejde zprávy načíst.</span> <button class="btn" data-act="zp-nastavit" data-k="${kl}">Zadat heslo</button></p>`).join('')}
    ${(() => { const kon = (db.datovka?.zpravy || []).filter((m) => m.stav === 'nova' && !m.kos && zbyvaDniDatovky(m) <= 14); return kon.length && !view.zpKos ? `<p class="hlaska demo" id="ds-zachrana-pruh"><span><b>Pozor: ${kolik(kon.length, 'datová zpráva', 'datové zprávy', 'datových zpráv')} brzy zmizí z datové schránky (90 dnů).</b></span> <button class="btn" data-act="ds-zachranit-koncici" ${dsPracuje ? 'disabled' : ''}>Zaevidovat všechny končící datovky (${kon.length})</button></p>` : ''; })()}
    <div class="zp-lista"><span class="kanaly">${kanal('email', maDruhy ? esc(nazevUctu('email')) : 'E-mail', znackaKanalu('em'), db.email.zpravy)}${maDruhy ? kanal('email2', esc(nazevUctu('email2')), znackaKanalu('e2'), db.email2.zpravy) : ''}${kanal('datovka', 'Datovka', ZNACKA_KANALU.ds, db.datovka.zpravy)}</span>
      <span class="cipy">${cip('zp-jen-neprectene', 'zpJenNeprectene', 'Nepřečtené')}${cip('zp-jen-nove', 'zpJenNove', 'Bez spisu', 'Jen zprávy, které ještě nemají spis')}${cip('zp-jen-prilohy', 'zpJenPrilohy', 'S přílohou')}${cip('zp-jen-hvezda', 'zpJenHvezda', '★', 'Jen označené hvězdičkou')}</span>
      <input type="search" id="zp-hledat" value="${esc(view.zpHledat || '')}" placeholder="Hledat v poště" title="Podle odesílatele, předmětu, č. j. nebo ID schránky" aria-label="Hledat v poště"></div>
    <div class="posta-2"><div class="zpravy"><div class="zp-hromadne">${polozky.length ? `<label class="inline" style="margin:0" title="Označit vše${dalsi ? ' zobrazené' : ''}"><input type="checkbox" data-act-change="zp-vse" ${oznaceno && oznaceno === zobrazene.length ? 'checked' : ''}> ${oznaceno ? `označeno ${oznaceno}` : 'vše'}</label>` : ''}
        ${view.zpKos ? (polozky.length ? `<button class="btn" data-act="zp-obnovit" ${oznaceno ? '' : 'disabled'}>Obnovit označené</button><button class="btn" data-act="zp-vysypat">Vysypat koš</button>` : '')
          : `${oznaceno ? `<button class="btn ikona" data-act="zp-smazat" title="Přesunout označené do koše" aria-label="Přesunout označené do koše">${IKONA_KOS}</button>` : ''}
          ${neprectenychCelkem && !oznaceno ? `<button class="link" data-act="zp-prectene-vse" title="Označí všechny načtené zprávy jako přečtené">Označit vše přečtené (${neprectenychCelkem})</button>` : ''}`}
        <button class="link zp-do-kose" data-act="zp-kos">${view.zpKos ? '← Zpět na zprávy' : `Koš${vKosi ? ` (${vKosi})` : ''}`}</button></div>
      ${view.zpKos && polozky.length ? '<p class="muted zp-prazdno">Koš je jen v aplikaci. Ze schránky ani z datovky se nic nemaže.</p>' : ''}
      ${seznam ? seznam + dalsi : `<p class="muted zp-prazdno">${!k.email && !k.datovka && !(maDruhy && k.email2) ? 'Všechny kanály jsou vypnuté. Zapněte je tlačítky nahoře.' : view.zpKos ? 'Koš je prázdný.' : vse.length ? 'Žádné zprávy k zobrazení.' : 'Zatím nic načteno. Připojení schránek je pod ozubeným kolem, zprávy načtete tlačítkem nahoře.'}</p>`}</div>
      <div class="zpravy-ctecka" data-zpr="${esc(view.zpr || '')}">${seznam || vybrana ? ctecka : ''}</div></div>
    <p class="muted" style="margin-top:18px">U nové zprávy aplikace navrhne spis podle odesílatele, čísel jednacích a dřívějších spisů; do evidence se nic nezapíše, dokud návrh nepotvrdíte. „Založit spis“ přidělí nové číslo jednací, „Přiřadit k č. j.“ přidá zprávu jako další dokument do existujícího spisu. Zprávy tu zůstávají i po zaevidování. Datové zprávy se ve schránce po 90 dnech mažou.</p>`;
}

// kanaly, ktere maji vyplnene pripojeni, ale v tomto pocitaci k nim chybi heslo: [[klic, nazev]]
const kanalyBezHesla = () => [...EMAIL_UCTY.filter(emailChybiHeslo).map((kl) => [kl, `E-mail ${nazevUctu(kl)}`]), ...(dsChybiHeslo() ? [['datovka', 'Datová schránka']] : [])];
// proc tlacitko Nacist zpravy nema co nacist
function duvodBezNacteni() {
  const bezHesla = kanalyBezHesla().map(([, nazev]) => nazev);
  if (bezHesla.length) return `K načtení zpráv chybí v tomto počítači heslo (${bezHesla.join(', ')}).\n\nPřipojení je nastavené, ale hesla se nepřenášejí zálohou ani kopií dat: ukládají se jen v počítači, kde byla zadána. Zadejte heslo přes ozubené kolo vpravo nahoře.`;
  const pripojene = EMAIL_UCTY.some((kl) => emailNastaven(kl)) || dsNastavena();
  return pripojene ? 'Připojené kanály jsou vypnuté. Zapněte je tlačítky nad seznamem (E-mail, Datovka).' : 'Zatím není připojený e-mail ani datová schránka. Připojíte je přes ozubené kolo vpravo nahoře.';
}

Object.assign(akce, {
  'zp-menu': () => { view.zpMenu = !view.zpMenu; },
  'zp-dalsi': (d) => { view.zpLimit = (+d.n || ZPRAV_NAJEDNOU) + ZPRAV_NAJEDNOU * 2; },
  // z prehledu: rovnou na zadani hesla k danemu kanalu
  'heslo-zadat': (d) => akce['zp-nastavit']({ k: d.id }),
  'zp-kos': () => { view.zpKos = !view.zpKos; view.zpVyber = []; view.zpr = null; },
  'zp-prectene-vse': () => {
    const k = kanalyZprav();
    const maDruhy = emailNastaven('email2') || db.email2.zpravy.length > 0;
    const aktivni = KANALY_ZPRAV.filter((kl) => k[kl] && (kl !== 'email2' || maDruhy));
    const nazevKanalu = (kl) => (kl === 'datovka' ? 'Datová schránka' : maDruhy ? nazevUctu(kl) : 'E-mail');
    const poKanalech = aktivni.map((kl) => ({
      kl,
      nazev: nazevKanalu(kl),
      zpravy: (db[kl]?.zpravy || []).filter((m) => m.stav === 'nova' && !m.kos && !m.precteno),
    })).filter((x) => x.zpravy.length > 0);
    const celkem = poKanalech.reduce((s, x) => s + x.zpravy.length, 0);
    if (!celkem) { alert('V zapnutých kanálech nejsou žádné nepřečtené zprávy.'); return false; }
    const rozpis = poKanalech.map((x) => `• ${x.nazev}: ${x.zpravy.length}`).join('\n');
    const vypnute = KANALY_ZPRAV.filter((kl) => !k[kl] && (kl !== 'email2' || maDruhy));
    const poznVypnute = vypnute.length ? '\n\nVypnuté kanály zůstanou nezměněné.' : '';
    if (!confirm(`Označit ${kolik(celkem, 'nepřečtenou zprávu', 'nepřečtené zprávy', 'nepřečtených zpráv')} jako přečtené?\n\n${rozpis}${poznVypnute}`)) return false;
    for (const x of poKanalech) {
      for (const m of x.zpravy) m.precteno = true;
    }
    ulozit();
    if (typeof aktualizujOdznakPosty === 'function') aktualizujOdznakPosty();
  },
  'zp-smazat': () => {
    const klice = vyberZprav().filter((x) => zpravaPodleKlice(x) && !zpravaPodleKlice(x).m.kos);
    if (!klice.length || !confirm(`Přesunout ${kolik(klice.length, 'zprávu', 'zprávy', 'zpráv')} do koše?\n\nZmizí jen z přehledu v aplikaci. Ze schránky ani z datovky se nic nemaže a zaevidované dokumenty ve spisech zůstávají.`)) return false;
    for (const x of klice) zpravaPodleKlice(x).m.kos = true;
    if (klice.includes(view.zpr)) view.zpr = null;
    view.zpVyber = []; ulozit();
  },
  'zp-smazat-jednu': (d) => { const p = zpravaPodleKlice(d.klic); if (p) { p.m.kos = true; view.zpr = null; view.zpVyber = vyberZprav().filter((x) => x !== d.klic); ulozit(); } },
  'zp-obnovit-jednu': (d) => { const p = zpravaPodleKlice(d.klic); if (p) { delete p.m.kos; view.zpr = null; ulozit(); } },
  'zp-obnovit': () => { for (const x of vyberZprav()) { const p = zpravaPodleKlice(x); if (p) delete p.m.kos; } view.zpVyber = []; ulozit(); },
  'zp-vysypat': () => {
    // Zprava vedena mezi fakturami k uhrade, ktera jeste neni vyresena, se z kose nemaze: s ni by z prehledu
    // K uhrade bez upozorneni zmizela i nezaplacena faktura.
    const drzet = (m) => !!(m.uhrada && !m.uhrada.vyreseno);
    const vKosi = KANALY_ZPRAV.flatMap((kl) => db[kl].zpravy.filter((m) => m.kos));
    const pocet = vKosi.filter((m) => !drzet(m)).length, drzenych = vKosi.length - pocet;
    if (!pocet) { if (drzenych) alert(`V koši ${drzenych === 1 ? 'je jen zpráva vedená' : 'jsou jen zprávy vedené'} mezi fakturami k úhradě, které ještě nejsou vyřešené. Nejdřív je v přehledu K úhradě vyřešte nebo odeberte.`); return false; }
    if (!confirm(`Trvale odstranit ${kolik(pocet, 'zprávu', 'zprávy', 'zpráv')} z koše?\n\nV aplikaci se už nezobrazí ani po novém načtení. Ve schránce a v datovce zůstávají.${drzenych ? `\n\n${kolik(drzenych, 'zpráva v koši zůstane, protože je vedená', 'zprávy v koši zůstanou, protože jsou vedené', 'zpráv v koši zůstane, protože jsou vedené')} mezi nevyřešenými fakturami k úhradě.` : ''}`)) return false;
    // id odstranenych zprav si aplikace pamatuje, aby je pri pristim nacteni znovu nepridala
    for (const kl of KANALY_ZPRAV) {
      (db[kl].smazane ??= []).push(...db[kl].zpravy.filter((m) => m.kos && !drzet(m)).map((m) => (kl === 'datovka' ? m.id : m.mid)));
      db[kl].zpravy = db[kl].zpravy.filter((m) => !m.kos || drzet(m));
    }
    view.zpVyber = []; view.zpr = null; view.zpKos = drzenych > 0; ulozit();
  },
  'zp-kanal': (d) => { const k = kanalyZprav(); k[d.k] = !k[d.k]; ulozit(); },
  'zp-nastavit': (d) => { emailHlaska = ''; view = d.k === 'datovka' ? { tab: 'posta', pv: 'datovka', dsEdit: true } : { tab: 'posta', pv: 'email', emUcet: d.k, emEdit: true }; },
  'zp-stahnout': () => {
    const dni = +$('#zp-dni').value, k = kanalyZprav();
    const ucty = EMAIL_UCTY.filter((kl) => k[kl] && emailNastaven(kl));
    if (ucty.length) emailPrace('Připojuji se ke schránce…', () => nacistUcty(dni, ucty));
    else { emailHlaska = ''; alert(duvodBezNacteni()); }
    return false;
  },
  // jedine misto v Poste, kde se aplikace prihlasi do datove schranky; vypnuty kanal se zapne, aby byl vysledek videt
  'ds-stahnout': () => {
    if (!dsNastavena()) { dsHlaska = ''; alert(duvodBezNacteni()); return false; }
    const dni = Math.min(+$('#zp-dni').value, 90), k = kanalyZprav();
    if (!k.datovka) { k.datovka = true; ulozit(); }
    dsPrace('Připojuji se k datové schránce…', () => nacistDatovky(dni)).then(() => { if (!dsNast?.demo) dsZfoDoplnit(); });
    return false;
  },
});

document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.actChange === 'zp-jen-nove') { view.zpJenNove = e.target.checked; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'zp-jen-neprectene') { view.zpJenNeprectene = e.target.checked; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'zp-jen-hvezda') { view.zpJenHvezda = e.target.checked; render(); }
  if (e.target.dataset && e.target.dataset.actChange === 'zp-jen-prilohy') { view.zpJenPrilohy = e.target.checked; render(); }
  // pocet dni k nacteni se pamatuje do priste
  if (e.target.dataset && e.target.dataset.actChange === 'zp-dni') { db.posta.dniZprav = +e.target.value; ulozit(); }
  if (e.target.dataset && e.target.dataset.actChange === 'zp-vse') {
    view.zpVyber = e.target.checked ? [...document.querySelectorAll('.zp-vyber')].map((x) => x.dataset.klic) : [];
    render();
  }
});

// hledani v poste bez ztraty kurzoru (pamatuje se ve view.zpHledat)
document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'zp-hledat') {
    view.zpHledat = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const inp = document.getElementById('zp-hledat');
    if (inp) { inp.focus(); if (pos != null) inp.setSelectionRange(pos, pos); }
  }
});

// volba z nabidky Dalsi ji zavre
document.addEventListener('click', (e) => { if (e.target.closest?.('.ct-akce .menu button')) view.zpDalsiMenu = null; }, true);

// zaskrtnuti zpravy nebo hvezdicky v seznamu ji jen oznaci, neotevira ji
document.addEventListener('click', (e) => {
  const hv = e.target.closest && e.target.closest('button.zp-hvezda[data-hvezda]');
  if (hv) {
    e.stopPropagation();
    const p = zpravaPodleKlice(hv.dataset.hvezda);
    if (p) { p.m.hvezda = !p.m.hvezda; ulozit(); render(); }
    return;
  }
  if (!e.target.classList || !e.target.classList.contains('zp-vyber')) return;
  e.stopPropagation();
  const v = vyberZprav(), klic = e.target.dataset.klic;
  view.zpVyber = e.target.checked ? [...v.filter((x) => x !== klic), klic] : v.filter((x) => x !== klic);
  render();
}, true);
