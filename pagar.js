'use strict';
/* Página que se abre en el móvil de quien paga al recibir el enlace de cobro. */

const mesa = new URLSearchParams(location.search).get('m') || '';
const app = document.querySelector('#app');
const logo = '<svg class="logo" viewBox="0 0 213.3 40.9" role="img" aria-label="ZumBi"><use href="#logo"/></svg>';
const nota = '<p class="nota centro">Demo. No se hace ningún cargo real.</p>';
let cobro = null, fase = 'buscando', sinRed = false, vuelta = 0;

const pantallas = {
  buscando: () => `<main class="fija"><div class="medio" role="status">${ondas('girando')}
    <h1>${sinRed ? 'Sin conexión' : 'Esperando el cobro'}</h1>
    <p>${sinRed ? 'Comprueba tu conexión. Seguimos intentándolo.' : 'En cuanto te pidan el pago, aparecerá aquí.'}</p></div></main>`,
  listo: () => `<main class="fija">
    <p class="etiqueta centro">${esc(cobro.concepto)}</p>
    <div class="medio"><h1>${cobro.nombre === 'Cliente' ? 'Total a pagar' : esc(cobro.nombre) + ', tu parte es'}</h1><p class="grande">${euros(cobro.importe)}</p><p>Pagas a ${esc(cobro.de)}</p></div>
    <button class="boton negro" id="pagar">Pagar ${euros(cobro.importe)}</button>${nota}</main>`,
  procesando: () => `<main class="fija"><div class="medio" role="status">${ondas('girando')}<h1>Procesando el pago</h1><p class="grande">${euros(cobro.importe)}</p></div></main>`,
  pagado: () => `<main class="amarilla aceptado" role="status"><div><h1>Pago aceptado</h1><p class="cara" aria-hidden="true">:)</p>
    <p class="grande">${euros(cobro.importe)}</p><p>Pagado a ${esc(cobro.de)}</p></div>${nota}</main>`,
  rechazado: () => aviso('Pago rechazado', 'No se ha cobrado nada. Pulsa el botón para volver a intentarlo.'),
  cerrado: () => aviso('Este cobro ya no está abierto', `Pide a ${esc(cobro.de)} que lo vuelva a abrir.`),
  error: () => aviso('No se ha podido confirmar el pago', 'Revisa tu conexión y mira en el otro móvil si aparece como pagado.'),
  enlace: () => `<main class="fija"><div class="medio"><h1>Enlace no válido</h1><p>Pide que te vuelvan a pasar el cobro.</p></div></main>`
};
const aviso = (titulo, texto) => `<main class="fija" role="alert"><div class="medio"><h1>${titulo}</h1><p>${texto}</p></div>
  <button class="boton verde" id="otra">Buscar el cobro</button></main>`;

function ir(f) {
  fase = f;
  app.innerHTML = (f === 'pagado' ? '' : `<header class="barra">${logo}</header>`) + pantallas[f]();
}

async function buscar() {
  const esta = ++vuelta, sigue = () => esta === vuelta && (fase === 'buscando' || fase === 'listo');
  ir('buscando');
  while (sigue()) {
    try {
      const c = await rpc('zumbi_ver', { mesa });
      if (!sigue()) return;
      const cambio = c?.id !== cobro?.id || (fase === 'buscando') === !!c || sinRed;
      sinRed = false; cobro = c;
      if (cambio) ir(c ? 'listo' : 'buscando');
    } catch {
      if (fase === 'buscando' && !sinRed) { sinRed = true; ir('buscando'); }
    }
    await espera(1500);
  }
}

app.addEventListener('click', async e => {
  if (e.target.id === 'otra') { cobro = null; buscar(); }
  if (e.target.id !== 'pagar' || fase !== 'listo') return;
  ir('procesando');
  try {
    const [r] = await Promise.all([rpc('zumbi_pagar', { id: cobro.id }), espera(1200)]);
    ir(r); navigator.vibrate?.(80);
  } catch { ir('error'); }
});

if (RED.url && /^[a-z0-9]{10}$/.test(mesa)) buscar(); else ir('enlace');
