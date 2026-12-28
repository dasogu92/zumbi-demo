'use strict';
/* Lo que comparten la app (index.html) y la página de quien paga (pagar.html). */

/* Clave pública de Supabase: puede verse, la base de datos solo deja usar las funciones de zumbi.sql.
   Con la dirección vacía la demo funciona igual, pero sin conectar dos móviles. */
const RED = { url: 'https://ynkttwrhghqhrinysvbg.supabase.co', clave: 'sb_publishable_cfy8_hXmBzJb1FtsRTvk2g_IQe7OXfx' };

async function rpc(funcion, datos) {
  const r = await fetch(`${RED.url}/rest/v1/rpc/${funcion}`, {
    method: 'POST', headers: { apikey: RED.clave, 'Content-Type': 'application/json' },
    body: JSON.stringify(datos), signal: AbortSignal.timeout(6000)
  });
  if (!r.ok) throw new Error(funcion + ' ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const espera = ms => new Promise(r => setTimeout(r, ms));

const euros = c => {
  const [e, d] = (c / 100).toFixed(2).split('.');
  return e.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + d + ' €';
};

const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hexagono = (x, y, r) => [...Array(6)].map((_, i) => {
  const a = Math.PI / 3 * i - Math.PI / 2;
  return (x + r * Math.cos(a)).toFixed(1) + ',' + (y + r * Math.sin(a)).toFixed(1);
}).join(' ');

const ondas = clase => `<svg class="ondas ${clase}" viewBox="0 0 120 120" aria-hidden="true">
  <polygon points="${hexagono(60, 60, 56)}"/><path d="M42 50a20 20 0 0 1 0 20M53 43a34 34 0 0 1 0 34M64 36a48 48 0 0 1 0 48M75 29a62 62 0 0 1 0 62"/></svg>`;
