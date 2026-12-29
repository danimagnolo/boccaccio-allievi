'use strict';
/* Installazione e uso senza rete */
{
const ua = navigator.userAgent; let invito = null; const fatta = () => document.body.classList.add('installata');
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) fatta();
const passi = /iPhone|iPad/.test(ua) ? 'Tocca Condividi e poi «Aggiungi alla schermata Home».' : /Android/.test(ua) ? 'Apri il menu del browser con i tre puntini e scegli «Installa app» oppure «Aggiungi a schermata Home».' : 'Apri il menu di Chrome con i tre puntini in alto a destra, poi «Trasmetti, salva e condividi» e «Installa pagina come app».';
document.addEventListener('click', async e => { if (!e.target.closest('[data-inst]')) return; if (invito) { const i = invito; invito = null; i.prompt(); if ((await i.userChoice).outcome === 'accepted') fatta(); return; } const d = document.getElementById('fo'); d.querySelector('h2').textContent = 'Installa l’app'; const p = document.createElement('p'); p.textContent = passi; d.querySelector('div').replaceChildren(p); d.showModal(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invito = e; }); addEventListener('appinstalled', fatta);
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(e => console.warn(e)); const c = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (c) window.Avviso?.(); }); }
}
