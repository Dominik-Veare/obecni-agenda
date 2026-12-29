// Zapis a usneseni pro web: aplikace navrhne, ktere osobni udaje skryt, uzivatel vyber projde a potvrdi.
// Navrhy hleda podle tvaru textu a podle jmen z evidenci (poplatnici, posta). Uplnost nezarucuje, proto se dokument
// neda vyvesit ani ulozit, dokud uzivatel nepotvrdi, ze text precetl; po zmene textu se potvrzuje znovu.
// z.web = { nechat: [texty, ktere maji zustat], skryt: [texty pridane rucne], overeno: { typ: otisk textu } }
const WEB_VERZE = { 'zapis-web': 'zapis', 'usneseni-web': 'usneseni' };
const jeProWeb = (typ) => !!WEB_VERZE[typ];
const SKRYTO = '[osobní údaj]';
const webZasedani = (z) => z.web || { nechat: [], skryt: [], overeno: {} };
const regText = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PRED = '(?<![\\p{L}\\d])', ZA = '(?![\\p{L}\\d])';

// Tvary jmena v padech (zdroj regularniho vyrazu). Staci pro bezna ceska jmena; neobvykle tvary doplni uzivatel.
function tvaryJmena(slovo) {
  const w = regText(slovo), bez = (n) => regText(slovo.slice(0, -n));
  if (/á$/.test(slovo)) return `${bez(1)}(?:á|é|ou)`;
  if (/ý$/.test(slovo)) return `${bez(1)}(?:ý|ého|ému|ém|ým|é)`;
  if (/í$/.test(slovo)) return `${bez(1)}(?:í|ího|ímu|ím)`;
  if (/ka$/.test(slovo)) return `(?:${bez(1)}(?:a|y|u|o|ou|ovi)|${bez(2)}ce)`;
  if (/a$/.test(slovo)) return `${bez(1)}(?:a|y|i|u|o|ou|ovi|e|ě)`;
  if (/e$/.test(slovo)) return `${bez(1)}(?:e|i|í|ho|mu|m)`;
  const koncovky = '(?:a|u|e|ě|i|ovi|em|ům|ové|ů)?';
  if (/.[^aeiouyáéíóúůýě]e[kclr]$/.test(slovo)) return `(?:${w}${koncovky}|${regText(slovo.slice(0, -2) + slovo.slice(-1))}(?:a|u|e|i|ovi|em|ům|ové|ů))`;
  return `${w}${koncovky}`;
}
const KRESTNI = ('Adam Adéla Alena Alois Alžběta Andrea Anežka Aneta Anna Antonín Barbora Blanka Bohumil Božena Dagmar Dana Daniel Daniela David Denisa Dominik Eliška Emil Eva František Filip Gabriela Hana Helena Irena Iva Ivan Ivana Iveta Ivo Jakub Jan Jana Jaromír Jaroslav Jaroslava Jindřich Jiří Jiřina Jitka Josef Kamil Karel Karolína Kateřina Klára Kristýna Květa Ladislav Lenka Leoš Libor Libuše Lubomír Lucie Luboš Ludmila Lukáš Marcela Marek Marie Markéta Marta Martin Martina Matěj Michaela Michal Milada Milan Milena Miloslav Miloš Miluše Miroslav Miroslava Monika Naděžda Natálie Nikola Oldřich Olga Ondřej Otakar Patrik Pavel Pavla Pavlína Petr Petra Radek Radka Renata René Richard Robert Roman Romana Rostislav Rudolf Růžena Simona Soňa Stanislav Stanislava Šárka Šimon Štěpán Tereza Tomáš Vendula Veronika Věra Vladimír Vlasta Vít Vítězslav Viktor Vlastimil Vojtěch Václav Zdeněk Zdeňka Zuzana').split(' ');
const TITULY = '(?:(?:Mgr|Ing|Bc|MUDr|JUDr|PhDr|RNDr|MVDr|PaedDr|doc|prof|arch)\\.\\s*)';
const VELKE = '\\p{Lu}\\p{Ll}+(?:-\\p{Lu}\\p{Ll}+)?';
const OSLOVENI = '(?:[Pp]an|[Pp]aní|[Pp]ana|[Pp]anu|[Pp]anem|[Pp]ánem|[Pp]ánů|p\\.|[Ss]lečn(?:a|y|ě|u|ou)|[Mm]anžel(?:é|ů|ům|y|a|ka|ce|ku|kou)?|[Rr]odin(?:a|y|ě|u|ou))';

const slovaJmena = (jm) => String(jm || '').split(',')[0].split(/\s+/).filter((s) => /^\p{Lu}\p{Ll}+(-\p{Lu}\p{Ll}+)?$/u.test(s));
// jmena lidi z evidenci; firmy, urady a obce se vynechaji
const JE_ORGANIZACE = /s\.\s?r\.\s?o|a\.\s?s\.|spol\b|z\.\s?s\.|o\.\s?p\.\s?s|úřad|obec|město|městys|kraj|ministerstv|soud|policie|správa|svaz|sdružení|škola|pojišťovna|banka|fond|agentura|inspekce|ředitelství|\d/i;
const jeKrestni = (s) => KRESTNI.includes(s);
// [{ krestni, prijmeni }]; v seznamu poplatniku byva prijmeni i na prvnim miste. Odesilatele posty se berou jen s beznym
// krestnim jmenem, jinak by se skryvala i slova z nazvu jako „Obyvatelé ulice Ke mlýnu“.
function znamaJmena() {
  const out = new Map(), posta = db.posta.zaznamy.flatMap((s) => [s.odesilatel, s.adresat, ...(s.dokumenty || []).map((x) => x.kdo)]);
  for (const [jm, zPosty] of [...db.poplatky.poplatnici.map((p) => [p.jmeno, false]), ...posta.map((k) => [k, true])]) {
    const cele = String(jm || '').trim();
    if (!cele || JE_ORGANIZACE.test(cele)) continue;
    const s = slovaJmena(cele).filter((x) => x.length > 2);
    if (s.length < 2 || s.length > 3 || (zPosty && !s.some(jeKrestni))) continue;
    const obracene = jeKrestni(s.at(-1)) && !jeKrestni(s[0]);
    out.set(s.join(' '), obracene ? { krestni: s.at(-1), prijmeni: s[0] } : { krestni: s[0], prijmeni: s.at(-1) });
  }
  return [...out.values()];
}

// vzory pro cely dokument: [druh, regularni vyraz]
function vzoryUdaju(z) {
  const tel = '(?:\\+420[ \\u00a0]?)?[2-7]\\d{2}[ \\u00a0]?\\d{3}[ \\u00a0]?\\d{3}';
  const v = [
    ['rodné číslo', /(?<![\d/])\d{2}[0-35-8]\d[0-3]\d\/\d{3,4}(?!\d)/gu],
    ['číslo účtu', /(?<!\d)(?:\d{1,6}-)?\d{6,10}\/\d{4}(?!\d)/gu],
    ['e-mail', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu],
    ['telefon', new RegExp(`(?<![\\d/-])(?<!\\d[ \\u00a0])${tel}(?![\\d/])(?![ \\u00a0]\\d)(?!(?:,\\d{1,2})?[ \\u00a0]*(?:Kč|korun|,-))`, 'gu')],
    ['datum narození', /(?:nar(?:ozen(?:a|á|ý|ého|é|ému|ou)?|\.)|datum narození:?)\s*(?:dne\s*)?\d{1,2}\.\s?\d{1,2}\.\s?\d{4}/giu],
    ['adresa', new RegExp(`(?:[Tt]rvale\\s+)?(?:[Bb]ytem|[Bb]ydliště[m:]?|[Bb]ydlící(?:ho|mu|m)?|[Tt]rvalý(?:m)? pobyt(?:em)?)\\s+[^,;()\\n]{3,60}?\\d+(?:/\\d+)?(?!\\d)(?:,\\s*(?:\\d{3}\\s?\\d{2}\\s+)?${VELKE}(?:\\s\\d{1,2}(?!\\d))?)?`, 'gu')],
    ['adresa', new RegExp(`${PRED}č\\.?\\s?p\\.\\s?\\d+(?:/\\d+)?(?!\\d)`, 'gu')],
  ];
  const nazev = (db.obec.nazev || '').trim();
  if (nazev) v.push(['adresa', new RegExp(`${PRED}${regText(nazev)}\\s\\d{1,3}(?:/\\d+)?(?![\\d.])`, 'gu')]);
  for (const s of znamaJmena()) {
    const krestni = tvaryJmena(s.krestni), prijmeni = tvaryJmena(s.prijmeni);
    v.push(['jméno', new RegExp(`${PRED}(?:${TITULY}*(?:${krestni}|${regText(s.krestni[0])}\\.)\\s+)?${prijmeni}(?:\\s+${krestni})?${ZA}`, 'gu')]);
  }
  v.push(['jméno', new RegExp(`${PRED}${OSLOVENI}\\s+${TITULY}*(${VELKE}(?:\\s+${VELKE})?)`, 'gu')]);
  v.push(['jméno', new RegExp(`${PRED}${TITULY}+(${VELKE}(?:\\s+${VELKE})?)`, 'gu')]);
  v.push(['jméno', new RegExp(`${PRED}((?:${KRESTNI.map(tvaryJmena).join('|')})\\s+${VELKE})`, 'gu')]);
  return v;
}

// Zastupitele, zapisovatel a udaje uradu se neskryvaji.
function vyjimkyUdaju(z) {
  const lide = [...slozeni(z), ...db.zastupitele].map((c) => c.jmeno).concat(z.zapisovatel || '').map(slovaJmena).filter((s) => s.length);
  const verejni = lide.map((s) => ({ prijmeni: new RegExp(`^${tvaryJmena(s.at(-1))}$`, 'u'), krestni: new RegExp(`^(?:${tvaryJmena(s[0])}|${s[0][0]}\\.)$`, 'u') }));
  const holy = (t) => String(t || '').toLowerCase().replace(/\s|č\.?p\./g, '');
  const urad = [db.obec.email, db.obec.telefon, ucetObce()].map(holy).filter(Boolean);
  const cp = [db.obec.adresa, db.obec.mistoZasedani, z.misto].map((a) => /č\.?\s?p\.?\s?(\d+)/i.exec(a || '')?.[1]).filter(Boolean);
  return (druh, text) => {
    if (druh === 'jméno') {
      const s = text.replace(new RegExp(`^${OSLOVENI}\\s+`, 'u'), '').replace(new RegExp(TITULY, 'gu'), '').trim().split(/\s+/);
      if (s.length === 1) return verejni.some((x) => x.prijmeni.test(s[0]));
      return verejni.some((x) => (x.krestni.test(s[0]) && x.prijmeni.test(s[1])) || (x.krestni.test(s[1]) && x.prijmeni.test(s[0])))
        // „pan Doubíček Navrhl…“ se nestava, ale „paní Kamenová Zastupitelstvo“ na konci radku ano
        || (new RegExp(`^${OSLOVENI}\\s`, 'u').test(text) && !KRESTNI.some((k) => new RegExp(`^${tvaryJmena(k)}$`, 'u').test(s[0])) && verejni.some((x) => x.prijmeni.test(s[0])));
    }
    if (druh === 'adresa') return cp.includes(/(\d+)(?:\/\d+)?$/.exec(text)?.[1]) && !/byt|bydl|pobyt/i.test(text);
    return urad.includes(holy(text)) || urad.includes(holy(text).replace('+420', ''));
  };
}

const textyUzly = (html) => {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const w = document.createTreeWalker(tmp, NodeFilter.SHOW_TEXT), uzly = [];
  while (w.nextNode()) uzly.push(w.currentNode);
  return { tmp, uzly };
};

// [{ text, druh, pocet, okoli }] navrhy ke skryti v zapisu (usneseni jsou jeho soucasti)
function navrhySkryti(z) {
  const { uzly } = textyUzly(dokument(z, 'zapis')), vzory = vzoryUdaju(z), vyjimka = vyjimkyUdaju(z), out = new Map();
  for (const u of uzly) {
    const t = u.data, nalezy = [];
    for (const [druh, re] of vzory) for (const m of t.matchAll(re)) {
      const text = m[0].trim();
      if (text && !vyjimka(druh, text)) nalezy.push({ od: m.index, konec: m.index + m[0].length, text, druh });
    }
    let konec = -1;
    for (const n of nalezy.sort((a, b) => a.od - b.od || b.konec - a.konec)) {
      if (n.od < konec) continue;
      konec = n.konec;
      const mam = out.get(n.text);
      if (mam) mam.pocet += 1;
      else out.set(n.text, { text: n.text, druh: n.druh, pocet: 1, okoli: [t.slice(Math.max(0, n.od - 45), n.od), t.slice(n.konec, n.konec + 45)] });
    }
  }
  return [...out.values()];
}
const skryteTexty = (z) => [...navrhySkryti(z).map((n) => n.text).filter((t) => !webZasedani(z).nechat.includes(t)), ...webZasedani(z).skryt];

function skryjVHtml(html, texty) {
  const vse = [...new Set(texty)].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!vse.length) return { html, pocet: 0 };
  // hranice slova jen tam, kde text zacina nebo konci pismenem ci cislici
  const re = new RegExp(vse.map((t) => `${/^[\p{L}\d]/u.test(t) ? PRED : ''}${regText(t).replace(/\s+/g, '\\s+')}${/[\p{L}\d]$/u.test(t) ? ZA : ''}`).join('|'), 'gu');
  const { tmp, uzly } = textyUzly(html);
  let pocet = 0;
  for (const u of uzly) u.data = u.data.replace(re, () => { pocet += 1; return SKRYTO; });
  return { html: tmp.innerHTML, pocet };
}

function dokumentWeb(z, typ) {
  const zaklad = typ === 'usneseni-web' ? verzeVr(dokument(z, 'usneseni')) : dokument(z, 'zapis', true);
  const { html, pocet } = skryjVHtml(zaklad, skryteTexty(z));
  return `${html}<p style="margin-top:30px;font-size:10pt"><i>${pocet
    ? 'Zveřejněna je upravená verze dokumentu z důvodu ochrany osobních údajů. Úplné znění je k nahlédnutí na obecním úřadě.'
    : 'Podepsaný originál dokumentu je uložen na obecním úřadě.'}</i></p>`;
}

const webOvereno = (d) => {
  const z = db.zasedani.find((x) => x.id === d.zasedaniId);
  return !!z && webZasedani(z).overeno?.[d.typ] === sanonOtiskTextu(d.html);
};
const webNahled = (html) => html.replaceAll(SKRYTO, `<mark class="web-skryto">${SKRYTO}</mark>`);

function vWebKontrola(d) {
  const z = db.zasedani.find((x) => x.id === d.zasedaniId);
  if (!z) return '';
  const w = webZasedani(z), navrhy = navrhySkryti(z), hotovo = webOvereno(d), skryto = navrhy.filter((n) => !w.nechat.includes(n.text)).length + w.skryt.length;
  return `<div class="card noprint web-kontrola" id="web-kontrola">
    <h2>Osobní údaje ${hotovo ? '<span class="tag ok">zkontrolováno</span>' : '<span class="tag warn">čeká na vaši kontrolu</span>'}</h2>
    <p class="muted">Zaškrtnuté údaje se ve verzi pro web nahradí textem „${SKRYTO}“. Výběr platí pro zápis i usnesení, původní zápis se nezmění. Aplikace nemusí najít všechno, celý text si proto přečtěte.</p>
    ${navrhy.length ? `<ul class="list web-navrhy">${navrhy.map((n, i) => `<li><label class="inline"><input type="checkbox" data-web-navrh="${i}" ${w.nechat.includes(n.text) ? '' : 'checked'}><span><b>${esc(n.text)}</b> <span class="muted">${n.druh}${n.pocet > 1 ? `, ${n.pocet}×` : ''}</span><br><span class="muted">…${esc(n.okoli[0])}<b>${esc(n.text)}</b>${esc(n.okoli[1])}…</span></span></label></li>`).join('')}</ul>` : '<p>Podle tvaru textu a jmen z evidence aplikace nic nenašla.</p>'}
    ${w.skryt.length ? `<p><b>Přidáno ručně:</b> ${w.skryt.map((t, i) => `${esc(t)} <button type="button" class="link" data-act="web-odebrat" data-i="${i}">odebrat</button>`).join(', ')}</p>` : ''}
    <div class="row" style="align-items:flex-end"><label style="flex:3">Skrýt i tento text (přesně jak je v dokumentu)<input type="text" id="web-dalsi" autocomplete="off"></label>
      <p style="flex:1;margin:0 0 6px"><button type="button" class="btn" data-act="web-pridat">Skrýt</button></p></div>
    ${view.webHlaska ? `<p class="hlaska">${esc(view.webHlaska)}</p>` : ''}
    <label class="inline" style="margin-top:10px"><input type="checkbox" id="web-overeno" ${hotovo ? 'checked' : ''}> <span>Přečetl(a) jsem celý text níže a může na web${skryto ? ` (skryto ${kolik(skryto, 'údaj', 'údaje', 'údajů')})` : ''}</span></label>
    ${hotovo ? '' : '<p class="muted">Vyvěšení, uložení a kopírování se odemkne po potvrzení. Když se text zápisu změní, potvrdíte ho znovu.</p>'}
  </div>`;
}

function zmenWeb(zmena) {
  const d = view.dokument, z = db.zasedani.find((x) => x.id === d.zasedaniId);
  z.web ??= { nechat: [], skryt: [], overeno: {} };
  zmena(z.web, z, d);
  d.html = dokument(z, d.typ);
  ulozit();
}
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!view.dokument || !jeProWeb(view.dokument.typ)) return;
  if (el.dataset?.webNavrh !== undefined) {
    zmenWeb((w, z) => {
      const t = navrhySkryti(z)[+el.dataset.webNavrh]?.text;
      w.nechat = el.checked ? w.nechat.filter((x) => x !== t) : [...w.nechat, t];
    });
    render();
  } else if (el.id === 'web-overeno') {
    zmenWeb((w, z, d) => { w.overeno = { ...w.overeno, [d.typ]: el.checked ? sanonOtiskTextu(d.html) : '' }; });
    render();
  }
});
Object.assign(akce, {
  'web-pridat': () => {
    const t = $('#web-dalsi').value.trim(), d = view.dokument;
    if (t.length < 2) return false;
    const z = db.zasedani.find((x) => x.id === d.zasedaniId);
    const nalezeno = skryjVHtml(dokument(z, 'zapis'), [t]).pocet;
    view.webHlaska = nalezeno ? '' : `Text „${t}“ v zápisu není. Zkontrolujte přesné znění, třeba pád nebo velké písmeno.`;
    $('#web-dalsi').value = '';
    if (nalezeno) zmenWeb((w) => { if (!w.skryt.includes(t)) w.skryt.push(t); });
  },
  'web-odebrat': (d) => { zmenWeb((w) => w.skryt.splice(+d.i, 1)); },
});
