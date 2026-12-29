// Pozvanka na zasedani pres SMS. Aplikace SMS sama neposila (nema k tomu sluzbu ani telefon): pripravi kratky text
// a cisla prijemcu, ktera jde zkopirovat nebo predat aplikaci pro SMS v pocitaci (odkaz sms:), a rozeslani zapise k zasedani.
// Nova pole: clen.telefon, z.smsText (upraveny text), zaznam v z.rozeslano ma info „SMS“.
const telefonCisty = (t) => String(t || '').replace(/[\s().-]/g, '');
// cislo s predvolbou (+420…, 00420…, 420…) nebo ceske devitimistne; jine delky (preklep, cislo bez predvolby jineho statu)
// za platne neplati, protoze by z nich vzniklo cislo, na ktere SMS nedojde
const platnyTelefon = (t) => /^(\+\d{9,15}|00\d{9,15}|420\d{9}|\d{9})$/.test(telefonCisty(t));
// mezinarodni tvar pro odkaz sms: (ceske devitimistne cislo dostane predvolbu)
const telefonMezinarodni = (t) => { const c = telefonCisty(t); return c.startsWith('+') ? c : c.startsWith('00') ? `+${c.slice(2)}` : c.length === 9 ? `+420${c}` : `+${c}`; };

const smsBezDiakritiky = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[„“”]/g, '"').replace(/[–—]/g, '-');
DOPLNKY_DAT.push(() => { for (const c of db.zastupitele) c.telefon ??= ''; });

function textSms(z) {
  const body = z.body.map((b) => b.nazev.trim()).filter((n) => n && !/^(zahájení|závěr)/i.test(n.replace(/^\s*([IVXLC]+|\d+)[.)]\s*/, '')));
  return `Zasedani ZO ${db.obec.nazev} c. ${z.cislo}: ${fmt(z.datum)}${z.cas ? ` v ${z.cas}` : ''}${z.misto ? `, ${z.misto}` : ''}.${body.length ? ` Program: ${body.join('; ')}.` : ''} ${starosta()}, starosta`;
}
// SMS bez diakritiky ma 160 znaku (delsi se deli po 153), s diakritikou 70 (po 67). Znaky ^ { } [ ] \ ~ | zabiraji
// v zakladni abecede SMS dve mista; zpetny apostrof v ni neni vubec a prepne zpravu na 70 znaku.
function delkaSms(text) {
  const prosty = /^[\x20-\x5F\x61-\x7E\n\r]*$/.test(text);
  const n = text.length, jedna = prosty ? 160 : 70, cast = prosty ? 153 : 67;
  const mist = prosty ? n + (text.match(/[\^{}[\]\\~|]/g) || []).length : n;
  return { n, prosty, zprav: mist <= jedna ? 1 : Math.ceil(mist / cast) };
}

function vSmsRozeslani(z) {
  const p = `zasedani.${db.zasedani.indexOf(z)}`;
  const sCislem = db.zastupitele.filter((c) => platnyTelefon(c.telefon)), bez = db.zastupitele.filter((c) => !platnyTelefon(c.telefon));
  const vychozi = smsBezDiakritiky(textSms(z));
  const text = z.smsText?.trim() ? z.smsText : vychozi;
  const d = delkaSms(text);
  if (view.smsVyberZ !== z.id) { view.smsVyber = {}; view.smsVyberZ = z.id; }
  const vyber = (view.smsVyber ??= {});
  const vybrani = sCislem.filter((c) => vyber[c.id] !== false);
  const rucneUpraveno = !!(z.smsText?.trim() && z.smsText !== vychozi);
  return `<div class="card noprint ${objeveni('sms-rozeslani')}" id="sms-rozeslani"><h2>Pozvánka přes SMS</h2>
    <p style="margin:12px 0 4px"><b>Příjemci</b></p>
    <div>${sCislem.map((c) => `<label class="inline"><input type="checkbox" class="sms-komu" value="${c.id}" ${vyber[c.id] === false ? '' : 'checked'}> ${esc(c.jmeno)} <span class="muted">${esc(String(c.telefon).trim())}</span></label>`).join('') || '<span class="muted">Žádný zastupitel nemá vyplněný telefon.</span>'}</div>
    ${bez.length ? `<p class="muted" id="sms-bez">Bez telefonu: ${bez.map((c) => esc(c.jmeno)).join(', ')}. Čísla doplníte v záložce Nastavení.</p>` : ''}
    <label>Text SMS<textarea id="sms-text" data-path="${p}.smsText" data-rr style="min-height:90px">${esc(text)}</textarea></label>
    <p class="muted" id="sms-delka" style="margin:4px 0 0">${d.n} znaků, ${kolik(d.zprav, 'zpráva', 'zprávy', 'zpráv')} SMS${d.prosty ? '' : ' (text obsahuje diakritiku nebo zvláštní znaky, do jedné SMS se pak vejde jen 70 znaků)'}.
      ${d.prosty ? '' : '<button class="link" data-act="sms-bez-diakritiky">odstranit diakritiku</button> '}
      ${rucneUpraveno ? '<button class="link" data-act="sms-vychozi">vrátit navržený text</button>' : ''}</p>
    ${rucneUpraveno ? '<p class="muted" id="sms-rucni-pozn" style="margin:4px 0 0">Text SMS je ručně upravený — pokud se změní datum, čas nebo místo zasedání, nepřepíše se automaticky.</p>' : ''}
    <p><button class="btn primary" data-act="sms-kopirovat" data-co="text">Zkopírovat text</button>
      <button class="btn" data-act="sms-kopirovat" data-co="cisla" ${vybrani.length ? '' : 'disabled'}>Zkopírovat čísla</button>
      ${vybrani.length ? '<button class="btn" id="sms-odkaz" data-act="sms-otevrit">Otevřít v aplikaci pro SMS</button>' : ''}
      <button class="btn" data-act="sms-zapsat" ${vybrani.length ? '' : 'disabled'}>Zapsat, že SMS odešly</button></p>
    ${view.smsHlaska ? `<p class="hlaska" id="sms-hlaska">${esc(view.smsHlaska)}</p>` : ''}
    <p class="muted">Aplikace SMS sama neodesílá. Text a čísla zkopírujte do telefonu, nebo je tlačítkem předejte aplikaci pro SMS v počítači (ve Windows „Propojení s telefonem“, pokud ji máte spárovanou s mobilem). Po odeslání rozeslání zapište, ať je u zasedání vidět, kdy a komu pozvánka šla. Pozvánka zastupitelům nenahrazuje vyvěšení na úřední desce (§ 93 odst. 1 zákona o obcích); způsob svolání členů si ověřte v jednacím řádu.</p>
  </div>`;
}

document.addEventListener('change', (e) => {
  if (!e.target.classList || !e.target.classList.contains('sms-komu')) return;
  const z = aktualni();
  if (z && view.smsVyberZ !== z.id) { view.smsVyber = {}; view.smsVyberZ = z.id; }
  (view.smsVyber ??= {})[e.target.value] = e.target.checked; render();
});

// adresa pro aplikaci SMS: vybrana cisla v mezinarodnim tvaru a text tak, jak je prave napsany
function odkazSms() {
  const lide = db.zastupitele.filter((c) => platnyTelefon(c.telefon) && (view.smsVyber || {})[c.id] !== false);
  const pole = $('#sms-text');
  return `sms:${lide.map((c) => telefonMezinarodni(c.telefon)).join(',')}?body=${encodeURIComponent(pole ? pole.value : '')}`;
}

Object.assign(akce, {
  'sms-vychozi': () => { delete aktualni().smsText; ulozit(); },
  'sms-bez-diakritiky': () => {
    const z = aktualni();
    const pole = $('#sms-text');
    const puvodni = pole ? pole.value : (z.smsText?.trim() ? z.smsText : smsBezDiakritiky(textSms(z)));
    z.smsText = smsBezDiakritiky(puvodni);
    ulozit();
  },
  // okno aplikace na adresu sms: samo neprejde; adresu preda systemu hlavni proces (main.js)
  'sms-otevrit': () => { window.open(odkazSms(), '_blank', 'noopener'); return false; },
  'sms-kopirovat': (d) => {
    const co = d.co === 'cisla' ? db.zastupitele.filter((c) => platnyTelefon(c.telefon) && (view.smsVyber || {})[c.id] !== false).map((c) => telefonMezinarodni(c.telefon)).join(', ') : $('#sms-text').value;
    const hotovo = (dobre) => { view.smsHlaska = dobre ? (d.co === 'cisla' ? 'Čísla jsou ve schránce.' : 'Text SMS je ve schránce.') : 'Kopírování se nepovedlo, označte text a zkopírujte ho ručně.'; render(); };
    (navigator.clipboard ? navigator.clipboard.writeText(co) : Promise.reject()).then(() => hotovo(true)).catch(() => hotovo(false));
    return false;
  },
  'sms-zapsat': () => {
    const z = aktualni();
    const lide = db.zastupitele.filter((c) => platnyTelefon(c.telefon) && (view.smsVyber || {})[c.id] !== false);
    if (!lide.length || !confirm(`Zapsat k zasedání č. ${z.cislo}, že pozvánka dnes odešla jako SMS ${kolik(lide.length, 'zastupiteli', 'zastupitelům', 'zastupitelům')}?\n\n${lide.map((c) => c.jmeno).join(', ')}\n\nAplikace SMS neodesílá, jen to zapíše.`)) return false;
    const ted = new Date();
    (z.rozeslano ??= []).push({ datum: dnes(), cas: `${pad(ted.getHours())}:${pad(ted.getMinutes())}`, komu: lide.map((c) => c.jmeno), prilohy: [], info: 'SMS, zapsáno ručně' });
    view.smsHlaska = 'Rozeslání SMS je zapsané u zasedání.'; ulozit();
  },
});
