// Scenar zasedani: podklad pro predsedajiciho (starostu), podle ktereho zasedani vede a body prednasi.
// Pripravuje se pred zasedanim z programu: ke kazdemu bodu „podklady“ (hesla, co se ma rict) a „slovo predsedajiciho“
// (text k precteni). Slovo jde napsat rucne nebo ho z nazvu bodu, podkladu a navrhu usneseni navrhne AI.
// Procesni vety (rozprava, hlasovani, vysledek) doplnuje aplikace sama. Nove pole bodu: podklady, scenar.
let scenarPracuje = false;
let scenarHlaska = '';
let scenarStav = null;

const druhBodu = (z, bod, i) => {
  const n = (bod.nazev || '').toLowerCase().replace(/^\s*([ivxlc]+|\d+)[.)]\s*/, '');
  if (i === 0 && n.startsWith('zahájení')) return 'zahajeni';
  if (/schválení programu|^program/.test(n)) return 'program';
  if (i === z.body.length - 1 && n.startsWith('závěr')) return 'zaver';
  if (/diskus|různé|ruzne/.test(n)) return 'diskuse';
  return 'vecny';
};

// vychozi slovo predsedajiciho, kdyz neni napsane vlastni
function vychoziSlovo(z, bod, i) {
  const druh = druhBodu(z, bod, i);
  const o = db.obec.nazev;
  // pocet pritomnych je znamy az na zasedani; pred nim zustava misto k doplneni
  const np = z.probehlo && pritomniClenove(z).length ? pritomniClenove(z).length : 0;
  const pritomno = np ? `${tvar(np, 'je přítomen', 'jsou přítomni', 'je přítomno')} ${kolik(np, 'člen', 'členové', 'členů')}` : 'je přítomno …… členů';
  const over = [z.overovatel1, z.overovatel2].map((id) => jmeno(id, z)).filter(Boolean);
  if (druh === 'zahajeni') {
    return [`Vážení členové zastupitelstva, vážení občané, zahajuji ${z.ustavujici ? 'ustavující' : `${z.cislo}.`} zasedání Zastupitelstva obce ${o}.`,
      'Zasedání bylo řádně svoláno a informace o jeho konání byla zveřejněna na úřední desce obecního úřadu nejméně sedm dní předem.',
      // usnasenischopnost se netvrdi naslepo: podle § 92 odst. 3 zakona o obcich je potreba nadpolovicni vetsina vsech clenu
      `Podle prezenční listiny ${pritomno} zastupitelstva z celkového počtu ${pocetClenu(z)}, ${!np ? 'zastupitelstvo [doplnit: je / není] usnášeníschopné' : np >= vetsina(z) ? 'zastupitelstvo je tedy usnášeníschopné' : `zastupitelstvo tedy není usnášeníschopné (je potřeba aspoň ${vetsina(z)}). Zasedání proto ukončuji; náhradní zasedání se bude konat do ${LHUTA_NAHRADNIHO} dnů`}.`,
      `Ověřovateli zápisu určuji ${over.length ? over.join(' a ') : '…… a ……'}, zapisovatelem ${z.zapisovatel || '……'}.`].join('\n');
  }
  if (druh === 'program') return 'Návrh programu dnešního zasedání byl zveřejněn v pozvánce. Ptám se, zda chce někdo program doplnit, změnit nebo některý bod vypustit.';
  if (druh === 'diskuse') return 'Otevírám diskusi. Prosím členy zastupitelstva i přítomné občany o jejich dotazy, připomínky a podněty.';
  if (druh === 'zaver') return 'Program dnešního zasedání byl vyčerpán. Děkuji všem za účast a zasedání končím v …… hodin.';
  return `Přistoupíme k bodu „${(bod.nazev || '').trim()}“.${bod.podklady?.trim() ? '' : ' [doplnit: o co jde a co se navrhuje]'}`;
}

// pokyny pro predsedajiciho (nectou se), podle druhu bodu
function pokynyBodu(z, bod, i) {
  const druh = druhBodu(z, bod, i);
  if (druh === 'zahajeni') return ['Před zahájením nechte kolovat prezenční listinu a spočítejte přítomné. Zastupitelstvo je usnášeníschopné, je-li přítomna nadpoloviční většina všech členů (§ 92 odst. 3 zákona o obcích).',
    'Zeptejte se, zda má někdo námitku proti zápisu z minulého zasedání. O námitkách člena zastupitelstva rozhoduje nejbližší zasedání (§ 95 odst. 2).'];
  if (druh === 'program') return ['O zařazení návrhů přednesených až na zasedání rozhoduje zastupitelstvo hlasováním (§ 94 odst. 2). Nejdřív dejte hlasovat o doplnění, potom o programu jako celku.'];
  if (druh === 'diskuse') return ['Podněty, které nejde vyřídit hned, si nechte zapsat do zápisu i s tím, kdo je vyřídí.'];
  if (druh === 'zaver') return [`Nahlaste zapisovateli čas ukončení. Zápis se pořizuje do ${LHUTA_ZAPISU} dnů a podepisují ho starosta nebo místostarosta a ověřovatelé (§ 95).`];
  return [];
}

function dokumentScenar(z) {
  const o = db.obec;
  const ramecek = 'border:1px solid #000;padding:6pt 9pt;margin:6pt 0';
  const pokyn = (t) => `<p style="font-size:10pt;margin-left:14pt"><i>${t}</i></p>`;
  const rec = (t) => String(t || '').split(/\n+/).filter((x) => x.trim()).map((x) => `<p style="font-size:12pt">${esc(x)}</p>`).join('');
  const body = z.body.map((bod, i) => {
    let h = `<h2 style="border-top:1px solid #000;padding-top:8pt">${nazevBodu(bod, i)}</h2>`;
    h += rec(bod.scenar?.trim() || vychoziSlovo(z, bod, i));
    if (bod.podklady?.trim() && bod.podklady.trim() !== (bod.scenar || '').trim()) h += `<p style="font-size:10pt;margin:4pt 0 2pt 14pt"><i>Podklady k bodu:</i></p><div style="font-size:10pt;font-style:italic;margin-left:14pt">${formatText(bod.podklady)}</div>`;
    h += pokynyBodu(z, bod, i).map(pokyn).join('');
    const hlasovana = bod.usneseni.filter((b) => b.navrh?.trim());
    for (const b of bod.usneseni) {
      const c = cisloUsneseni(z, b);
      if (b.nadpis) h += `<p style="margin-top:10pt"><b>${esc(b.nadpis)}</b></p>`;
      if (!c) continue;
      h += `<p style="font-size:12pt">Otevírám rozpravu. Má k ${hlasovana.length > 1 || b.nadpis ? 'tomuto návrhu' : 'tomuto bodu'} někdo dotaz, připomínku nebo jiný návrh?</p>`;
      h += pokyn('Slovo dejte nejdřív členům zastupitelstva, potom občanům. Zazní-li protinávrh, postupujte podle jednacího řádu (obvykle se hlasuje nejdřív o protinávrhu).');
      h += `<p style="font-size:12pt">Nikdo další se nehlásí, rozpravu končím a přečtu návrh usnesení:</p>
        <div style="${ramecek}"><p style="margin:0"><b>Návrh usnesení č. ${c}</b></p>${odstavce(b.navrh)}</div>
        <p style="font-size:12pt">Dávám hlasovat. Kdo je pro? Kdo je proti? Kdo se zdržel?</p>
        <p>Pro: ............ &nbsp;&nbsp; Proti: ............ &nbsp;&nbsp; Zdrželi se: ............</p>
        <p style="font-size:12pt">Konstatuji, že usnesení č. ${c} bylo přijato / nebylo přijato.</p>`;
      h += pokyn(`K přijetí je třeba nejméně ${vetsina(z)} hlasů, tedy nadpoloviční většina všech ${pocetClenu(z)} členů zastupitelstva (§ 87). Výsledek nahlaste zapisovateli.`);
    }
    return h;
  }).join('');
  return `
    <h1>Scénář zasedání</h1>
    <p class="center">podklad pro předsedajícího<br>${nazevZasedani(z)} Zastupitelstva obce ${esc(o.nazev)}, ${fmt(z.datum)}${z.cas ? ` od ${casHod(z.cas)}` : ''}${z.misto ? `<br>${esc(z.misto)}` : ''}</p>
    <p style="font-size:10pt"><i>Větším písmem je text, který předsedající říká nahlas. Kurzívou jsou pokyny, ty se nečtou. Místa označená tečkami a hranatými závorkami doplňte.</i></p>
    <p style="font-size:10pt"><i>Člen zastupitelstva, u něhož by mohl nastat střet zájmů, to oznámí před zahájením jednání o dané věci (§ 83 odst. 2). Občané obce mají právo vyjadřovat se na zasedání k projednávaným věcem v souladu s jednacím řádem (§ 16 odst. 2 písm. c)).</i></p>
    ${body}`;
}

// ---------- priprava scenare ----------
function vScenar(z) {
  const zi = db.zasedani.indexOf(z);
  const body = z.body.map((bod, i) => {
    const bp = `zasedani.${zi}.body.${i}`;
    const navrhy = bod.usneseni.filter((b) => b.navrh?.trim());
    return `<div class="bod">
      <div class="bod-head"><b>${nazevBodu(bod, i)}</b></div>
      ${navrhy.length ? `<p class="muted" style="margin:6px 0 0">${navrhy.map((b) => `Návrh usnesení č. ${cisloUsneseni(z, b)}: ${esc(b.navrh)}`).join('<br>')}</p>` : ''}
      <div class="ai-srovnani" style="margin-top:8px">
        <label style="margin:0">Podklady k bodu <span class="muted">(o co jde, částky, strany; stačí hesla)</span>${fmtLista(`${bp}.podklady`)}<textarea data-path="${bp}.podklady" data-fmt style="min-height:70px">${esc(bod.podklady)}</textarea></label>
        <label style="margin:0">Slovo předsedajícího <span class="muted">(co řekne nahlas)</span>${bod.scenarAi ? ' <span class="tag plain" style="font-size:11px;padding:1px 6px;vertical-align:middle">navrhla AI</span>' : ''}<textarea data-path="${bp}.scenar" style="min-height:70px" placeholder="${esc(vychoziSlovo(z, bod, i))}">${esc(bod.scenar)}</textarea></label>
      </div></div>`;
  }).join('');
  const prazdnych = z.body.filter((b) => !b.scenar?.trim()).length;
  return `
    <div class="between noprint"><button class="btn" data-act="scenar-zavrit">← Zpět na zasedání</button>
      <span><button class="btn" data-act="scenar-ai" ${scenarPracuje ? 'disabled' : ''} title="${aiNast?.maKlic ? 'AI napíše slovo předsedajícího k bodům, kde zatím chybí' : 'Nejdřív zadejte klíč k Google Gemini v záložce Nastavení'}">${scenarPracuje ? 'AI pracuje…' : 'Navrhnout slovo s AI'}</button>
        <button class="btn primary" data-act="scenar-dokument">Zobrazit scénář</button></span></div>
    ${scenarPracuje && scenarStav ? vAiProgress(scenarStav, '', 'scenar') : (scenarHlaska ? `<p class="hlaska" style="margin-top:12px">${esc(scenarHlaska)}</p>` : '')}
    <p class="eyebrow" style="margin-top:18px">Zasedání č. ${esc(z.cislo)}/${rok(z.datum)}</p>
    <h1 style="margin-bottom:6px">Scénář pro předsedajícího</h1>
    <p class="muted" style="max-width:820px">Podklad, podle kterého starosta zasedání vede. Ke každému bodu napište, co má zaznít, nebo jen hesla do podkladů a nechte slovo navrhnout AI. Kde slovo necháte prázdné, použije se text naznačený šedě v poli. Věty k rozpravě, čtení návrhu usnesení a hlasování doplní aplikace sama. Do zápisu se odsud nic nepřenáší.</p>
    <div class="card">${body || '<p class="muted">Zasedání zatím nemá žádný bod programu.</p>'}</div>
    <p class="muted">${prazdnych ? `Vlastní slovo chybí u ${prazdnych} ${zCisla(z.body.length)} ${tvar(z.body.length, 'bodu', 'bodů', 'bodů')}. ` : ''}AI doplňuje jen prázdná pole a vaše texty nepřepisuje. Text od AI si před zasedáním přečtěte: může se mýlit a údaje, které v podkladech nejsou, má označit „[doplnit: …]“.</p>`;
}

const SCENAR_POKYNY = `Jsi zkušený starosta malé české obce a připravuješ si, co řekneš na zasedání zastupitelstva. Dostaneš program zasedání: u každého bodu název, podklady (hesla zapisovatele), případné poznámky a návrhy usnesení.

Ke každému bodu, který má v podkladech "napsat": true, napiš „slovo předsedajícího“: krátký úvod k bodu, který starosta přednese nahlas před rozpravou.
- 2 až 6 vět, mluvená spisovná čeština, první osoba, srozumitelně i pro občany v sále. Žádné odrážky ani formátování, jen prostý text; odstavce odděl novým řádkem.
- Řekni, o co v bodu jde, proč se projednává a co se navrhuje. Uveď podstatné údaje z podkladů: částky, názvy, jména, parcelní čísla, termíny. Všechny konkrétní údaje z podkladů zachovej přesně.
- Nic si nevymýšlej. Co k srozumitelnému uvedení bodu chybí, označ přímo v textu jako „[doplnit: co]“.
- Návrh usnesení necituj doslova, jen řekni, co se navrhuje schválit; přesné znění starosta přečte zvlášť.
- Nepiš věty o rozpravě, hlasování ani o výsledku hlasování, ty jsou ve scénáři zvlášť.
- U bodu typu zahájení, schválení programu, diskuse nebo závěr napiš obvyklou krátkou formulaci a použij údaje o zasedání; počet přítomných, pokud není v podkladech, nech jako „……“.
- Neuváděj paragrafy ani právní výklad.

Odpověz POUZE jedním JSON objektem: {"body":[{"id":"<id bodu>","slovo":"<text>"}]}
Vrať jen body, které mají "napsat": true.`;

function podkladyScenare(z) {
  return {
    obec: db.obec.nazev, starosta: starosta(z),
    zasedani: { cislo: z.cislo, ustavujici: !!z.ustavujici, datum: z.datum, zacatek: z.cas, misto: z.misto },
    clenuZastupitelstva: pocetClenu(z), zapisovatel: z.zapisovatel, overovatele: [z.overovatel1, z.overovatel2].map((id) => jmeno(id, z)).filter(Boolean),
    body: z.body.map((bod, i) => {
      const obsahSpisu = typeof obsahSpisuProAi === 'function' ? obsahSpisuProAi(bod) : [];
      return {
        id: bod.id, poradi: i + 1, nazev: bod.nazev, napsat: !bod.scenar?.trim(), podklady: bod.podklady || '', poznamky: bod.rozprava || '',
        ...(obsahSpisu.length ? { obsahSpisu } : {}),
        podbody: bod.usneseni.map((b) => ({ nadpis: b.nadpis, text: b.text || '', navrhUsneseni: b.navrh || '' })),
      };
    }),
  };
}

Object.assign(akce, {
  'scenar-otevrit': () => { view.scenar = true; scenarHlaska = ''; return 'nahoru'; },
  'scenar-zavrit': () => { delete view.scenar; },
  'scenar-dokument': () => {
    const z = aktualni();
    otevritDokument({ nazev: `Scenar-${z.cislo}-${rok(z.datum)}`, html: dokumentScenar(z), pozn: 'Pracovní podklad pro předsedajícího, nezveřejňuje se.' });
    return 'nahoru';
  },
  'scenar-ai': () => {
    const z = aktualni();
    if (!aiNast?.maKlic) { alert('Nejdřív zadejte klíč k Google Gemini v záložce Nastavení (AI asistent pro zápisy).'); return false; }
    const prazdne = z.body.filter((b) => !b.scenar?.trim());
    if (!prazdne.length) { alert('Slovo předsedajícího je vyplněné u všech bodů. AI doplňuje jen prázdná pole; které má napsat znovu, to nejdřív vymažte.'); return false; }
    const prilohy = typeof aiPrilohyZasedani === 'function' ? aiPrilohyZasedani(z) : [];
    const boduSeSpisy = z.body.filter((b) => Array.isArray(b.spisy) && b.spisy.length).length;
    const varovaniPodklady = (prilohy.length || boduSeSpisy)
      ? `\n\nPozor: odešlou se také ${[
        prilohy.length ? `přiložené podklady bodů (${prilohy.length})` : '',
        boduSeSpisy ? `obsah připojených spisů (u ${kolik(boduSeSpisy, 'bodu', 'bodů', 'bodů')})` : '',
      ].filter(Boolean).join(' a ')}.`
      : '';
    if (!confirm(`Odeslat program zasedání č. ${z.cislo} do Google Gemini?\n\nOdejdou názvy bodů, podklady, poznámky a návrhy usnesení.${varovaniPodklady}\n\nAI napíše slovo předsedajícího k ${kolik(prazdne.length, 'bodu', 'bodům', 'bodům')}, kde zatím chybí.`)) return false;
    scenarPracuje = true; scenarHlaska = 'AI píše slovo předsedajícího…'; scenarStav = { procent: 5, text: scenarHlaska, cekani: false }; render();
    aiVolatStream({ pokyny: SCENAR_POKYNY, zadani: JSON.stringify(podkladyScenare(z), null, 1), prilohy }, (s) => { scenarStav = s; scenarHlaska = s.text; }, 'scenar').then((v) => {
      let n = 0;
      // zasedani se hleda znovu podle id: data se mezitim mohla nacist znovu (prace na vice pocitacich)
      const ted = db.zasedani.find((x) => x.id === z.id);
      for (const x of (ted && Array.isArray(v && v.body) ? v.body : []).filter((y) => y && typeof y === 'object')) {
        const bod = ted.body.find((b) => b.id === x.id), text = typeof x.slovo === 'string' ? x.slovo.trim() : '';
        // jen prazdna pole: co mezitim uzivatel napsal, zustava
        if (bod && text && !bod.scenar?.trim()) { bod.scenar = text; bod.scenarAi = true; n += 1; }
      }
      ulozit();
      scenarHlaska = `AI doplnila slovo k ${kolik(n, 'bodu', 'bodům', 'bodům')}${v._model ? ` (model ${v._model})` : ''}. Texty si přečtěte a upravte.`;
    }).catch((e) => { scenarHlaska = e.message; }).finally(() => { scenarPracuje = false; scenarStav = null; render(); });
    return false;
  },
});
