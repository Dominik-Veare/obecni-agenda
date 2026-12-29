// Hledani v textu priloh spisu. Text drzi sluzba (texty.js), rozhrani se jen zepta, ktera slova jsou v kterem souboru.
// Odpoved prijde chvili po napsani: seznam se nejdriv ukaze podle evidence a pak se doplni.
let textyNalezy = { dotaz: '', dok: {} };
let textyCeka = '', textyCasovac = null, textyStav = null;
const slovaDotazu = (dotaz) => bezDiakritiky(dotaz).split(/\s+/).filter(Boolean);
const klicDotazu = (dotaz) => slovaDotazu(dotaz).join(' ');

function hledejVPrilohach(dotaz) {
  const klic = klicDotazu(dotaz);
  if (klic === textyCeka) return;
  textyCeka = klic;
  clearTimeout(textyCasovac);
  if (klic.length < 2) { textyNalezy = { dotaz: klic, dok: {} }; return; }
  textyCasovac = setTimeout(async () => {
    let dok;
    try { dok = await api('/api/texty/hledat', { slova: slovaDotazu(dotaz) }); } catch (e) { if (textyCeka === klic) textyCeka = ''; return; }
    if (textyCeka !== klic) return;
    textyNalezy = { dotaz: klic, dok };
    if (!Object.keys(dok).length) return;
    if (view.hledat) render(); else if ($('#posta-seznam')) $('#posta-seznam').innerHTML = vSeznamSpisu();
  }, 200);
}
const nalezyDokumentu = (d, dotaz) => (textyNalezy.dotaz === klicDotazu(dotaz) && textyNalezy.dok[d.id] || []).filter((s) => (d.soubory || []).includes(s.nazev));
const slovoVPriloze = (z, i, dotaz) => z.dokumenty.some((d) => nalezyDokumentu(d, dotaz).some((s) => s.slova.includes(i)));
// u spisu nalezeneho az podle prilohy rict, ve kterem souboru to je
function ukazkaZPriloh(z, dotaz, evidence, slova) {
  const chybi = slova.flatMap((s, i) => (evidence.includes(s) ? [] : [i]));
  if (!chybi.length) return '';
  const pocet = (s) => s.slova.filter((i) => chybi.includes(i)).length;
  const nej = z.dokumenty.flatMap((d) => nalezyDokumentu(d, dotaz)).sort((a, b) => pocet(b) - pocet(a))[0];
  return nej ? `<br><span class="muted ukazka-prilohy">v příloze <b>${esc(nej.nazev)}</b>${nej.ukazka ? `: ${zvyrazni(nej.ukazka, dotaz)}` : ''}</span>` : '';
}

async function nactiStavTextu() { try { textyStav = await (await fetch('/api/texty/stav')).json(); } catch (e) { textyStav = null; } }
PO_SPUSTENI.push(nactiStavTextu);
function vStavTextu() {
  const s = textyStav;
  return `<details id="texty-stav" ${view.textyOtevreno ? 'open' : ''}><summary>Hledání uvnitř příloh</summary>
    <p class="muted">Hledání ve spisech prochází i text příloh: PDF, Word, Excel, e-maily a naskenované listy. Text se čte jen v tomto počítači a nikam se neposílá. U skenů se rozpoznává strojově, takže některá slova mohou chybět, zvlášť v rukopisu; u dlouhých skenů se čte prvních 30 stran.</p>
    ${s ? `<p>Přečteno <b>${s.precteno}</b>${s.zeSkenu ? `, z toho skenů <b>${s.zeSkenu}</b>` : ''}${s.bezTextu ? `, bez čitelného textu <b>${s.bezTextu}</b>` : ''}${s.bezi ? `, právě se čte dalších <b>${s.zbyva}</b>` : ''}. <button class="link" data-act="texty-obnovit">Obnovit údaj</button></p>` : ''}</details>`;
}
document.addEventListener('toggle', (e) => {
  if (e.target.id !== 'texty-stav' || view.textyOtevreno === e.target.open) return;
  view.textyOtevreno = e.target.open;
  if (e.target.open) nactiStavTextu().then(render);
}, true);
akce['texty-obnovit'] = () => { nactiStavTextu().then(render); return false; };
