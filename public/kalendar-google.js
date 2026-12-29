// Propojeni s Google Kalendarem: aplikace si v uctu Google zalozi vlastni kalendar a po zmenach do nej sama prenasi
// polozky sveho kalendare (jednosmerne, z aplikace do Googlu). Pripojeni a prenos dela server (gkalendar.js).
// V datech je jen db.gkalendar { kalendar (id zalozeneho kalendare, spolecne pro vsechny pocitace), popisy }.
let gkStav = null;          // stav pripojeni ze serveru
let gkHlaska = '';
let gkPracuje = false;
let gkOdeslano = null;      // otisk naposledy prenesenych polozek
let gkCekaSouhlas = null;   // casovac cekani na souhlas v prohlizeci
const GK_PRODLEVA = 20000;  // jak dlouho po posledni zmene se ceka s prenosem

DOPLNKY_DAT.push(() => { db.gkalendar ??= {}; db.gkalendar.kalendar ??= ''; db.gkalendar.popisy ??= false; });

// Stav propojeni je videt jen v karte exportu u kalendare: jinde se kvuli nemu stranka na pozadi neprekresluje
// (prekresleni by uzivateli pod rukama zavrelo rozbalene pole nebo vratilo rozepsany text).
const gkPrekresli = () => { if (db && view.kalExport) render(); };
const nactiGk = () => api('/api/gkalendar/stav').then((s) => { gkStav = s; gkPrvniPrenos(); gkPrekresli(); }).catch(() => {});
// vyvojova verze a zkopirovana slozka dat do skutecneho kalendare neprenaseji (hlida to i server)
const gkPripojeno = () => !!(gkStav && gkStav.pripojeno && !gkStav.vyvoj && !gkStav.jinaSlozkaDat);
// Nepovedeny prenos se zkusi znovu sam, s rostoucim odstupem; potom az po dalsi zmene dat nebo pri pravidelne kontrole.
const GK_ZNOVU = [60000, 300000, 900000];
let gkChyb = 0;

function gkPolozky() {
  const [od, doDne] = obdobiExportu();
  const polozky = kalendarPolozky(od, doDne);
  if (!db.gkalendar.popisy) for (const p of polozky) delete p.popis;
  return { od, polozky };
}

// Prenos do Googlu. rucne = uzivatel stiskl tlacitko; opakovani = dalsi pokus po chybe.
async function gkPrenest(rucne, opakovani) {
  if (gkPracuje || !gkPripojeno() || !db) return;
  const { od, polozky } = gkPolozky();
  const otisk = JSON.stringify([db.gkalendar.kalendar, polozky]);
  if (!rucne && otisk === gkOdeslano) return;
  if (!opakovani) gkChyb = 0;
  gkPracuje = true; gkHlaska = ''; gkPrekresli();
  try {
    const v = await api('/api/gkalendar/prenos', { kalendar: db.gkalendar.kalendar, nazev: nazevObceCely(), od, polozky });
    gkStav = v.stav; gkOdeslano = otisk; gkChyb = 0;
    if (v.kalendar !== db.gkalendar.kalendar) { db.gkalendar.kalendar = v.kalendar; gkOdeslano = JSON.stringify([v.kalendar, polozky]); ulozit(); }
  } catch (e) {
    // Otisk se po chybe neuklada: prenos se nepovedl, takze stejna data cekaji na dalsi pokus (driv se uz neposlala,
    // dokud se v aplikaci neco nezmenilo, a kalendar v Googlu zustal po vypadku internetu treba cele dny pozadu).
    gkHlaska = e.message;
    await nactiGk();
    const cekat = window.GK_ZNOVU_ZKOUSKA || GK_ZNOVU;
    if (gkChyb < cekat.length && gkPripojeno()) { clearTimeout(gkCasovac); gkCasovac = setTimeout(() => gkPrenest(false, true), cekat[gkChyb]); }
    gkChyb += 1;
  }
  gkPracuje = false; gkPrekresli();
}

// Automaticky prenos: chvili po spusteni a potom vzdy chvili po posledni zmene dat. Polozky kalendare se pocitaji
// az ve chvili prenosu (jednou), ne prubezne na pozadi; kdyz jsou stejne jako pri minulem prenosu, nic se neposila.
let gkCasovac = null, gkPoSpusteni = false;
function gkNaplanuj(prodleva = window.GK_PRODLEVA_ZKOUSKA ?? GK_PRODLEVA) {
  clearTimeout(gkCasovac);
  gkCasovac = setTimeout(() => {
    // rozepsana zmena se nejdriv ulozi a bezici prenos dobehne
    if (ulozeniCeka || gkPracuje) { gkNaplanuj(Math.max(1000, Math.min(prodleva, 3000))); return; }
    gkPrenest(false);
  }, prodleva);
}
PO_ZMENE.push(() => { if (gkPripojeno()) gkNaplanuj(); });
// prvni prenos po spusteni: jakmile jsou nactena data i stav pripojeni
function gkPrvniPrenos() { if (!gkPoSpusteni && db && gkPripojeno()) { gkPoSpusteni = true; gkNaplanuj(); } }
DOPLNKY_DAT.push(gkPrvniPrenos);
// obdobi prenosu se posouva s kalendarem (od zacatku minuleho mesice): obcas se proto prenos zkusi i bez zmeny dat
setInterval(() => { if (gkPripojeno() && db) gkNaplanuj(); }, 6 * 3600 * 1000);

function vGoogleKalendar() {
  if (!gkStav) { nactiGk(); return '<p class="muted" style="margin-top:10px">Načítám stav propojení…</p>'; }
  const s = gkStav;
  const hlaska = gkHlaska ? `<p class="hlaska" id="gk-hlaska">${esc(gkHlaska)}</p>` : '';
  if (s.vyvoj) return '<h3 style="margin-top:14px">Propojení s Google Kalendářem</h3><p class="muted" style="margin-top:6px">Vývojová verze se ke Google Kalendáři nepřipojuje, aby zkušební data neskončila ve skutečném kalendáři.</p>';
  if (s.pripojeno && s.jinaSlozkaDat) return `<h3 style="margin-top:14px">Propojení s Google Kalendářem <span class="tag warn" id="gk-stav">pozastaveno</span></h3>
    <p style="margin-top:6px">Tato složka dat je kopie složky, ve které byl Google Kalendář připojen. Aby kopie nepřepsala skutečný kalendář, nic se odsud nepřenáší. Chcete-li přenášet z této složky, kalendář odpojte a připojte znovu.</p>
    ${hlaska}<p><button class="btn" data-act="gk-odpojit">Odpojit</button></p>`;
  if (s.pripojeno) {
    const p = s.posledni;
    const kdy = p ? new Date(p.cas).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    return `<h3 style="margin-top:14px">Propojení s Google Kalendářem <span class="tag ok" id="gk-stav">připojeno</span></h3>
      <p style="margin-top:6px">Aplikace přenáší kalendář sama do kalendáře „${esc(nazevObceCely())}“ ve vašem účtu Google, vždy chvíli po změně. Přenos je jednosměrný: co v Google Kalendáři v tomto kalendáři změníte ručně, aplikace při dalším přenosu přepíše.</p>
      <p class="muted" id="gk-posledni">${gkPracuje ? 'Přenáším…' : p ? (p.chyba ? `Poslední přenos ${kdy} se nepovedl: ${esc(p.chyba)}${gkChyb && gkChyb <= GK_ZNOVU.length ? ' Aplikace to za chvíli zkusí znovu sama.' : ''}` : `Poslední přenos ${kdy}: ${kolik(p.celkem, 'položka', 'položky', 'položek')}${p.pridano || p.zmeneno || p.smazano ? ` (přidáno ${p.pridano}, změněno ${p.zmeneno}, smazáno ${p.smazano})` : ', beze změn'}.`) : 'Zatím nic přeneseno.'}</p>
      ${p && !p.chyba && p.vynechano ? `<p class="hlaska" id="gk-vynechano">${kolik(p.vynechano, 'položka se nepřenesla', 'položky se nepřenesly', 'položek se nepřeneslo')}, protože ${p.vynechano === 1 ? 'má' : 'mají'} neplatné datum nebo čas: ${esc((p.vynechane || []).join('; '))}${p.vynechano > (p.vynechane || []).length ? ' a další' : ''}. Opravte ${p.vynechano === 1 ? 'ji' : 'je'} v kalendáři aplikace.</p>` : ''}
      ${p && !p.chyba && p.odmitnuto ? `<p class="hlaska" id="gk-odmitnuto">Google odmítl ${kolik(p.odmitnuto, 'položku', 'položky', 'položek')}: ${esc(p.odmitnuti || '')}</p>` : ''}
      ${hlaska}
      <label class="inline"><input type="checkbox" data-path="gkalendar.popisy" data-rr ${db.gkalendar.popisy ? 'checked' : ''}> Přenášet i podrobnosti položek (popisy, například od koho je dokument)</label>
      <p><button class="btn primary" data-act="gk-prenest" ${gkPracuje ? 'disabled' : ''}>Přenést teď</button> <button class="btn" data-act="gk-odpojit">Odpojit</button></p>
      <p class="muted">Do Googlu se posílají názvy položek kalendáře (zasedání, termíny, lhůty spisů s věcí, úkoly, splatnosti). Kalendář v Googlu nesdílejte veřejně. Na dalším počítači se propojení zapíná zvlášť; kalendář zůstane společný.</p>`;
  }
  return `<h3 style="margin-top:14px">Propojení s Google Kalendářem</h3>
    <p style="margin-top:6px">Po připojení aplikace sama přenáší kalendář do vlastního kalendáře „${esc(nazevObceCely())}“ ve vašem účtu Google, vždy chvíli po změně. Do jiných kalendářů účtu nevidí a nezasahuje.</p>
    ${s.posledni?.chyba ? `<p class="hlaska">${esc(s.posledni.chyba)}</p>` : ''}${hlaska}
    <details ${s.clientId ? '' : 'open'} style="margin:10px 0"><summary><b>Jednorázová příprava u Googlu (asi 10 minut)</b></summary>
      <ol class="muted" style="margin:8px 0 0;padding-left:20px">
        <li>Otevřete <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">console.cloud.google.com</a>, přihlaste se účtem, ve kterém má kalendář být, a založte nový projekt (například „Obec kalendář“).</li>
        <li>APIs &amp; Services → Library → vyhledejte „Google Calendar API“ → Enable.</li>
        <li>Google Auth Platform → Get started: název aplikace, váš e-mail, Audience „External“, Create.</li>
        <li>Data Access → Add or remove scopes → ručně vložte <code>https://www.googleapis.com/auth/calendar.app.created</code> → Update → Save.</li>
        <li>Audience → <b>Publish app</b> (stav „In production“). Ve stavu „Testing“ by propojení každých 7 dní vypršelo.</li>
        <li>Clients → Create client → typ <b>Desktop app</b> → Create. Zobrazené Client ID a Client secret vložte sem.</li>
      </ol>
      <p class="muted">Při prvním připojení Google nejspíš ukáže varování, že aplikace není ověřená: je to vaše vlastní aplikace, pokračujte přes „Rozšířené“ → „Přejít na…“. Názvy v konzoli Google občas mění; postup je podle stavu z prosince 2026.</p></details>
    <div class="row"><label style="flex:2">Client ID<input type="text" id="gk-id" value="${esc(s.clientId)}" placeholder="….apps.googleusercontent.com" autocomplete="off"></label>
      <label>Client secret<input type="password" id="gk-tajne" placeholder="${s.maTajne ? 'uloženo, stačí nechat prázdné' : ''}" autocomplete="off"></label></div>
    <p><button class="btn primary" data-act="gk-pripojit" ${gkCekaSouhlas ? 'disabled' : ''}>${gkCekaSouhlas ? 'Čekám na souhlas v prohlížeči…' : 'Připojit ke Google Kalendáři'}</button>
      ${gkCekaSouhlas ? '<button class="link" data-act="gk-zrusit">zrušit</button>' : ''}</p>
    <p class="muted">Otevře se prohlížeč s přihlášením ke Googlu. Heslo ke Googlu aplikace nevidí; Client secret a oprávnění se ukládají šifrovaně jen v tomto počítači${s.sifrovani ? '' : ' (v tomto prostředí jen do paměti)'}.</p>`;
}

function gkKonecCekani() { clearInterval(gkCekaSouhlas); gkCekaSouhlas = null; }

Object.assign(akce, {
  'gk-pripojit': () => {
    gkHlaska = '';
    api('/api/gkalendar/pripojit', { clientId: $('#gk-id').value, clientSecret: $('#gk-tajne').value }).then((v) => {
      window.open(v.url, '_blank', 'noopener');
      gkKonecCekani();
      const zacatek = Date.now();
      gkCekaSouhlas = setInterval(async () => {
        await nactiGk();
        if (gkPripojeno()) { gkKonecCekani(); gkOdeslano = null; gkPrekresli(); gkPrenest(true); } else if (Date.now() - zacatek > 15 * 60000) { gkKonecCekani(); gkPrekresli(); }
      }, 2000);
      nactiGk();
    }).catch((e) => { gkHlaska = e.message; render(); });
    return false;
  },
  'gk-zrusit': () => { gkKonecCekani(); },
  'gk-prenest': () => { gkPrenest(true); return false; },
  'gk-odpojit': () => {
    if (!confirm('Odpojit Google Kalendář?\n\nAplikace přestane kalendář přenášet a oprávnění u Googlu zruší. Kalendář s dosavadními položkami v účtu Google zůstane; smazat ho můžete tam.')) return false;
    api('/api/gkalendar/odpojit', {}).then((s) => { gkStav = s; gkHlaska = ''; gkOdeslano = null; render(); }).catch((e) => { gkHlaska = e.message; render(); });
    return false;
  },
});

PO_SPUSTENI.push(() => { nactiGk(); });
