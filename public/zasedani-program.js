// Jednoduchy editor programu zasedani: prehledne pridani, odebrani a posouvani bodu (tlacitky i pretazenim),
// rychle pridani podbodu nebo navrhu usneseni bez nutnosti prochazet dlouhe rozpravy a hlasovani.
let progTahIndex = null;

function vProgramEditor(z) {
  const zi = db.zasedani.indexOf(z);
  const p = `zasedani.${zi}`;

  const bodyHtml = z.body.map((bod, bi) => {
    const bp = `${p}.body.${bi}`;
    const podbodyHtml = (bod.usneseni || []).map((b, pi) => {
      const pp = `${bp}.usneseni.${pi}`;
      const maNavrh = !!b.navrh?.trim();
      const cisloU = maNavrh ? cisloUsneseni(z, b) : null;
      return `<div class="prog-pod" id="prog-u-${b.id}">
        <div class="prog-pod-radek">
          <span class="podbod-c">${bi + 1}.${pi + 1}</span>
          <span class="tag ${maNavrh ? 'ok' : 'plain'}" style="white-space:nowrap">${maNavrh ? `usnesení č. ${cisloU}` : 'podbod'}</span>
          <input type="text" data-path="${pp}.nadpis" value="${esc(b.nadpis)}" placeholder="${maNavrh ? 'Podnadpis usnesení (nepovinné)' : 'Název podbodu'}">
          ${!maNavrh ? `<button class="btn" data-act="prog-na-usneseni" data-i="${bi}" data-j="${pi}" title="Doplní text návrhu usnesení">+ Usnesení</button>` : ''}
          <button class="btn" data-act="pod-nahoru" data-i="${bi}" data-j="${pi}" ${pi === 0 ? 'disabled' : ''} title="Posunout podbod nahoru">↑</button>
          <button class="btn" data-act="pod-dolu" data-i="${bi}" data-j="${pi}" ${pi === bod.usneseni.length - 1 ? 'disabled' : ''} title="Posunout podbod dolů">↓</button>
          <button class="link" data-act="pod-smazat" data-i="${bi}" data-j="${pi}">smazat</button>
        </div>
        ${maNavrh || view.progOtevreneUsn === b.id ? `<div class="prog-usn-pole">
          <textarea data-path="${pp}.navrh" data-rr placeholder="Návrh usnesení (nechte prázdné, pokud jde jen o podbod bez hlasování)">${esc(b.navrh)}</textarea>
        </div>` : ''}
      </div>`;
    }).join('');

    const infoRozprava = bod.rozprava?.trim() ? `<span class="muted" style="font-size:12px" title="Bod už má zapsaný průběh projednání">· má text v zápisu</span>` : '';

    return `<div class="prog-bod" data-prog-bod="${bi}" draggable="true">
      <div class="prog-bod-hlava">
        <span class="prog-madlo" title="Přetažením změníte pořadí bodu">⋮⋮</span>
        <b class="prog-cislo">${bi + 1}.</b>
        <input type="text" data-path="${bp}.nazev" value="${esc(bod.nazev)}" placeholder="Název bodu programu">
        <button class="btn" data-act="bod-nahoru" data-i="${bi}" ${bi === 0 ? 'disabled' : ''} title="Posunout bod nahoru">↑</button>
        <button class="btn" data-act="bod-dolu" data-i="${bi}" ${bi === z.body.length - 1 ? 'disabled' : ''} title="Posunout bod dolů">↓</button>
        <button class="link" data-act="bod-smazat" data-i="${bi}">smazat</button>
      </div>
      ${podbodyHtml ? `<div class="prog-podbody">${podbodyHtml}</div>` : ''}
      <div class="prog-akce">
        <button class="btn" data-act="prog-pridat-podbod" data-i="${bi}">+ Podbod</button>
        <button class="btn" data-act="prog-pridat-usneseni" data-i="${bi}">+ Usnesení</button>
        ${infoRozprava}
      </div>
    </div>`;
  }).join('');

  const pocetUsn = z.body.reduce((s, b) => s + (b.usneseni || []).filter((u) => u.navrh?.trim()).length, 0);
  const pocetPod = z.body.reduce((s, b) => s + (b.usneseni || []).length, 0);

  return `
    <div class="between noprint">
      <button class="btn" data-act="program-zavrit">← Zpět na zasedání</button>
      <span>
        <button class="btn" data-act="prog-rozeslat" title="Pozvánka zastupitelům přes SMS nebo e-mailem s podklady">Rozeslat</button>
        <button class="btn" data-act="scenar-otevrit" title="Podklad pro předsedajícího: co k bodům říct, rozprava, návrhy usnesení a hlasování">Scénář</button>
        <button class="btn" data-act="dokument" data-typ="pozvanka">Pozvánka</button>
        <button class="btn primary" data-act="dokument" data-typ="zapis">Zápis</button>
      </span>
    </div>
    <p class="eyebrow" style="margin-top:18px">Zasedání č. ${esc(z.cislo)}/${rok(z.datum)}${z.datum ? ` · ${fmt(z.datum)}` : ''}</p>
    <div class="between" style="flex-wrap:wrap;gap:10px">
      <h1 style="margin:0">Program zasedání</h1>
      <span class="muted">${kolik(z.body.length, 'bod', 'body', 'bodů')} · ${kolik(pocetPod, 'podbod', 'podbody', 'podbodů')} · ${kolik(pocetUsn, 'usnesení', 'usnesení', 'usnesení')}</span>
    </div>
    <p class="muted" style="margin:6px 0 16px">Jednoduchá úprava struktury programu bez dlouhých rozprav a hlasování. Body lze přidávat, odebírat a posouvat šipkami nebo přetažením za <b>⋮⋮</b>. Všechny změny se hned propisují do pozvánky i zápisu.</p>
    <div class="card" id="prog-seznam">
      ${bodyHtml || '<p class="muted">Program zatím nemá žádný bod. Přidejte první níže.</p>'}
      <div class="prog-novy">
        <input type="text" id="prog-novy-nazev" placeholder="Název nového bodu programu (potvrďte Enterem nebo tlačítkem)…">
        <button class="btn primary" data-act="prog-pridat-bod">+ Přidat bod</button>
      </div>
    </div>`;
}

Object.assign(akce, {
  'program-otevrit': () => { view.program = true; delete view.scenar; return 'nahoru'; },
  'program-zavrit': () => { delete view.program; delete view.progOtevreneUsn; },
  'prog-rozeslat': () => { delete view.program; delete view.progOtevreneUsn; view.rozeslat = true; view.zasKrok = 2; return 'nahoru'; },
  'prog-pridat-bod': () => {
    const inp = $('#prog-novy-nazev');
    const nazev = (inp?.value || '').trim();
    aktualni().body.push({ id: uid(), nazev, rozprava: '', usneseni: [], prilohy: [], spisy: [] });
    if (inp) inp.value = '';
    ulozit();
    setTimeout(() => {
      const pole = $('#prog-novy-nazev');
      if (pole && nazev) pole.focus();
      else {
        const vstupy = document.querySelectorAll('#prog-seznam .prog-bod-hlava input');
        if (vstupy.length) vstupy[vstupy.length - 1].focus();
      }
    }, 0);
  },
  'prog-pridat-podbod': (d) => {
    const b = novyPodbod();
    aktualni().body[+d.i].usneseni.push(b);
    delete view.progOtevreneUsn;
    ulozit();
    setTimeout(() => { document.querySelector(`#prog-u-${b.id} input`)?.focus(); }, 0);
  },
  'prog-pridat-usneseni': (d) => {
    const b = novyPodbod({ navrh: `Zastupitelstvo obce ${db.obec.nazev} ` });
    aktualni().body[+d.i].usneseni.push(b);
    view.progOtevreneUsn = b.id;
    ulozit();
    setTimeout(() => {
      const ta = document.querySelector(`#prog-u-${b.id} textarea`);
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    }, 0);
  },
  'prog-na-usneseni': (d) => {
    const b = aktualni().body[+d.i].usneseni[+d.j];
    if (!b.navrh?.trim()) b.navrh = `Zastupitelstvo obce ${db.obec.nazev} `;
    view.progOtevreneUsn = b.id;
    ulozit();
    setTimeout(() => {
      const ta = document.querySelector(`#prog-u-${b.id} textarea`);
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    }, 0);
  },
});

// Enter v poli pro novy bod ho rovnou prida
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.id === 'prog-novy-nazev') {
    e.preventDefault();
    if (!e.target.value.trim()) return;
    akce['prog-pridat-bod']();
    render();
  }
});

// Pretazeni bodu programu (drag & drop)
document.addEventListener('dragstart', (e) => {
  const el = e.target.closest && e.target.closest('.prog-bod[data-prog-bod]');
  if (!el) return;
  if (e.target.closest && e.target.closest('input, textarea, button')) { e.preventDefault(); return; }
  progTahIndex = +el.dataset.progBod;
  el.classList.add('tah');
  if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(progTahIndex)); }
});
document.addEventListener('dragover', (e) => {
  if (progTahIndex === null) return;
  const el = e.target.closest && e.target.closest('.prog-bod[data-prog-bod]');
  if (!el) return;
  e.preventDefault();
  document.querySelectorAll('.prog-bod.cil-tahu').forEach((x) => { if (x !== el) x.classList.remove('cil-tahu'); });
  if (+el.dataset.progBod !== progTahIndex) el.classList.add('cil-tahu');
});
document.addEventListener('drop', (e) => {
  if (progTahIndex === null) return;
  const el = e.target.closest && e.target.closest('.prog-bod[data-prog-bod]');
  const od = progTahIndex;
  progTahIndex = null;
  document.querySelectorAll('.prog-bod.tah, .prog-bod.cil-tahu').forEach((x) => x.classList.remove('tah', 'cil-tahu'));
  if (!el) return;
  e.preventDefault();
  const cil = +el.dataset.progBod;
  if (od === cil || !aktualni()) return;
  const body = aktualni().body;
  const [presunuty] = body.splice(od, 1);
  body.splice(cil, 0, presunuty);
  ulozit();
  render();
});
document.addEventListener('dragend', () => {
  progTahIndex = null;
  document.querySelectorAll('.prog-bod.tah, .prog-bod.cil-tahu').forEach((x) => x.classList.remove('tah', 'cil-tahu'));
});
