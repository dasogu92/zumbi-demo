'use strict';
/* Square abre esta página al terminar. Avisa a ZumBi, que está esperando, de que el cobro se ha hecho. */
const TEXTOS = {
  payment_canceled: 'Has cancelado el cobro', not_logged_in: 'Inicia sesión en la app Square', no_network_connection: 'Square no tiene conexión',
  user_not_active: 'Tu cuenta de Square aún no está activada', could_not_perform: 'Termina o cancela el cobro que hay abierto en Square',
  amount_too_small: 'El importe es demasiado bajo para Square', amount_too_large: 'El importe es demasiado alto para Square'
};
const pintar = (titulo, texto, bien) => {
  document.querySelector('#app').innerHTML = `<main class="${bien ? 'aceptado' : 'cobro'}" role="status"><div class="medio">${bien ? '<p class="cara" aria-hidden="true">:)</p>' : ''}<h1>${esc(titulo)}</h1><p>${esc(texto)}</p></div></main>`;
};
(async () => {
  let r;
  try { r = JSON.parse(new URLSearchParams(location.search).get('data')); } catch { /* respuesta ilegible */ }
  if (!r) return pintar('Sin respuesta de Square', 'Comprueba el cobro en la app Square');
  if (r.status !== 'ok') return pintar('No se ha cobrado', TEXTOS[r.error_code] || 'Square no ha podido hacer el cobro: ' + r.error_code);
  pintar('Pago aceptado', 'Vuelve a ZumBi', true);
  for (let i = 0; i < 5; i++) {
    try {
      const c = await rpc('zumbi_ver', { mesa: r.state });
      if (c) await rpc('zumbi_pagar', { id: c.id });
      return;
    } catch { await espera(1500); }
  }
  pintar('Cobrado en Square', 'ZumBi no se ha podido actualizar. Anótalo a mano', true);
})();
