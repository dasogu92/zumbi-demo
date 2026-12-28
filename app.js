'use strict';
/* ZumBi. Todos los importes van en céntimos.
   Con Square conectado, el cobro con tarjeta es real y lo hace la app Square en este mismo iPhone.
   Sin Square, la app está en modo presentación: el cobro con tarjeta no mueve dinero. */

const CLAVE = 'zumbi-demo-1';
const MAX_PERSONAS = 20, MAX_IMPORTE = 999999;
const METODOS = { tarjeta: 'Tarjeta', presentacion: 'Presentación, sin cargo', efectivo: 'Efectivo', propia: 'Tu parte' };

const aCentimos = t => {
  t = String(t).trim().replace(/\s|€/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return /^\d+(\.\d{0,2})?$/.test(t) ? Math.round(parseFloat(t) * 100) : null;
};

/* Reparte el total. Quien tiene importe fijo lo mantiene; el resto se divide a partes iguales
   y los céntimos sueltos se asignan de uno en uno, de modo que la suma siempre cuadra. */
function repartir(total, gente) {
  const libres = gente.filter(p => p.fijo == null);
  const resto = total - gente.reduce((s, p) => s + (p.fijo ?? 0), 0);
  const base = libres.length ? Math.floor(resto / libres.length) : 0;
  let sueltos = libres.length ? resto - base * libres.length : 0;
  const partes = gente.map(p => p.fijo != null ? p.fijo : base + (sueltos-- > 0 ? 1 : 0));
  return { partes, valido: libres.length ? resto >= libres.length : resto === 0, resto };
}

/* ---------- Estado ---------- */

const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };

let datos = leer(CLAVE);
if (!Array.isArray(datos?.cuentas)) datos = { usuario: '', cuentas: [] };
datos.cuentas = datos.cuentas.filter(c => !String(c.id).startsWith('ej'));
// Los cobros con tarjeta anteriores a Square no movieron dinero.
if (!datos.v) datos.cuentas.forEach(c => c.gente.forEach(p => { if (p.metodo === 'tarjeta' || p.metodo === 'bizum') p.metodo = 'presentacion'; }));
datos.v = 2;
const guardar = () => escribir(CLAVE, datos);

// Quien no tiene nombre escrito se llama «Usuario 1», «Usuario 2»… según su sitio en la lista.
const llamar = p => p.yo ? 'Tú' : p.nombre.trim() || 'Usuario ' + (nueva.gente.filter(q => !q.yo).indexOf(p) + 1);
const cobroNuevo = () => ({ directo: true, concepto: '', texto: '', total: 0 });
let nueva = cobroNuevo(); // lo que se está escribiendo
let vista = datos.usuario ? 'importe' : 'entrar';
let abierta = null;       // id de la cuenta abierta
let cobro = null;         // { pid, metodo, fase }
let recienPagado = null;  // celda que debe animarse
let rechazar = false;     // solo en modo presentación
let reloj = 0;

const conSquare = () => !!datos.square;
const cuenta = () => datos.cuentas.find(c => c.id === abierta);
const persona = () => cuenta().gente.find(p => p.id === cobro.pid);
const pendientes = c => c.gente.filter(p => !p.pagado);
const suma = lista => lista.reduce((s, p) => s + p.importe, 0);
const ajenos = c => c.gente.filter(p => !p.yo);
const cobrado = c => suma(ajenos(c).filter(p => p.pagado));

/* ---------- Piezas ---------- */

const $ = s => document.querySelector(s);
const fecha = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
const hora = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const logo = '<svg class="logo" viewBox="0 0 213.3 40.9" role="img" aria-label="ZumBi"><use href="#logo"/></svg>';
const TRAZOS = {
  cobrar: '<path d="M6 8.3a7.6 7.6 0 0 1 0 7.4M9.5 6.2a11.7 11.7 0 0 1 0 11.6M13 4.1a16 16 0 0 1 0 15.8M16.4 2a20.2 20.2 0 0 1 0 20"/>',
  dividir: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4.3a4 4 0 0 1 0 7.4M22 21v-1a6 6 0 0 0-4-5.6"/>',
  actividad: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
  ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
  atras: '<path d="M15 4l-8 8 8 8"/>', cerrar: '<path d="M6 6l12 12M18 6L6 18"/>', sigue: '<path d="M9 6l6 6-6 6"/>',
  borrar: '<path d="M8.5 5H21v14H8.5L2.5 12zM11.5 9.5l5 5m0-5l-5 5"/>'
};
const icono = n => `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[n]}</svg>`;
const boton = (texto, accion, clase = 'miel', extra = '') => `<button class="boton ${clase}" data-a="${accion}" ${extra}>${texto}</button>`;
const redondo = (nombre, accion, etiqueta) => `<button class="redondo" data-a="${accion}" aria-label="${etiqueta}">${icono(nombre)}</button>`;
const barra = (izq, centro, der = '') => `<header class="barra"><span>${izq}</span><b>${centro}</b><span>${der}</span></header>`;
const pestanas = () => `<nav class="pestanas">${[['directo', 'cobrar', 'Cobrar', vista === 'importe' && nueva.directo], ['nueva', 'dividir', 'Dividir', vista === 'importe' && !nueva.directo],
  ['actividad', 'actividad', 'Actividad', vista === 'actividad']].map(([a, i, t, activa]) =>
  `<button data-a="${a}" ${activa ? 'aria-current="page"' : ''}>${icono(i)}<span>${t}</span></button>`).join('')}</nav>`;

/* Lo que se ve mientras se teclea: respeta la coma y los decimales a medio escribir. */
function tecleado() {
  const [e, d] = (nueva.texto || '0').split(',');
  return e.replace(/\B(?=(\d{3})+$)/g, '.') + (d == null ? '' : ',' + d) + '<small>€</small>';
}
const cuerpoImporte = () => nueva.texto.length > 6 ? 'largo' : '';

/* El panal: filas alternas de n y n-1 celdas, como en el símbolo del logo. */
function panal(c) {
  const n = c.gente.length, R = 50, W = 92, H = 80;
  const cols = n <= 5 ? 2 : n <= 13 ? 3 : 4;
  const sitios = [];
  for (let fila = 0; sitios.length < n; fila++) {
    const corta = fila % 2;
    for (let i = 0; i < cols - corta && sitios.length < n; i++) {
      sitios.push([W * i + (corta ? W / 2 : 0) + W / 2, H * fila + R + 3]);
    }
  }
  const ancho = W * cols, alto = Math.max(...sitios.map(s => s[1])) + R + 3;
  const celdas = c.gente.map((p, i) => {
    const [x, y] = sitios[i], puntos = hexagono(x, y, R);
    const nombre = p.nombre.length > 10 ? p.nombre.slice(0, 9) + '…' : p.nombre;
    const estado = p.pagado ? 'pagado' : 'pendiente';
    return `<g class="celda ${estado} ${recienPagado === p.id ? 'nueva' : ''}" ${p.pagado ? 'role="img"' : `role="button" tabindex="0" data-a="cobrar" data-id="${p.id}"`}
      aria-label="${esc(p.nombre)}, ${euros(p.importe)}, ${estado}">
      <clipPath id="h${i}"><polygon points="${puntos}"/></clipPath>
      <polygon class="fondo" points="${puntos}"/>
      ${p.pagado ? `<g clip-path="url(#h${i})"><rect class="miel" x="${x - R}" y="${y - R}" width="${2 * R}" height="${2 * R}"/></g>` : ''}
      <polygon class="borde" points="${puntos}"/>
      <text x="${x}" y="${y - 6}" class="nom">${esc(nombre)}</text>
      <text x="${x}" y="${y + 13}" class="imp">${euros(p.importe)}</text>
      ${p.pagado ? `<path class="ok" d="M${x - 7} ${y + 27}l5 5 9-10"/>` : ''}
    </g>`;
  }).join('');
  return `<svg class="panal c${cols}" viewBox="0 0 ${ancho} ${alto}">${celdas}</svg>`;
}

/* ---------- Pantallas ---------- */

const pantallas = {
  entrar: () => `<main class="entrar">
    <svg class="celdas" viewBox="0 0 300 250" aria-hidden="true">${[[104, 70], [196, 70], [58, 150], [150, 150], [242, 150]].map(([x, y], i) => `<polygon class="${i === 3 ? 'llena' : ''}" points="${hexagono(x, y, 48)}"/>`).join('')}
      <g transform="translate(118.7 120) scale(2.5)">${TRAZOS.cobrar}</g></svg>
    <form data-f="entrar">
      ${logo}
      <h1>Tu iPhone cobra</h1>
      <input name="usuario" aria-label="Tu nombre o el de tu negocio" placeholder="Tu nombre o el de tu negocio" autocomplete="organization" maxlength="20" required>
      <button class="boton miel">Empezar</button>
      ${navigator.standalone === false ? '<p class="pista">Para tenerla como app: Compartir, Añadir a pantalla de inicio</p>' : ''}
    </form>
  </main>`,

  importe: () => barra(nueva.directo ? logo : '', nueva.directo ? '' : 'Dividir un gasto', redondo('ajustes', 'ajustes', 'Ajustes')) + `<main class="importe">
    <div class="cifra">
      <p class="enorme ${cuerpoImporte()} ${nueva.total ? '' : 'vacia'}" id="importe" aria-live="polite">${tecleado()}</p>
      <button class="concepto" data-a="concepto">${esc(nueva.concepto || 'Añadir concepto')}</button>
    </div>
    <div class="teclado">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map(t => `<button data-a="tecla" data-id="${t}" ${t === ',' ? 'aria-label="Coma"' : ''}>${t}</button>`).join('')}
      <button data-a="tecla" data-id="borrar" aria-label="Borrar">${icono('borrar')}</button>
    </div>
    ${boton(nueva.directo ? 'Cobrar' : 'Continuar', 'seguir', 'miel', nueva.total ? '' : 'disabled')}
  </main>` + pestanas(),

  actividad: () => {
    const curso = datos.cuentas.filter(c => pendientes(c).length), hechas = datos.cuentas.filter(c => !pendientes(c).length);
    const hoy = new Date().toDateString();
    const pagos = datos.cuentas.flatMap(ajenos).filter(p => p.pagado && new Date(p.pagado).toDateString() === hoy);
    const fila = c => `<li><button data-a="abrir" data-id="${esc(c.id)}">
      <span><b>${esc(c.concepto)}</b><small>${fecha(c.creada)}, ${c.directo ? hora(c.creada) : c.gente.length + ' personas'}</small></span>
      <span class="der"><b>${euros(c.total)}</b>${pendientes(c).length ? `<small>Faltan ${euros(suma(pendientes(c)))}</small>` : ''}</span>${icono('sigue')}</button></li>`;
    return barra('', '', redondo('ajustes', 'ajustes', 'Ajustes')) + `<main>
      <h1 class="titulo">Actividad</h1>
      <p class="gris">Cobrado hoy</p><p class="enorme largo izq">${euros(suma(pagos)).replace(' €', '<small>€</small>')}</p>
      ${curso.length ? `<h2>Por cobrar</h2><ul class="grupo">${curso.map(fila).join('')}</ul>` : ''}
      ${hechas.length ? `<h2>Cobrados</h2><ul class="grupo">${hechas.map(fila).join('')}</ul>` : ''}
      ${datos.cuentas.length ? '' : '<p class="nada">Aquí verás tus cobros</p>'}
    </main>` + pestanas();
  },

  personas: () => {
    const { partes, valido, resto } = repartir(nueva.total, nueva.gente), n = nueva.gente.length;
    return barra(redondo('atras', 'atras', 'Volver'), esc(nueva.concepto || 'Gasto compartido')) + `<main>
      <p class="enorme">${euros(nueva.total).replace(' €', '<small>€</small>')}</p>
      <ul class="grupo">
        <li><span>Personas</span><span class="pasos"><button data-a="menos" aria-label="Quitar una persona" ${n <= 2 ? 'disabled' : ''}>−</button><b aria-live="polite">${n}</b><button data-a="mas" aria-label="Añadir una persona" ${n >= MAX_PERSONAS ? 'disabled' : ''}>+</button></span></li>
        <li><label class="interruptor"><span>Mi parte está incluida</span><input type="checkbox" data-c="conmigo" ${nueva.conmigo ? 'checked' : ''}></label></li>
      </ul>
      <ul class="grupo">${nueva.gente.map((p, i) => `<li>
        ${p.yo ? '<span>Tú</span>' : `<input data-i="nombre" data-id="${p.id}" value="${esc(p.nombre)}" placeholder="${llamar(p)}" maxlength="16" aria-label="Nombre de ${llamar(p)}" autocomplete="off">`}
        <button class="parte ${p.fijo != null ? 'fijo' : ''}" data-a="ajustar" data-id="${p.id}" aria-label="Cambiar el importe de ${esc(llamar(p))}">${euros(Math.max(0, partes[i]))}</button></li>`).join('')}</ul>
      ${valido ? '<p class="pie-grupo">Toca un importe si alguien paga más o menos</p>'
        : `<p class="pie-grupo aviso" role="alert">${resto < 0 ? `Los importes suman ${euros(-resto)} de más` : `Quedan ${euros(resto)} sin repartir`}</p>`}
      <div class="abajo">${boton('Empezar a cobrar', 'crear', 'miel', valido ? '' : 'disabled')}</div>
    </main>`;
  },

  cuenta: () => {
    const c = cuenta(), faltan = pendientes(c);
    return barra(redondo('atras', 'atras', 'Volver'), esc(c.concepto), redondo('ajustes', 'opciones', 'Opciones del gasto')) + `<main>
      <p class="enorme">${euros(cobrado(c)).replace(' €', '<small>€</small>')}</p>
      <p class="gris centro">de ${euros(suma(ajenos(c)))}</p>
      ${panal(c)}
      <div class="abajo">${faltan.length ? boton(`Cobrar a ${esc(faltan[0].nombre)}`, 'cobrar', 'miel', `data-id="${faltan[0].id}"`) + boton('Recordar por WhatsApp', 'recordar', 'texto') : boton('Ver el recibo', 'recibo')}</div>
    </main>`;
  },

  cobro: () => {
    const p = persona(), f = cobro.fase, directo = cuenta().directo;
    const cifra = `<p class="enorme">${euros(p.importe).replace(' €', '<small>€</small>')}</p>`;
    if (f === 'aceptado') {
      const sig = pendientes(cuenta())[0];
      return `<main class="aceptado" role="status">
        <div class="medio"><p class="cara" aria-hidden="true">:)</p><h1>Pago aceptado</h1>${cifra}${directo ? '' : `<p>${esc(p.nombre)}</p>`}</div>
        ${directo ? boton('Nuevo cobro', 'directo', 'tinta') + boton('Ver el recibo', 'recibo', 'texto')
          : sig ? boton(`Cobrar a ${esc(sig.nombre)}`, 'cobrar', 'tinta', `data-id="${sig.id}"`) + boton('Ver el panal', 'verCuenta', 'texto')
          : boton('Ver el recibo', 'recibo', 'tinta')}</main>`;
    }
    const quien = directo ? esc(cuenta().concepto) : esc(p.nombre);
    if (f === 'rechazado') return barra(redondo('cerrar', 'verCuenta', 'Cerrar'), quien) + `<main class="cobro" role="alert">
      <div class="medio">${cifra}<h1>Tarjeta rechazada</h1><p class="gris">No se ha cobrado nada</p></div>
      ${boton('Volver a intentarlo', 'reintentar')}${boton('Cobrar en efectivo', 'efectivo', 'texto')}</main>`;
    const lector = `<svg class="lector ${f}" viewBox="0 0 240 240" aria-hidden="true">
      <polygon class="onda" points="${hexagono(120, 120, 66)}"/><polygon class="onda dos" points="${hexagono(120, 120, 66)}"/>
      <polygon class="nucleo" points="${hexagono(120, 120, 66)}"/><g transform="translate(79.3 81) scale(3.25)">${TRAZOS.cobrar}</g></svg>`;
    if (f === 'procesando') return barra('', quien) + `<main class="cobro" role="status"><div class="medio">${cifra}${lector}<h1>Procesando</h1></div></main>`;
    return barra(redondo('cerrar', 'verCuenta', 'Cerrar'), quien) + `<main class="cobro">
      ${conSquare()
        ? `<div class="medio">${cifra}${lector}<h1 id="senal" role="status">Conectando</h1></div>
           ${boton('Cobrar con tarjeta', 'square', 'miel', 'id="listo" disabled')}`
        : `<button class="medio" data-a="acercar">${cifra}${lector}<h1 id="senal" role="status">Acerca la tarjeta o el móvil</h1></button>`}
      ${boton('Cobrar en efectivo', 'efectivo', 'texto')}</main>`;
  },

  recibo: () => {
    const c = cuenta();
    return barra(redondo('cerrar', 'actividad', 'Cerrar'), 'Recibo') + `<main>
      <article class="ticket">${logo}<h1>${esc(c.concepto)}</h1><p>${fecha(c.creada)}, ${hora(c.creada)}</p>
        <ul>${c.gente.map(p => `<li><span>${esc(p.nombre)}<small>${METODOS[p.metodo]}</small></span><b>${euros(p.importe)}</b></li>`).join('')}</ul>
        <p class="total"><span>Total</span><b>${euros(c.total)}</b></p></article>
      <div class="abajo">${boton('Compartir recibo', 'compartir')}${boton(c.directo ? 'Repetir cobro' : 'Repetir gasto', 'repetir', 'texto')}</div>
    </main>`;
  }
};

function pintar(arriba) {
  const app = $('#app'), y = app.querySelector('main')?.scrollTop || 0, misma = app.dataset.vista === vista;
  app.innerHTML = pantallas[vista]();
  app.dataset.vista = vista; app.dataset.entra = arriba && !misma ? 'si' : '';
  if (!arriba) app.querySelector('main').scrollTop = y;
}
function ir(v) {
  clearTimeout(reloj); soltar();
  // Un cobro directo sin pagar no se guarda: al cerrarlo se vuelve al teclado con el mismo importe.
  if (v !== 'cobro' && cuenta()?.directo && pendientes(cuenta()).length) {
    const c = cuenta();
    nueva = { directo: true, concepto: c.concepto === 'Cobro' ? '' : c.concepto, texto: aTexto(c.total), total: c.total };
    datos.cuentas = datos.cuentas.filter(x => x !== c); abierta = null; v = 'importe';
  }
  vista = v; pintar(true); recienPagado = null;
  if (v === 'cobro' && cobro.fase === 'espera') escuchar();
}
const aTexto = c => (c % 100 ? (c / 100).toFixed(2).replace(/0$/, '') : String(c / 100)).replace('.', ',');

/* ---------- Conexión: otro móvil o Square avisan de que el cobro está pagado ---------- */

const azar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghijklmnopqrstuvwxyz234567'[b % 32]).join('');
let mesa = leer('zumbi-mesa');
if (!mesa) escribir('zumbi-mesa', mesa = { codigo: azar(10), secreto: azar(32) });
// Los cobros reales usan un código aparte, que solo conoce Square: el enlace de pago no puede darlos por cobrados.
const mesaActiva = () => conSquare() ? datos.mesaSquare : mesa;
const enlace = () => new URL('pagar.html?m=' + mesa.codigo, location.href).href;

let remoto = null;
const cerrarRemoto = (id, secreto) => rpc('zumbi_cerrar', { id, secreto }).catch(() => {});
function soltar() {
  if (!remoto) return;
  remoto.vivo = false;
  if (remoto.id && !remoto.pagado) cerrarRemoto(remoto.id, remoto.mesa.secreto);
  remoto = null;
}
async function escuchar() {
  const r = remoto = { vivo: true, mesa: mesaActiva() }, c = cuenta(), p = persona(), real = conSquare();
  const senal = (t, listo) => {
    if (!r.vivo || !$('#senal')) return;
    if ($('#senal').textContent !== t) $('#senal').textContent = t;
    if ($('#listo')) $('#listo').disabled = !listo;
  };
  while (r.vivo) {
    try {
      if (!r.id) {
        r.id = await rpc('zumbi_abrir', { mesa: r.mesa.codigo, secreto: r.mesa.secreto, de: datos.usuario, concepto: c.concepto, nombre: p.nombre, importe: p.importe, rechazar: !real && rechazar });
        if (!r.vivo) return cerrarRemoto(r.id, r.mesa.secreto);
      }
      const estado = await rpc('zumbi_estado', { id: r.id, secreto: r.mesa.secreto });
      if (!r.vivo) return;
      if (estado === 'pagado') { r.pagado = true; return aceptar(real ? 'tarjeta' : 'presentacion'); }
      if (estado === 'rechazado') { rechazar = false; cobro.fase = 'rechazado'; ir('cobro'); return sonar(false); }
      if (estado === 'cerrado' || !estado) { r.id = null; await espera(900); continue; }
      senal(real ? (r.enSquare ? 'Termina el cobro en Square' : 'Listo para cobrar') : estado === 'visto' ? 'Pagando desde su móvil' : 'Acerca la tarjeta o el móvil', true);
    } catch { senal(real ? 'Sin conexión' : 'Acerca la tarjeta o el móvil', false); }
    await espera(900);
  }
}

/* Abre la app Square con el importe puesto. Al terminar, Square abre cobrado.html, que avisa a escuchar(). */
const abrirApp = url => { location.href = url; };
function cobrarEnSquare() {
  if (!remoto?.id) return;
  remoto.enSquare = true;
  abrirApp('square-commerce-v1://payment/create?data=' + encodeURIComponent(JSON.stringify({
    amount_money: { amount: String(persona().importe), currency_code: 'EUR' },
    callback_url: new URL('cobrado.html', location.href).href,
    client_id: datos.square, version: '1.3', notes: 'ZumBi: ' + cuenta().concepto, state: remoto.mesa.codigo,
    options: { supported_tender_types: ['CREDIT_CARD'], auto_return: true }
  })));
  const r = remoto;
  setTimeout(() => { if (r.vivo && !document.hidden) avisar('¿Tienes instalada la app Square?'); }, 3000);
}

/* El contacto se elige en WhatsApp: ZumBi no guarda teléfonos. */
function mensajeRecordatorio(c, p) {
  const nombre = /^Usuario \d+$/.test(p.nombre) ? '' : ', ' + p.nombre;
  const gasto = c.concepto === 'Gasto compartido' ? `l gasto que compartimos el ${fecha(c.creada)}` : ` "${c.concepto}", del ${fecha(c.creada)}`;
  return `Hola${nombre}. Esto es solo un recordatorio de${gasto}.\n\nTu parte: ${euros(p.importe)}\n\n¡Gracias! :)`;
}
function abrirWhatsApp(texto) {
  const t = encodeURIComponent(texto);
  if (!/iPhone|iPad|Android/.test(navigator.userAgent)) return void window.open('https://wa.me/?text=' + t, '_blank', 'noopener');
  abrirApp('whatsapp://send?text=' + t);
  setTimeout(() => { if (!document.hidden) avisar('¿Tienes instalado WhatsApp?'); }, 3000);
}

/* ---------- Cobro ---------- */

/* Zumbido de abeja: dos ondas de sierra casi iguales, con temblor de tono y aleteo de volumen.
   Cada vuelo es [inicio, duración, tono inicial, tono final], en segundos y hercios. */
const VUELOS = { bien: [[0, .15, 210, 250], [.2, .45, 230, 370]], mal: [[0, .22, 170, 150], [.27, .45, 150, 95]] };
function zumbar(ctx, vuelos, t0) {
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass'; filtro.frequency.value = 2400; filtro.connect(ctx.destination);
  const onda = (tipo, hz, t, fin) => { const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = hz; o.start(t); o.stop(fin); return o; };
  const nivel = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  for (const [inicio, dura, de, a] of vuelos) {
    const t = t0 + inicio, fin = t + dura, volumen = nivel(0), aleteo = nivel(.75), temblor = nivel(9);
    volumen.gain.setValueAtTime(0, t); volumen.gain.linearRampToValueAtTime(.22, t + .03);
    volumen.gain.setValueAtTime(.22, fin - .1); volumen.gain.linearRampToValueAtTime(0, fin);
    onda('sine', 32, t, fin).connect(nivel(.25)).connect(aleteo.gain);
    onda('sine', 13, t, fin).connect(temblor);
    for (const desafine of [-9, 9]) {
      const o = onda('sawtooth', de, t, fin);
      o.detune.value = desafine; o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(a, fin);
      temblor.connect(o.frequency); o.connect(aleteo);
    }
    aleteo.connect(volumen).connect(filtro);
  }
}
let audio;
/* El iPhone solo deja sonar a una web si el sonido se activa al tocar la pantalla. */
function despertarAudio() {
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch { /* sin sonido */ }
}
function sonar(bien) {
  despertarAudio();
  try { zumbar(audio, bien ? VUELOS.bien : VUELOS.mal, audio.currentTime + .02); } catch { /* sin sonido */ }
}
/* iOS no deja vibrar a las webs, pero sí da el toque háptico de sus interruptores. */
const toque = () => $('#haptico').click();

function aceptar(metodo) {
  const p = persona();
  if (p.pagado) return;
  p.pagado = Date.now(); p.metodo = metodo;
  guardar(); cobro.fase = 'aceptado'; ir('cobro'); recienPagado = p.id; sonar(true); toque();
}
function presentar() {
  if (cobro.fase !== 'espera' || conSquare()) return;
  const falla = rechazar;
  cobro.fase = 'procesando'; ir('cobro');
  reloj = setTimeout(() => {
    if (!falla) return aceptar('presentacion');
    rechazar = false; cobro.fase = 'rechazado'; ir('cobro'); sonar(false);
  }, 1300);
}
function cobrarDirecto(concepto, total) {
  const ahora = Date.now();
  datos.cuentas.unshift({
    id: 'c' + ahora, directo: true, concepto: concepto.trim() || 'Cobro', total, creada: ahora,
    gente: [{ id: 0, nombre: 'Cliente', yo: false, importe: total, pagado: null, metodo: null }]
  });
  abierta = datos.cuentas[0].id; acciones.cobrar(0);
}

/* ---------- Hojas y avisos ---------- */

function hoja(titulo, html) {
  const d = $('#dialogo');
  d.innerHTML = `<div class="asa"></div><header><h2>${titulo}</h2>${redondo('cerrar', 'cerrar', 'Cerrar')}</header>${html}`;
  if (!d.open) d.showModal();
}
const cerrar = () => $('#dialogo').close();
let relojAviso;
function avisar(t) {
  const a = $('#mensaje'); a.textContent = t; a.classList.add('ver');
  clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('ver'), 2600);
}

function tecla(t) {
  let v = nueva.texto;
  if (t === 'borrar') v = v.slice(0, -1);
  else if (t === ',') { if (v.includes(',')) return; v = (v || '0') + ','; }
  else v = v === '0' ? t : v + t;
  if (/,\d{3}/.test(v) || (aCentimos(v.replace(/,$/, '') || '0') > MAX_IMPORTE)) return;
  nueva.texto = v === '0' && t === 'borrar' ? '' : v;
  nueva.total = aCentimos(nueva.texto.replace(/,$/, '') || '0');
  const i = $('#importe');
  i.innerHTML = tecleado(); i.className = `enorme ${cuerpoImporte()} ${nueva.texto ? '' : 'vacia'}`;
  $('[data-a=seguir]').disabled = !nueva.total;
}

function atras() {
  if ($('#dialogo').open) return cerrar();
  if (vista === 'cobro' && cobro.fase === 'procesando') return;
  if (vista === 'cobro') return ir('cuenta');
  if (vista === 'personas') return ir('importe');
  if (vista === 'cuenta' || vista === 'recibo') return ir('actividad');
  if (vista === 'actividad') acciones.directo();
}

/* ---------- Acciones ---------- */

const acciones = {
  atras, tecla, cerrar,
  directo: () => { nueva = cobroNuevo(); abierta = null; ir('importe'); },
  nueva: () => {
    nueva = { ...cobroNuevo(), directo: false, conmigo: true, gente: [0, 1, 2, 3].map(i => ({ id: i, nombre: '', yo: i === 0, fijo: null })) };
    abierta = null; ir('importe');
  },
  actividad: () => ir('actividad'),
  verCuenta: () => ir('cuenta'),
  recibo: () => ir('recibo'),
  seguir: () => { if (nueva.total) nueva.directo ? cobrarDirecto(nueva.concepto, nueva.total) : ir('personas'); },
  concepto: () => {
    hoja('Concepto', `<form data-f="concepto"><input name="concepto" aria-label="Concepto" maxlength="28" placeholder="Café, clase, cena" value="${esc(nueva.concepto)}" autocomplete="off" enterkeyhint="done">
      <button class="boton miel">Guardar</button></form>`);
    $('#dialogo input').focus();
  },
  repetir: () => {
    const c = cuenta();
    if (c.directo) return cobrarDirecto(c.concepto, c.total);
    nueva = { directo: false, concepto: c.concepto, texto: aTexto(c.total), total: c.total, conmigo: c.gente[0].yo, gente: c.gente.map((p, i) => ({ id: i, nombre: p.yo || /^Usuario \d+$/.test(p.nombre) ? '' : p.nombre, yo: p.yo, fijo: null })) };
    ir('personas');
  },
  mas: () => {
    nueva.gente.push({ id: Math.max(...nueva.gente.map(p => p.id)) + 1, nombre: '', yo: false, fijo: null });
    pintar();
  },
  menos: () => { if (nueva.gente.length > 2) { nueva.gente.pop(); pintar(); } },
  ajustar: id => {
    const i = nueva.gente.findIndex(p => p.id === +id), p = nueva.gente[i], actual = Math.max(0, repartir(nueva.total, nueva.gente).partes[i]);
    hoja(p.yo ? 'Tu parte' : 'Parte de ' + esc(llamar(p)), `<form data-f="ajustar" data-id="${p.id}">
      <input name="parte" aria-label="Importe en euros" inputmode="decimal" value="${(actual / 100).toFixed(2).replace('.', ',')}" autocomplete="off">
      <p class="aviso" id="error" role="alert" hidden></p><button class="boton miel">Guardar</button>
      ${p.fijo != null ? boton('Volver a partes iguales', 'igualar', 'texto', `type="button" data-id="${p.id}"`) : ''}</form>`);
    $('#dialogo input').select();
  },
  igualar: id => { nueva.gente.find(p => p.id === +id).fijo = null; cerrar(); pintar(); },
  crear: () => {
    const { partes, valido } = repartir(nueva.total, nueva.gente);
    if (!valido) return;
    const ahora = Date.now();
    const c = {
      id: 'c' + ahora, concepto: nueva.concepto.trim() || 'Gasto compartido', total: nueva.total, creada: ahora,
      gente: nueva.gente.map((p, i) => ({
        id: p.id, nombre: llamar(p), yo: p.yo, importe: partes[i],
        pagado: p.yo || partes[i] === 0 ? ahora : null, metodo: p.yo ? 'propia' : partes[i] === 0 ? 'efectivo' : null
      }))
    };
    datos.cuentas.unshift(c); guardar(); abierta = c.id; ir(pendientes(c).length ? 'cuenta' : 'recibo');
  },
  abrir: id => { abierta = id; ir(pendientes(cuenta()).length ? 'cuenta' : 'recibo'); },
  recordar: id => {
    const c = cuenta(), faltan = pendientes(c), p = id == null ? faltan.length === 1 && faltan[0] : faltan.find(p => p.id === +id);
    if (p) { cerrar(); return abrirWhatsApp(mensajeRecordatorio(c, p)); }
    hoja('¿A quién se lo recuerdas?', `<ul class="grupo">${faltan.map(p => `<li><button data-a="recordar" data-id="${p.id}"><span>${esc(p.nombre)}</span><span class="gris">${euros(p.importe)}</span>${icono('sigue')}</button></li>`).join('')}</ul>`);
  },
  cobrar: id => { cobro = { pid: +id, fase: 'espera' }; ir('cobro'); },
  reintentar: () => { cobro.fase = 'espera'; ir('cobro'); },
  acercar: presentar,
  square: cobrarEnSquare,
  efectivo: () => aceptar('efectivo'),
  compartir: async () => {
    const c = cuenta(), sinCargo = c.gente.some(p => p.metodo === 'presentacion');
    const text = `${c.concepto}: ${euros(c.total)}\n` + c.gente.map(p => `${p.nombre}: ${euros(p.importe)}`).join('\n') + (sinCargo ? '\nPresentación de ZumBi, sin cargo' : '');
    try {
      if (navigator.share) await navigator.share({ title: 'ZumBi', text });
      else { await navigator.clipboard.writeText(text); avisar('Recibo copiado'); }
    } catch (e) { if (e.name !== 'AbortError') avisar('No se ha podido compartir'); }
  },
  ajustes: () => hoja('Ajustes', `
    <ul class="grupo">
      <li><button data-a="conectar"><span>Cobro con tarjeta</span><span class="gris">${conSquare() ? 'Square' : 'Sin conectar'}</span>${icono('sigue')}</button></li>
      ${conSquare() ? '' : `<li><button data-a="codigo"><span>Pagar desde otro móvil</span>${icono('sigue')}</button></li>
      <li><label class="interruptor"><span>Rechazar el próximo cobro</span><input type="checkbox" data-c="rechazar" ${rechazar ? 'checked' : ''}></label></li>`}
    </ul>
    ${conSquare() ? '' : '<p class="pie-grupo">Hasta que conectes Square, los cobros con tarjeta son de presentación y no mueven dinero</p>'}
    <ul class="grupo"><li><button class="peligro" data-a="pedirBorrado">Borrar los datos de ZumBi</button></li></ul>`),
  conectar: () => conSquare()
    ? hoja('Square', `<p>Los cobros con tarjeta son reales y llegan a tu cuenta de Square.</p>${boton('Desconectar', 'desconectar', 'gris-boton')}`)
    : hoja('Conectar Square', `<p>Square cobra la tarjeta en este mismo iPhone. Necesitas su app instalada y una cuenta activada.</p>
      <form data-f="square"><input name="id" aria-label="Application ID de Square" placeholder="sq0idp-…" autocomplete="off" autocapitalize="none" spellcheck="false">
      <p class="aviso" id="error" role="alert" hidden>El Application ID empieza por sq0idp-</p><button class="boton miel">Conectar</button></form>`),
  desconectar: () => { delete datos.square; delete datos.mesaSquare; guardar(); cerrar(); if (vista === 'cobro' && cobro.fase === 'espera') ir('cobro'); avisar('Square desconectado'); },
  codigo: () => {
    const q = qrcode(0, 'M'); q.addData(enlace()); q.make();
    hoja('Pagar desde otro móvil', `<div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div><p class="gris centro">Muestra el cobro que tengas abierto</p>
      ${boton('Enviar enlace', 'pasar')}`);
  },
  pasar: async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Pagar con ZumBi', url: enlace() });
      else { await navigator.clipboard.writeText(enlace()); cerrar(); avisar('Enlace copiado'); }
    } catch (e) { if (e.name !== 'AbortError') avisar('No se ha podido compartir'); }
  },
  opciones: () => hoja(esc(cuenta().concepto), `<ul class="grupo"><li><button class="peligro" data-a="eliminar">Eliminar este gasto</button></li></ul><p class="pie-grupo">Se borran también los cobros anotados. El dinero ya cobrado no se devuelve</p>`),
  eliminar: () => { datos.cuentas = datos.cuentas.filter(c => c.id !== abierta); guardar(); cerrar(); ir('actividad'); avisar('Gasto eliminado'); },
  pedirBorrado: () => hoja('¿Borrar los datos?', `<p>Se borran tu nombre, la actividad y la conexión con Square de este iPhone.</p>${boton('Borrar', 'borrarTodo', 'rojo')}`),
  borrarTodo: () => { datos = { usuario: '', cuentas: [], v: 2 }; nueva = cobroNuevo(); abierta = null; rechazar = false; guardar(); cerrar(); ir('entrar'); }
};

const formularios = {
  entrar: f => { const n = f.usuario.value.trim(); if (n) { datos.usuario = n; guardar(); ir('importe'); } },
  concepto: f => { nueva.concepto = f.concepto.value.trim(); cerrar(); pintar(); },
  square: f => {
    const id = f.id.value.trim();
    if (!/^sq0idp-[\w-]{10,}$/.test(id)) return void ($('#error').hidden = false);
    datos.square = id; datos.mesaSquare = { codigo: azar(10), secreto: azar(32) }; guardar(); cerrar(); avisar('Square conectado');
    if (vista === 'cobro' && cobro.fase === 'espera') ir('cobro');
  },
  ajustar: f => {
    const v = aCentimos(f.parte.value), e = $('#error');
    e.hidden = false;
    if (v == null) return void (e.textContent = 'Escribe un importe, por ejemplo 12,50');
    if (v > nueva.total) return void (e.textContent = `No puede superar ${euros(nueva.total)}`);
    nueva.gente.find(p => p.id === +f.dataset.id).fijo = v;
    cerrar(); pintar();
  }
};

document.addEventListener('click', e => {
  despertarAudio();
  const b = e.target.closest('[data-a]');
  if (b && !b.disabled) { if (e.isTrusted) toque(); acciones[b.dataset.a](b.dataset.id); }
  else if (e.target === $('#dialogo')) cerrar();
});
document.addEventListener('submit', e => { e.preventDefault(); formularios[e.target.dataset.f](e.target); });
document.addEventListener('input', e => {
  if (e.target.dataset.i === 'nombre') nueva.gente.find(p => p.id === +e.target.dataset.id).nombre = e.target.value;
});
document.addEventListener('change', e => {
  const c = e.target.dataset.c;
  if (c === 'rechazar') { rechazar = e.target.checked; if (remoto) ir('cobro'); }
  if (c === 'conmigo') {
    nueva.gente[0].yo = nueva.conmigo = e.target.checked;
    pintar();
  }
});
document.addEventListener('keydown', e => {
  if (e.target.matches('.celda') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return acciones.cobrar(e.target.dataset.id); }
  if (vista !== 'importe' || $('#dialogo').open) return;
  if (/^\d$/.test(e.key)) tecla(e.key);
  if (e.key === ',' || e.key === '.') tecla(',');
  if (e.key === 'Backspace') tecla('borrar');
  if (e.key === 'Enter' && !e.target.matches('button')) acciones.seguir();
});

/* El gesto «atrás» vuelve a la pantalla anterior en vez de salir de la app. */
try {
  history.pushState(0, '');
  addEventListener('popstate', () => { atras(); history.pushState(0, ''); });
} catch { /* abierto como archivo local */ }

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
pintar(true);
