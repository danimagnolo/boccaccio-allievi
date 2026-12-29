'use strict';
/* I contenuti non stanno in questo archivio pubblico. Arrivano da un archivio GitHub privato,
   restano salvati sul dispositivo e le modifiche tornano là appena c'è rete.
   Cartelle dell'archivio privato: allievi/ (contenuti dell'app), mie/allievi.json (esercizi svolti e ripasso). */
{
const $ = s => document.getElementById(s), API = 'https://api.github.com/repos/', MIE = 'mie/allievi.json', BASE = ['app.js', 'testi/inizio-originale.json'];
const apri = () => new Promise((s, n) => { const r = indexedDB.open('allievi-boccaccio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('file'); }; r.onsuccess = () => s(r.result); r.onerror = () => n(r.error); });
let bd; const tx = async (st, m, f) => { bd ||= apri(); const d = await bd; return new Promise((s, n) => { const t = d.transaction(st, m), r = f(t.objectStore(st)); t.oncomplete = () => s(r?.result); t.onerror = t.onabort = () => n(t.error); }); };
const leggi = (st, k) => tx(st, 'readonly', o => o.get(k)), scrivi = (st, k, v) => tx(st, 'readwrite', o => o.put(v, k));
let chiave = '', repo = '', mie = {}, sporco = false, stato = '', ultimo = 0;

class Err extends Error { constructor(c) { super('GitHub ' + c); this.codice = c; } }
async function api(p, o = {}) {
  const r = await fetch(API + repo + p, { cache: 'no-store', ...o, headers: { Authorization: 'Bearer ' + chiave, Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!r.ok) throw new Err(r.status); return r;
}
const blob = async sha => (await api('/git/blobs/' + sha, { raw: true })).blob();
const albero = async () => { const t = await (await api('/git/trees/HEAD?recursive=1')).json(); return new Map(t.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha])); };
const b64 = s => { const u = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < u.length; i += 32768) b += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(b); };

/* Ogni voce ha la sua data { v, t }. Fra due versioni vale la più recente, e v nullo vuol dire eliminata. */
const unisci = (a, b) => { const o = structuredClone(a); for (const [c, L] of Object.entries(b || {})) { o[c] ||= {}; for (const [k, x] of Object.entries(L)) if (!o[c][k] || x.t > o[c][k].t) o[c][k] = x; } return o; };
let ora = null, dopo = false, tim;
function sincronizza() { if (ora) { dopo = true; return ora; } return ora = giro().finally(() => { ora = null; if (dopo) { dopo = false; sincronizza(); } }); }
async function giro() {
  if (!navigator.onLine) return di(sporco ? 'Senza rete. Le modifiche partiranno appena torna.' : 'Senza rete');
  di('Aggiorno…');
  try {
    for (let prova = 0; ; prova++) {
      const T = await albero(), sha = T.get(MIE), noto = await leggi('kv', 'shaMie');
      if (sha && sha !== noto) { const r = JSON.parse(await (await blob(sha)).text()); mie = unisci(mie, r); await scrivi('kv', 'mie', mie); await scrivi('kv', 'shaMie', sha); riprendi(); }
      if (sporco) {
        const inviato = JSON.stringify(mie); sporco = false;
        try { const r = await (await api('/contents/' + MIE, { method: 'PUT', body: JSON.stringify({ message: 'Esercizi e ripasso, app per allievi', content: b64(inviato), ...(sha ? { sha } : {}) }) })).json(); await scrivi('kv', 'shaMie', r.content.sha); await scrivi('kv', 'sporco', sporco); }
        catch (e) { sporco = true; if ((e.codice === 409 || e.codice === 422) && prova < 3) continue; throw e; }
      }
      if (await catalogo(T)) avviso(); break;
    }
    ultimo = Date.now(); di('Tutto aggiornato');
  } catch (e) { console.warn(e); di(e.codice === 401 ? 'La chiave non è più valida.' : e.codice === 403 ? 'GitHub ha rifiutato la richiesta. La chiave potrebbe non avere il permesso di scrittura.' : e.codice === 404 ? 'Archivio non trovato con questa chiave.' : 'Aggiornamento rimandato.', e.codice === 401 || e.codice === 404); }
}
/* scarica i file nuovi e li sostituisce insieme, solo quando sono arrivati tutti */
async function catalogo(T, passo) {
  const L = [...T].filter(([p]) => /^allievi\/.+\.(json|js)$/.test(p)), nuovi = []; let prima = true, fatti = 0;
  const manca = []; for (const [p, sha] of L) { const h = await leggi('file', p); if (h) prima = false; if (h?.sha !== sha) manca.push([p, sha]); }
  const c = [...manca]; await Promise.all(Array.from({ length: 5 }, async () => { while (c.length) { const [p, sha] = c.shift(), b = await blob(sha); if (p.endsWith('.json')) JSON.parse(await b.text()); nuovi.push([p, { sha, blob: b }]); passo?.(++fatti, manca.length); } }));
  if (nuovi.length) await tx('file', 'readwrite', o => { for (const [p, x] of nuovi) o.put(x, p); });
  return !prima && nuovi.length > 0;
}
const di = (t, err) => { stato = t; const e = $('stato'); if (e) { e.textContent = t; const k = document.querySelector('[data-az=richiave]'); if (k) k.hidden = !err; } };
function avviso() { if ($('nuovo')) return; const d = document.createElement('div'); d.id = 'nuovo'; d.setAttribute('role', 'status'); d.innerHTML = '<span>Ci sono contenuti aggiornati.</span><button type="button" class="b">Mostrali</button>'; d.lastChild.onclick = () => location.reload(); document.body.append(d); }
window.Avviso = avviso;

async function salvaDoc(c, id, v) { (mie[c] ||= {})[id] = { v: v === null ? null : JSON.parse(JSON.stringify(v)), t: Date.now() }; sporco = true; await tx('kv', 'readwrite', o => { o.put(mie, 'mie'); o.put(true, 'sporco'); }); di('Salvato qui'); clearTimeout(tim); tim = setTimeout(sincronizza, 8000); }
/* Esercizi svolti e spunte del ripasso, uguali su tutti i dispositivi */
const PR = ['es', 'ri']; let prendiS = null;
const riprendi = () => { const S = prendiS?.(); if (S) for (const c of PR) S[c] = Object.fromEntries(Object.entries(mie[c] || {}).filter(([, x]) => x.v !== null).map(([k, x]) => [k, x.v])); };
function progressi() { const S = prendiS?.(); if (!S) return; for (const c of PR) for (const k of new Set([...Object.keys(S[c] ||= {}), ...Object.keys(mie[c] || {})])) { const v = S[c][k] ?? null, o = mie[c]?.[k]?.v ?? null; if (JSON.stringify(v) !== JSON.stringify(o)) salvaDoc(c, k, v); } }
window.Archivio = { collega: f => { prendiS = f; riprendi(); }, progressi, stato: () => stato, async json(n) { const x = await leggi('file', 'allievi/' + n); if (!x) throw Error(n); return JSON.parse(await x.blob.text()); } };

/* Avvio */
const avvia = async () => { document.body.classList.remove('chiuso'); $('ingresso').hidden = true; const x = await leggi('file', 'allievi/app.js'), s = document.createElement('script'); s.src = URL.createObjectURL(new Blob([await x.blob.text()], { type: 'text/javascript' })); document.body.append(s); };
async function esci() { if (sporco && navigator.onLine) await sincronizza(); (await bd)?.close(); await new Promise(s => { const r = indexedDB.deleteDatabase('allievi-boccaccio'); r.onsuccess = r.onerror = r.onblocked = s; }); try { localStorage.removeItem('allievi-boccaccio-stato'); sessionStorage.setItem('allievi-boccaccio-uscita', '1'); } catch { /* memoria non disponibile */ } location.reload(); }
/* Un altro dispositivo si collega con un codice QR. La chiave viaggia dopo il cancelletto, che il browser non invia a nessun server. */
const codice = () => btoa(JSON.stringify([chiave, repo])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const daLink = () => { const m = /^#(apri|icona)=([\w-]+)$/.exec(location.hash); if (!m) return null; history.replaceState(null, '', location.pathname); try { const [k, r] = JSON.parse(atob(m[2].replace(/-/g, '+').replace(/_/g, '/'))); return { k: String(k), r: String(r), icona: m[1] === 'icona' }; } catch { return null; } };
/* L'icona dell'app installata porta con sé il collegamento con la chiave. Se il browser svuota la memoria, all'apertura successiva l'app si riprende tutto da sola.
   Finché la chiave manca non si dichiara nessuna scheda di installazione, così un'app già installata non perde la sua. */
async function icona() {
  try {
    const B = new URL('./', location).href.split(/[?#]/)[0], m = await (await fetch('manifest.webmanifest')).json(), l = document.querySelector('link[rel=manifest]') || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'manifest' }));
    m.id = new URL(m.id, B).href; m.scope = B; m.start_url = B + '#icona=' + codice(); for (const i of m.icons) i.src = new URL(i.src, B).href;
    const v = l.href; l.href = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' })); if (v.startsWith('blob:')) URL.revokeObjectURL(v);
  } catch (e) { console.warn(e); }
}
/* Se su questo dispositivo c'è già l'app Boccaccio, la chiave è la stessa e non serve chiederla. */
const altra = async () => { try { if (!(await indexedDB.databases()).some(x => x.name === 'boccaccio')) return null; const d = await new Promise((s, n) => { const r = indexedDB.open('boccaccio'); r.onsuccess = () => s(r.result); r.onerror = () => n(r.error); }); const [k, r] = await Promise.all(['chiave', 'repo'].map(c => new Promise((s, n) => { const q = d.transaction('kv').objectStore('kv').get(c); q.onsuccess = () => s(q.result); q.onerror = () => n(q.error); }))); d.close(); return k && r ? { k, r } : null; } catch { return null; } };
async function altro() {
  if (!window.qrcode) await new Promise((s, n) => { const e = document.createElement('script'); e.src = 'lib/qr.js'; e.onload = s; e.onerror = n; document.head.append(e); });
  const q = qrcode(0, 'L'); q.addData(location.origin + location.pathname + '#apri=' + codice()); q.make();
  const n = q.getModuleCount(); let p = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p += `M${x + 4} ${y + 4}h1v1h-1z`;
  const d = $('qr'); d.innerHTML = `<h2>Collega il telefono</h2><p>Inquadra il codice con la fotocamera del telefono e apri il link. L’app si apre già pronta.</p><svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Codice QR" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#000" d="${p}"/></svg><p class="mu">Il codice contiene la tua chiave. Non fotografarlo e non condividerlo.</p><form method="dialog"><button class="b s">Chiudi</button></form>`; d.onclose = () => { d.innerHTML = ''; }; d.showModal();
}
function ingresso(err) {
  document.body.classList.add('chiuso'); $('ingresso').hidden = false; const m = $('imsg'); m.textContent = err || '';
  $('iform').onsubmit = async e => {
    e.preventDefault(); const b = $('ib'); b.disabled = true; chiave = $('ik').value.trim(); repo = $('ir').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '');
    try {
      m.textContent = 'Apro l’archivio…'; const T = await albero(); if (!BASE.every(f => T.has('allievi/' + f))) throw Error('vuoto');
      await catalogo(T, (n, t) => { m.textContent = `Scarico i contenuti, ${n} di ${t}`; });
      await tx('kv', 'readwrite', o => { o.put(chiave, 'chiave'); o.put(repo, 'repo'); }); $('ik').value = ''; navigator.storage?.persist?.().catch(() => {}); icona(); avvia(); sincronizza();
    } catch (x) { m.textContent = x.codice === 401 ? 'GitHub non riconosce questa chiave.' : x.codice === 404 || x.codice === 403 ? 'La chiave non apre questo archivio. Controlla il nome e i permessi.' : x.message === 'vuoto' || x.codice === 409 ? 'L’archivio non contiene ancora i dati.' : 'Non riesco a collegarmi a GitHub. Controlla la rete.'; }
    b.disabled = false;
  };
}
(async () => {
  try { [chiave, repo, mie, sporco] = await Promise.all(['chiave', 'repo', 'mie', 'sporco'].map(k => leggi('kv', k))); } catch { return ingresso('Questo browser non permette di conservare i dati. Prova fuori dalla navigazione privata.'); }
  mie ||= {}; sporco = !!sporco; 
  const AZ = { ora: sincronizza, altro, richiave: () => ingresso('Inserisci una chiave nuova. Gli esercizi non ancora inviati restano salvati.'), esci: b => { if (b.dataset.si) return esci(); b.dataset.si = 1; b.textContent = 'Conferma l’uscita'; setTimeout(() => { delete b.dataset.si; b.textContent = 'Esci'; }, 5000); } };
  document.addEventListener('click', e => { const b = e.target.closest('[data-az]'); if (b) AZ[b.dataset.az](b); }); addEventListener('hashchange', () => { if (location.hash.startsWith('#apri=')) location.reload(); else if (location.hash.startsWith('#icona=')) history.replaceState(null, '', location.pathname); });
  const l = daLink();
  if (chiave && await leggi('file', 'allievi/app.js')) { if (l && !l.icona && l.k !== chiave) { chiave = l.k; repo = l.r; await scrivi('kv', 'chiave', chiave); await scrivi('kv', 'repo', repo); } icona(); await avvia(); sincronizza(); }
  else { let u = ''; try { if (sessionStorage.getItem('allievi-boccaccio-uscita')) u = 'Sei uscito. Se l’app è installata su questo dispositivo, disinstallala, perché la sua icona conserva la chiave.'; sessionStorage.removeItem('allievi-boccaccio-uscita'); } catch { /* memoria non disponibile */ } ingresso(u); const z = l || (!u && await altra()); if (z) { $('ik').value = z.k; $('ir').value = z.r; $('iform').requestSubmit(); } }
  const via = () => { if (document.visibilityState === 'hidden' && sporco && !document.body.classList.contains('chiuso')) sincronizza(); }; addEventListener('visibilitychange', via);
  const torna = () => { if (chiave && document.visibilityState === 'visible' && (sporco || Date.now() - ultimo > 6e4)) sincronizza(); };
  addEventListener('visibilitychange', torna); addEventListener('online', torna);
})();
}
