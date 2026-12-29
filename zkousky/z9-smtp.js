// odeslani e-mailu pres sluzbu aplikace proti mistnimu napodobenemu serveru odchozi posty (nic neodchazi ven)
const net = require('net');
const fs = require('fs');
const path = require('path');
const { PORT_SMTP, spustServer, novaData, vychozi, ok, rovno, hlavni, pozadavek } = require('./spolecne');
hlavni(async () => {
  console.log('Z9 odchozi posta (mistni napodobeny server)');
  const spojeni = [];   // zaznam kazdeho spojeni: { prikazy: [], data: '' }
  const obsluha = (s) => {
    const z = { adresa: s.localAddress, prikazy: [], data: '' };
    spojeni.push(z);
    let vData = false, zbytek = '';
    s.write('220 napodobenina ESMTP\r\n');
    s.on('data', (c) => {
      zbytek += c.toString('utf8');
      for (;;) {
        if (vData) {
          const k = zbytek.indexOf('\r\n.\r\n');
          if (k < 0) return;
          z.data = zbytek.slice(0, k); zbytek = zbytek.slice(k + 5); vData = false;
          s.write('250 OK prijato\r\n');
          continue;
        }
        const k = zbytek.indexOf('\r\n');
        if (k < 0) return;
        const radek = zbytek.slice(0, k); zbytek = zbytek.slice(k + 2);
        z.prikazy.push(radek);
        const p = radek.toUpperCase();
        if (p.startsWith('EHLO')) s.write('250-napodobenina\r\n250 AUTH PLAIN LOGIN\r\n');      // STARTTLS se nenabizi
        else if (p.startsWith('STARTTLS')) s.write('502 prikaz neni podporovan\r\n');
        else if (p.startsWith('AUTH PLAIN')) s.write('235 OK\r\n');
        else if (p.startsWith('AUTH LOGIN')) s.write('334 VXNlcm5hbWU6\r\n');
        else if (p.startsWith('MAIL FROM') || p.startsWith('RCPT TO')) s.write('250 OK\r\n');
        else if (p === 'DATA') { vData = true; s.write('354 pokracujte\r\n'); }
        else if (p === 'QUIT') { s.write('221 nashle\r\n'); s.end(); }
        else if (/^[A-Za-z0-9+/=]+$/.test(radek) && z.prikazy.some((x) => x.toUpperCase().startsWith('AUTH LOGIN'))) s.write(z.prikazy.filter((x) => /^[A-Za-z0-9+/=]+$/.test(x)).length >= 2 ? '235 OK\r\n' : '334 UGFzc3dvcmQ6\r\n');
        else s.write('250 OK\r\n');
      }
    });
    s.on('error', () => {});
  };
  // napodobenina nasloucha jen na tomto pocitaci, na dvou adresach: 127.0.0.1 bere aplikace jako mistni zkusebni server,
  // 127.0.0.2 uz jako cizi server, u ktereho vyzaduje sifrovani
  const smtp = [net.createServer(obsluha), net.createServer(obsluha)];
  await new Promise((r) => smtp[0].listen(PORT_SMTP, '127.0.0.1', r));
  await new Promise((r) => smtp[1].listen(PORT_SMTP, '127.0.0.2', r));

  const dir = novaData('z9', vychozi(), { 'prilohy/dok1/Odpověď č. 1.pdf': '%PDF-1.4 zkusebni obsah', 'prilohy/dok1/druha.txt': 'druhá příloha' });
  await spustServer(dir);
  const nastav = (n) => pozadavek('/api/email/nastaveni', { method: 'POST', body: { host: '127.0.0.1', port: PORT_SMTP + 2, tls: false, kopieOdeslane: false, user: 'urad@example.cz', odesilatel: 'podatelna@example.cz', ...n } });
  const odesli = (n = {}) => pozadavek('/api/email/odeslat', { method: 'POST', body: { dok: 'dok1', soubory: ['Odpověď č. 1.pdf', 'druha.txt'], komu: 'obcan@example.net', predmet: 'Odpověď na žádost č. j. 12/2026', text: 'Dobrý den,\nv příloze zasíláme odpověď.\nS pozdravem', odJmeno: 'Obec Ukázková', ...n } });

  // --- nenastaveno
  let r = await odesli();
  ok(r.stav === 502 && /Odchozí pošta není nastavená/.test(r.text), 'bez nastaveni odchozi posty: srozumitelna chyba', r);
  rovno(spojeni.length, 0, 'zadne spojeni se nenavazalo');

  // --- mistni server: bez sifrovani jen proto, ze je to zkusebni server na tomto pocitaci
  await nastav({ smtpHost: '127.0.0.1', smtpPort: PORT_SMTP, heslo: 'TajneHesloSMTP' });
  r = await odesli({ komu: 'neplatna adresa' });
  ok(r.stav === 502 && /Adresa příjemce není platná/.test(r.text), 'neplatna adresa prijemce se odmitne pred spojenim');
  rovno(spojeni.length, 0, 'pri neplatne adrese se nic neodeslalo');
  r = await odesli({ soubory: ['neexistuje.pdf'] });
  ok(r.stav === 400 && /příloha nebyla nalezena/.test(r.text), 'chybejici priloha: nic se neodesle', r);
  r = await odesli({ soubory: ['../../obec.json'] });
  ok(r.stav === 400, 'priloha mimo slozku dokumentu se odmitne', r);
  r = await odesli({ dok: '../z9' });
  ok(r.stav === 400, 'neplatne oznaceni dokumentu se odmitne');
  rovno(spojeni.length, 0, 'pri odmitnutych pozadavcich se nic neodeslalo');

  r = await odesli();
  rovno(r.stav, 200, 'odeslani na mistni server probehlo');
  ok(/^<.+@.+>$/.test(JSON.parse(r.text).id || ''), 'sluzba vraci Message-ID odeslane zpravy', r.text);
  rovno(spojeni.length, 1, 'probehlo jedno spojeni');
  const z = spojeni[0];
  ok(z.prikazy.some((x) => /^MAIL FROM:<podatelna@example\.cz>/i.test(x)) && z.prikazy.some((x) => /^RCPT TO:<obcan@example\.net>/i.test(x)), 'obalka: odesilatel a prijemce', z.prikazy);
  rovno(z.prikazy.filter((x) => /^RCPT TO/i.test(x)).length, 1, 'zprava ma prave jednoho prijemce');
  const hlavicky = z.data.split('\r\n\r\n')[0];
  ok(/^From: =\?UTF-8\?.*\?= <podatelna@example\.cz>$/m.test(hlavicky) || /^From: Obec Ukázkov.* <podatelna@example\.cz>$/m.test(hlavicky), 'hlavicka From: jmeno obce a adresa', hlavicky);
  ok(/^To: obcan@example\.net$/m.test(hlavicky) && /^Subject: =\?UTF-8\?/m.test(hlavicky), 'hlavicky To a Subject (diakritika zakodovana)');
  ok(!/^Bcc:/mi.test(z.data) && !/^Cc:/mi.test(hlavicky), 'zadne skryte kopie');
  ok(z.data.includes('filename*0*=utf-8') || z.data.includes('Odpov') || /filename/.test(z.data), 'zprava ma prilohy');
  rovno((z.data.match(/Content-Disposition: attachment/g) || []).length, 2, 'dve prilohy');
  ok(z.data.includes(Buffer.from('%PDF-1.4 zkusebni obsah').toString('base64')), 'obsah prilohy sedi');

  // --- vice prijemcu, kopie a skryta kopie
  spojeni.length = 0;
  r = await odesli({ komu: 'prvni@example.net; druhy@example.net,\ntreti@example.net', kopie: 'kopie@example.net', skryte: 'skryta@example.net' });
  rovno([r.stav, Object.keys(JSON.parse(r.text))], [200, ['id']], 'odeslani vice prijemcum probehlo, kopie do odeslane posty je vypnuta', r.text);
  rovno(spojeni[0].prikazy.filter((x) => /^RCPT TO/i.test(x)).map((x) => x.match(/<(.*?)>/)[1]), ['prvni@example.net', 'druhy@example.net', 'treti@example.net', 'kopie@example.net', 'skryta@example.net'], 'obalka ma vsechny prijemce');
  const hl = spojeni[0].data.split('\r\n\r\n')[0].replace(/\r\n\s+/g, ' ');
  ok(/^To: prvni@example\.net, druhy@example\.net, treti@example\.net$/m.test(hl) && /^Cc: kopie@example\.net$/m.test(hl) && !/skryta@/.test(spojeni[0].data), 'hlavicky To a Cc, skryta kopie v e-mailu neni', hl);
  spojeni.length = 0;
  r = await odesli({ komu: 'prvni@example.net, spatna adresa' });
  ok(r.stav === 502 && /Adresa příjemce není platná: spatna adresa/.test(r.text) && spojeni.length === 0, 'jedna vadna adresa ze seznamu: nic se neodesle a hlaska ji jmenuje', r);
  r = await odesli({ komu: Array.from({ length: 51 }, (_, i) => `a${i}@example.net`).join(',') });
  ok(r.stav === 502 && /Nejvýš 50 příjemců/.test(r.text) && spojeni.length === 0, 'prilis mnoho prijemcu se odmitne', r);
  // --- kopie do odeslane posty zapnuta, ale schranka neni dostupna: e-mail odejde a vysledek to rekne
  await nastav({ smtpHost: '127.0.0.1', smtpPort: PORT_SMTP, kopieOdeslane: true });
  r = await odesli();
  const vys = JSON.parse(r.text);
  ok(r.stav === 200 && /^<.+@.+>$/.test(vys.id) && /nepodařilo připojit/.test(vys.kopieChyba || '') && !vys.odeslanoDo && spojeni.length === 1, 'nedostupna schranka pro kopii: e-mail odejde, vysledek nese duvod', r.text);

  // --- vzdaleny server (jina adresa nez tento pocitac): sifrovani se vyzaduje
  await nastav({ smtpHost: '127.0.0.2', smtpPort: PORT_SMTP });
  spojeni.length = 0;
  r = await odesli();
  ok(r.stav === 502 && /nenabídl šifrované spojení/.test(r.text), 'server bez STARTTLS: odeslani se odmitne se srozumitelnou hlaskou', r);
  rovno(spojeni.length, 1, 'ke spojeni doslo');
  ok(!spojeni[0].prikazy.some((x) => /^AUTH/i.test(x)) && !spojeni[0].data, 'heslo ani zprava se po nesifrovanem spojeni neposlaly', spojeni[0].prikazy);
  // --- nedostupny server odchozi posty
  for (const x of smtp) await new Promise((res) => x.close(res));
  await nastav({ smtpHost: '127.0.0.2', smtpPort: PORT_SMTP + 1 });
  r = await odesli();
  ok(r.stav === 502 && /nepodařilo připojit/.test(r.text), 'nedostupny server odchozi posty: srozumitelna chyba', r);
  // heslo neni nikde na disku
  const vse = fs.readdirSync(dir).filter((n) => fs.statSync(path.join(dir, n)).isFile()).map((n) => fs.readFileSync(path.join(dir, n), 'utf8')).join('\n');
  ok(!vse.includes('TajneHesloSMTP'), 'heslo neni v zadnem souboru dat');
});
