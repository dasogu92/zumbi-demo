'use strict';
/* Página que se abre en el móvil de quien paga al recibir el enlace de cobro. */

const mesa = new URLSearchParams(location.search).get('m') || '';
const app = document.querySelector('#app');
const logo = '<svg class="logo" viewBox="0 0 213.3 40.9" role="img" aria-label="ZumBi"><use href="#logo"/></svg>';
const cifra = () => `<p class="enorme">${euros(cobro.importe).replace(' €', '<small>€</small>')}</p>`;
let cobro = null, fase = 'buscando', sinRed = false, vuelta = 0;

const aviso = (titulo, texto) => `<main class="cobro" role="alert"><div class="medio"><h1>${titulo}</h1><p class="gris">${texto}</p></div><button class="boton miel" id="otra">Buscar el cobro</button></main>`;
const pantallas = {
  buscando: () => `<main class="cobro"><div class="medio" role="status"><h1>${sinRed ? 'Sin conexión' : 'Esperando el cobro'}</h1><p class="gris">${sinRed ? 'Seguimos intentándolo' : 'Aparecerá aquí en cuanto te lo pidan'}</p></div></main>`,
  listo: () => `<main class="cobro"><div class="medio"><p class="gris">${esc(cobro.de)}</p>${cifra()}<p>${cobro.nombre === 'Cliente' ? esc(cobro.concepto) : `${esc(cobro.concepto)}, parte de ${esc(cobro.nombre)}`}</p></div>
    <button class="boton miel" id="pagar">Pagar</button><p class="pie-grupo centro">Presentación de ZumBi, sin cargo</p></main>`,
  procesando: () => `<main class="cobro"><div class="medio" role="status">${cifra()}<h1>Procesando</h1></div></main>`,
  pagado: () => `<main class="aceptado" role="status"><div class="medio"><p class="cara" aria-hidden="true">:)</p><h1>Pago aceptado</h1>${cifra()}<p>${esc(cobro.de)}</p></div><p class="centro">Presentación de ZumBi, sin cargo</p></main>`,
  rechazado: () => aviso('Pago rechazado', 'No se ha cobrado nada'),
  cerrado: () => aviso('Este cobro ya no está abierto', `Pide a ${esc(cobro.de)} que lo vuelva a abrir`),
  error: () => aviso('No se ha podido confirmar', 'Mira en el otro móvil si aparece como pagado'),
  enlace: () => '<main class="cobro"><div class="medio"><h1>Enlace no válido</h1><p class="gris">Pide que te lo vuelvan a pasar</p></div></main>'
};

function ir(f) {
  fase = f;
  app.innerHTML = (f === 'pagado' ? '' : `<header class="barra"><span></span><b>${logo}</b><span></span></header>`) + pantallas[f]();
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
