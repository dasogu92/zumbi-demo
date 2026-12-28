'use strict';
/* ZumBi, demo. Todos los importes van en céntimos. No se conecta a ningún banco ni pasarela. */

const CLAVE = 'zumbi-demo-1';
const MAX_PERSONAS = 20;
const NOMBRES = ['Marta', 'Luis', 'Carmen', 'Pablo', 'Lucía', 'Javi', 'Elena', 'Diego', 'Sara', 'Hugo',
  'Nuria', 'Iván', 'Paula', 'Óscar', 'Irene', 'Raúl', 'Alba', 'Mario', 'Clara'];
const METODOS = { tarjeta: 'Tarjeta o móvil', bizum: 'Bizum', efectivo: 'Efectivo', propia: 'Tu parte' };

/* ---------- Dinero ---------- */

const aCentimos = t => {
  t = String(t).trim().replace(/\s|€/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(parseFloat(t) * 100) : null;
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

const ejemplo = () => {
  const dia = 864e5, hoy = Date.now();
  const hecha = (concepto, total, nombres, antes, metodos) => {
    const gente = nombres.map((nombre, i) => ({ id: i, nombre, yo: i === 0 }));
    const { partes } = repartir(total, gente);
    return {
      id: 'ej' + antes, concepto, total, creada: hoy - antes * dia,
      gente: gente.map((p, i) => ({ ...p, importe: partes[i], pagado: hoy - antes * dia + i * 4e4, metodo: i ? metodos[i % metodos.length] : 'propia' }))
    };
  };
  return [
    hecha('Cena de equipo', 18640, ['Tú', 'Marta', 'Luis', 'Carmen', 'Pablo', 'Lucía'], 3, ['tarjeta', 'bizum', 'tarjeta']),
    hecha('Regalo de Elena', 7500, ['Tú', 'Javi', 'Sara', 'Diego'], 12, ['bizum', 'tarjeta'])
  ];
};

let datos;
try { datos = JSON.parse(localStorage.getItem(CLAVE)); } catch { datos = null; }
if (!datos || !Array.isArray(datos.cuentas)) datos = { usuario: '', cuentas: ejemplo() };
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch { /* modo privado */ } };

let vista = datos.usuario ? 'inicio' : 'entrar';
let nueva = null;        // cuenta que se está creando
let abierta = null;      // id de la cuenta abierta
let cobro = null;        // { pid, metodo, fase }
let recienPagado = null; // celda que debe animarse
let rechazar = false;    // el próximo pago con tarjeta falla
let reloj = 0;

const cuenta = () => datos.cuentas.find(c => c.id === abierta);
const persona = () => cuenta().gente.find(p => p.id === cobro.pid);
const pendientes = c => c.gente.filter(p => !p.pagado);
const suma = (lista) => lista.reduce((s, p) => s + p.importe, 0);
const ajenos = c => c.gente.filter(p => !p.yo);
const cobrado = c => suma(ajenos(c).filter(p => p.pagado));
const borrador = (concepto = '', total = 0, nombres = ['Tú', 'Marta', 'Luis', 'Carmen'], yo = true) => ({
  concepto, total, conmigo: yo,
  gente: nombres.map((nombre, i) => ({ id: i, nombre, yo: yo && i === 0, fijo: null }))
});

/* ---------- Piezas ---------- */

const $ = s => document.querySelector(s);
const fecha = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
const hora = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const logo = '<svg class="logo" viewBox="0 0 213.3 40.9" role="img" aria-label="ZumBi"><use href="#logo"/></svg>';
const boton = (texto, accion, clase = 'verde', extra = '') => `<button class="boton ${clase}" data-a="${accion}" ${extra}>${texto}</button>`;

const cabecera = atras => `<header class="barra">
  ${atras ? '<button class="redondo" data-a="atras" aria-label="Volver"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' : logo}
  ${atras ? logo : ''}
  <button class="redondo" data-a="menu" aria-label="Menú"><svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg></button>
</header>`;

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
    const nombre = p.nombre.length > 9 ? p.nombre.slice(0, 8) + '…' : p.nombre;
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
  entrar: () => `<main class="amarilla entrar">
    ${logo}
    <form data-f="entrar">
      <h1>Paga uno.<br>Cobra a todos.</h1>
      <label for="usuario">Tu nombre</label>
      <input id="usuario" name="usuario" autocomplete="given-name" maxlength="20" required>
      <button class="boton negro">Entrar</button>
    </form>
    <p class="nota">${navigator.standalone === false ? 'Para instalarla: Compartir y «Añadir a pantalla de inicio».<br>' : ''}Demo. No se hace ningún cargo real.</p>
  </main>`,

  inicio: () => {
    const curso = datos.cuentas.filter(c => pendientes(c).length);
    const hechas = datos.cuentas.filter(c => !pendientes(c).length);
    const falta = curso.reduce((s, c) => s + suma(pendientes(c)), 0);
    const fila = c => `<li><button class="fila" data-a="abrir" data-id="${esc(c.id)}">
      <span><b>${esc(c.concepto)}</b><small>${fecha(c.creada)}, ${c.directo ? hora(c.creada) : c.gente.length + ' personas'}</small></span>
      <span class="der"><b>${euros(c.total)}</b><small>${pendientes(c).length ? 'Faltan ' + euros(suma(pendientes(c))) : 'Cobrado'}</small></span>
    </button></li>`;
    return cabecera() + `<main>
      <p class="saludo">Hola, ${esc(datos.usuario)}</p>
      <p class="etiqueta">Te deben</p>
      <p class="grande">${euros(falta)}</p>
      <div class="acciones">
        ${boton('Cobrar un importe', 'directo')}
        ${boton('Dividir un gasto', 'nueva', 'turquesa')}
        ${datos.cuentas.length ? boton(`Repetir último, ${euros(datos.cuentas[0].total)}`, 'repetir', 'gris') : ''}
      </div>
      ${curso.length ? `<h2>En curso</h2><ul class="lista">${curso.map(fila).join('')}</ul>` : ''}
      ${hechas.length ? `<h2>Historial</h2><ul class="lista">${hechas.map(fila).join('')}</ul>` : ''}
    </main>`;
  },

  importe: () => cabecera(true) + `<main class="fija">
    <label class="etiqueta" for="concepto">${nueva.directo ? 'Concepto (opcional)' : '¿Qué habéis pagado?'}</label>
    <input id="concepto" data-i="concepto" maxlength="28" placeholder="${nueva.directo ? 'Café, clase, entrada…' : 'Cena, taxi, regalo…'}" value="${esc(nueva.concepto)}" autocomplete="off">
    <p class="etiqueta centro">Introduce el importe</p>
    <p class="grande centro" id="importe" aria-live="polite">${euros(nueva.total)}</p>
    <div class="teclado">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(t => `<button data-a="tecla" data-id="${t}">${t}</button>`).join('')}
      <button data-a="tecla" data-id="borrar" aria-label="Borrar"><svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6zM12 10l4 4m0-4l-4 4"/></svg></button>
    </div>
    ${boton(nueva.directo ? 'Cobrar' : 'Aceptar', 'aPersonas', 'verde', nueva.total ? '' : 'disabled')}
  </main>`,

  personas: () => {
    const { partes, valido, resto } = repartir(nueva.total, nueva.gente);
    const n = nueva.gente.length;
    return cabecera(true) + `<main>
      <p class="etiqueta">${esc(nueva.concepto || 'Gasto compartido')}</p>
      <p class="grande">${euros(nueva.total)}</p>
      <div class="contador">
        <span>Personas</span>
        <button data-a="menos" aria-label="Quitar una persona" ${n <= 2 ? 'disabled' : ''}>−</button>
        <b aria-live="polite">${n}</b>
        <button data-a="mas" aria-label="Añadir una persona" ${n >= MAX_PERSONAS ? 'disabled' : ''}>+</button>
      </div>
      <label class="interruptor"><span>Mi parte está incluida</span><input type="checkbox" data-c="conmigo" ${nueva.conmigo ? 'checked' : ''}></label>
      <ul class="lista personas">${nueva.gente.map((p, i) => `<li>
        ${p.yo ? '<span class="yo">Tú</span>' : `<input data-i="nombre" data-id="${p.id}" value="${esc(p.nombre)}" maxlength="16" aria-label="Nombre de la persona ${i + 1}" autocomplete="off">`}
        <button class="parte ${p.fijo != null ? 'fijo' : ''}" data-a="ajustar" data-id="${p.id}" aria-label="Cambiar el importe de ${esc(p.nombre)}">${euros(Math.max(0, partes[i]))}</button>
      </li>`).join('')}</ul>
      <p class="nota">Toca un nombre o un importe para cambiarlo. El resto se recalcula solo.</p>
      ${valido ? '' : `<p class="aviso" role="alert">${resto < 0 ? `Los importes suman ${euros(-resto)} de más.` : `Quedan ${euros(resto)} sin repartir bien.`} Cambia algún importe para continuar.</p>`}
      <div class="pie">${boton('Empezar a cobrar', 'crear', 'verde', valido ? '' : 'disabled')}</div>
    </main>`;
  },

  cuenta: () => {
    const c = cuenta(), faltan = pendientes(c), total = suma(ajenos(c));
    return cabecera(true) + `<main>
      <p class="etiqueta">${esc(c.concepto)}</p>
      <p class="grande">${euros(cobrado(c))}</p>
      <p class="sub">cobrados de ${euros(total)}</p>
      ${panal(c)}
      <div class="pie">${faltan.length
        ? boton(`Cobrar a ${esc(faltan[0].nombre)}`, 'cobrar', 'verde', `data-id="${faltan[0].id}"`)
        : boton('Ver el recibo', 'recibo')}</div>
    </main>`;
  },

  cobro: () => {
    const p = persona(), f = cobro.fase, directo = cuenta().directo;
    if (f === 'aceptado') {
      const sig = pendientes(cuenta())[0];
      return `<main class="amarilla aceptado" role="status">
        <div><h1>Pago aceptado</h1><p class="cara" aria-hidden="true">:)</p>
        <p class="grande">${euros(p.importe)}</p><p>${directo ? METODOS[p.metodo] : `${esc(p.nombre)}, ${METODOS[p.metodo].toLowerCase()}`}</p></div>
        <div class="acciones">
          ${directo ? boton('Nuevo cobro', 'directo', 'negro') + boton(`Repetir ${euros(p.importe)}`, 'repetirEste', 'linea') + boton('Ver el recibo', 'recibo', 'linea')
            : sig ? boton(`Cobrar a ${esc(sig.nombre)}`, 'cobrar', 'negro', `data-id="${sig.id}"`) + boton('Ver el panal', 'verCuenta', 'linea')
                : boton('Todo cobrado, ver el recibo', 'recibo', 'negro')}
        </div></main>`;
    }
    if (f === 'rechazado') return cabecera(true) + `<main class="fija" role="alert">
      <div class="medio"><h1>Pago rechazado</h1><p>La tarjeta ${directo ? '' : `de ${esc(p.nombre)} `}no ha autorizado ${euros(p.importe)}. No se ha cobrado nada.</p></div>
      <div class="acciones">${boton('Volver a intentarlo', 'reintentar')}${boton('Cobrar con Bizum', 'metodo', 'turquesa', 'data-id="bizum"')}</div></main>`;
    if (f === 'procesando') return cabecera() + `<main class="fija" role="status">
      <div class="medio">${ondas('girando')}<h1>${cobro.metodo === 'bizum' ? `Esperando a que ${directo ? 'el cliente' : esc(p.nombre)} acepte` : 'Procesando el pago'}</h1><p class="grande">${euros(p.importe)}</p></div></main>`;

    const pestanas = `<div class="pestanas" role="group" aria-label="Forma de pago">${['tarjeta', 'bizum', 'efectivo'].map(m =>
      `<button data-a="metodo" data-id="${m}" aria-pressed="${cobro.metodo === m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>`;
    const cuerpo = {
      tarjeta: () => `<button class="acercar" data-a="acercar">
          ${ondas('')}<span>Acerca tu tarjeta o móvil a la parte trasera de este teléfono</span></button>
        ${RED.url ? '<p class="centro" id="senal" role="status">Conectando…</p>' : ''}
        ${RED.url && navigator.share ? boton('Pasar el cobro a otro móvil', 'pasar', 'turquesa') : ''}
        <p class="nota centro">Demo: toca el hexágono para simular.</p>`,
      bizum: () => `<form data-f="bizum" class="medio"><label for="tel">Teléfono ${directo ? 'del cliente' : `de ${esc(p.nombre)}`}</label>
        <input id="tel" name="tel" inputmode="tel" value="600 000 000" autocomplete="off">
        <p class="aviso" id="errorTel" role="alert" hidden>Escribe un móvil español de 9 cifras.</p>
        <button class="boton verde">Pedir ${euros(p.importe)}</button>
        <p class="nota">Demo: no se envía ninguna solicitud.</p></form>`,
      efectivo: () => `<div class="medio"><p>${directo ? 'Anota que te han pagado en mano.' : `Anota que ${esc(p.nombre)} te ha dado su parte en mano.`}</p>${boton('Marcar como pagado', 'efectivo')}</div>`
    }[cobro.metodo]();
    return cabecera(true) + `<main class="fija">
      <p class="etiqueta centro">${directo ? esc(cuenta().concepto) : esc(p.nombre) + ' paga'}</p><p class="grande centro">${euros(p.importe)}</p>
      ${pestanas}${cuerpo}${boton('Cancelar', 'verCuenta', 'gris')}</main>`;
  },

  recibo: () => {
    const c = cuenta();
    return cabecera(true) + `<main>
      <h1>${esc(c.concepto)}</h1><p class="sub">${fecha(c.creada)}</p>
      <p class="grande">${euros(c.total)}</p>
      <ul class="lista recibo">${c.gente.map(p => `<li><span><b>${esc(p.nombre)}</b><small>${METODOS[p.metodo]}${p.yo ? '' : ', ' + hora(p.pagado)}</small></span><b>${euros(p.importe)}</b></li>`).join('')}</ul>
      <p class="nota">Recibo de demostración, sin validez como justificante.</p>
      <div class="pie acciones">${boton('Compartir recibo', 'compartir')}${boton('Volver al inicio', 'inicio', 'turquesa')}</div>
    </main>`;
  }
};

function pintar(arriba) {
  $('#app').innerHTML = pantallas[vista]();
  $('#app').dataset.vista = vista;
  if (arriba) $('#app').scrollTop = 0;
}
function ir(v) {
  clearTimeout(reloj); soltar();
  if (v !== 'cobro' && cuenta()?.directo && pendientes(cuenta()).length) {
    datos.cuentas = datos.cuentas.filter(c => c.id !== abierta); abierta = null; v = 'inicio';
  }
  vista = v; pintar(true); recienPagado = null;
  if (v === 'cobro' && cobro.fase === 'espera' && cobro.metodo === 'tarjeta') escuchar();
}

/* ---------- Conexión con el otro móvil ---------- */

/* El código identifica este móvil en el enlace de cobro y no cambia aunque se reinicie la demo. */
const azar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghijklmnopqrstuvwxyz234567'[b % 32]).join('');
let mesa;
try { mesa = JSON.parse(localStorage.getItem('zumbi-mesa')); } catch { /* sin almacenamiento */ }
if (!mesa) {
  mesa = { codigo: azar(10), secreto: azar(32) };
  try { localStorage.setItem('zumbi-mesa', JSON.stringify(mesa)); } catch { /* modo privado */ }
}
const enlace = () => new URL('pagar.html?m=' + mesa.codigo, location.href).href;

let remoto = null;
const cerrarRemoto = id => rpc('zumbi_cerrar', { id, secreto: mesa.secreto }).catch(() => {});
function soltar() {
  if (!remoto) return;
  remoto.vivo = false;
  if (remoto.id && !remoto.pagado) cerrarRemoto(remoto.id);
  remoto = null;
}
async function escuchar() {
  if (!RED.url) return;
  const r = remoto = { vivo: true }, c = cuenta(), p = persona();
  const senal = t => { if (r.vivo && $('#senal')) $('#senal').textContent = t; };
  while (r.vivo) {
    try {
      if (!r.id) {
        r.id = await rpc('zumbi_abrir', { mesa: mesa.codigo, secreto: mesa.secreto, de: datos.usuario, concepto: c.concepto, nombre: p.nombre, importe: p.importe, rechazar });
        if (!r.vivo) return cerrarRemoto(r.id);
      }
      const estado = await rpc('zumbi_estado', { id: r.id, secreto: mesa.secreto });
      if (!r.vivo) return;
      if (estado === 'pagado') { r.pagado = true; return aceptar(); }
      if (estado === 'rechazado') { rechazar = false; cobro.fase = 'rechazado'; ir('cobro'); return pitido(false); }
      if (estado === 'cerrado' || !estado) r.id = null;
      senal(estado === 'visto' ? `${c.directo ? 'El cliente' : p.nombre} está pagando en su móvil` : 'Listo para cobrar');
    } catch { senal('Sin conexión. Toca el hexágono para simular el pago.'); }
    await espera(900);
  }
}

/* ---------- Cobro ---------- */

let audio;
function pitido(ok) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    (ok ? [880, 1320] : [240, 180]).forEach((hz, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .13;
      o.frequency.value = hz; g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .22);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .24);
    });
  } catch { /* sin sonido */ }
  navigator.vibrate?.(ok ? 80 : [60, 60, 60]);
}
function aceptar() {
  const p = persona();
  if (p.pagado) return;
  p.pagado = Date.now(); p.metodo = cobro.metodo;
  guardar(); cobro.fase = 'aceptado'; ir('cobro'); recienPagado = p.id; pitido(true);
}
function procesar(ms) {
  if (cobro.fase !== 'espera') return;
  const falla = rechazar && cobro.metodo === 'tarjeta';
  cobro.fase = 'procesando'; ir('cobro');
  reloj = setTimeout(() => {
    if (!falla) return aceptar();
    rechazar = false; cobro.fase = 'rechazado'; ir('cobro'); pitido(false);
  }, ms);
}

/* ---------- Diálogos ---------- */

function dialogo(html) {
  const d = $('#dialogo');
  d.innerHTML = html;
  if (!d.open) d.showModal();
}
const cerrar = () => $('#dialogo').close();
let relojAviso;
function avisar(t) {
  const a = $('#mensaje'); a.textContent = t; a.classList.add('ver');
  clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('ver'), 2600);
}

/* Cobro directo, sin dividir. No se guarda hasta que se paga; si se cancela, desaparece. */
function cobrarDirecto(concepto, total) {
  const ahora = Date.now();
  datos.cuentas.unshift({
    id: 'c' + ahora, directo: true, concepto: concepto.trim() || 'Cobro', total, creada: ahora,
    gente: [{ id: 0, nombre: 'Cliente', yo: false, importe: total, pagado: null, metodo: null }]
  });
  abierta = datos.cuentas[0].id; acciones.cobrar(0);
}

function tecla(t) {
  let v = nueva.total;
  if (t === 'borrar') v = Math.floor(v / 10); else for (const d of t) v = v * 10 + +d;
  if (v > 999999) return;
  nueva.total = v;
  $('#importe').textContent = euros(v);
  $('[data-a=aPersonas]').disabled = !v;
}

function atras() {
  if ($('#dialogo').open) return cerrar();
  if (vista === 'cobro' && cobro.fase === 'procesando') return;
  if (vista === 'cobro') return ir('cuenta');
  if (vista === 'personas') return ir('importe');
  if (vista !== 'entrar') ir('inicio');
}

/* ---------- Acciones ---------- */

const acciones = {
  atras,
  inicio: () => ir('inicio'),
  verCuenta: () => ir('cuenta'),
  recibo: () => ir('recibo'),
  repetirEste: () => cobrarDirecto(cuenta().concepto, cuenta().total),
  nueva: () => { nueva = borrador(); ir('importe'); },
  directo: () => { nueva = { directo: true, concepto: '', total: 0 }; ir('importe'); },
  repetir: () => {
    const c = datos.cuentas[0];
    if (c.directo) return cobrarDirecto(c.concepto, c.total);
    nueva = borrador(c.concepto, c.total, c.gente.map(p => p.nombre), c.gente[0].yo);
    ir('personas');
  },
  tecla,
  aPersonas: () => { if (nueva.total) nueva.directo ? cobrarDirecto(nueva.concepto, nueva.total) : ir('personas'); },
  mas: () => {
    const usados = nueva.gente.map(p => p.nombre);
    const id = Math.max(...nueva.gente.map(p => p.id)) + 1;
    nueva.gente.push({ id, nombre: NOMBRES.find(n => !usados.includes(n)) || 'Persona ' + (nueva.gente.length + 1), yo: false, fijo: null });
    pintar();
  },
  menos: () => { if (nueva.gente.length > 2) { nueva.gente.pop(); pintar(); } },
  ajustar: id => {
    const i = nueva.gente.findIndex(p => p.id === +id), p = nueva.gente[i];
    const actual = repartir(nueva.total, nueva.gente).partes[i];
    dialogo(`<form data-f="ajustar" data-id="${p.id}"><h2>${p.yo ? 'Tu parte' : 'Parte de ' + esc(p.nombre)}</h2>
      <label for="parte">Importe en euros</label>
      <input id="parte" name="parte" inputmode="decimal" value="${(Math.max(0, actual) / 100).toFixed(2).replace('.', ',')}" autocomplete="off">
      <p class="aviso" id="errorParte" role="alert" hidden></p>
      <button class="boton verde">Guardar</button>
      ${p.fijo != null ? boton('Volver a partes iguales', 'igualar', 'turquesa', `type="button" data-id="${p.id}"`) : ''}
      ${boton('Cancelar', 'cerrar', 'gris', 'type="button"')}</form>`);
    $('#parte').select();
  },
  igualar: id => { nueva.gente.find(p => p.id === +id).fijo = null; cerrar(); pintar(); },
  cerrar,
  crear: () => {
    const { partes, valido } = repartir(nueva.total, nueva.gente);
    if (!valido) return;
    const ahora = Date.now();
    const c = {
      id: 'c' + ahora, concepto: nueva.concepto.trim() || 'Gasto compartido', total: nueva.total, creada: ahora,
      gente: nueva.gente.map((p, i) => ({
        id: p.id, nombre: p.nombre.trim() || 'Persona ' + (i + 1), yo: p.yo, importe: partes[i],
        pagado: p.yo ? ahora : partes[i] === 0 ? ahora : null, metodo: p.yo ? 'propia' : partes[i] === 0 ? 'efectivo' : null
      }))
    };
    datos.cuentas.unshift(c); guardar(); abierta = c.id; nueva = null; ir('cuenta');
  },
  abrir: id => { abierta = id; ir(pendientes(cuenta()).length ? 'cuenta' : 'recibo'); },
  cobrar: id => { cobro = { pid: +id, metodo: 'tarjeta', fase: 'espera' }; ir('cobro'); },
  metodo: m => { cobro.metodo = m; cobro.fase = 'espera'; ir('cobro'); },
  reintentar: () => { cobro.fase = 'espera'; ir('cobro'); },
  acercar: () => procesar(1500),
  /* Abre el menú de compartir. En iPhone, al juntarlo con otro, AirDrop le pasa el enlace. */
  pasar: () => navigator.share({ title: 'Pagar con ZumBi', url: enlace() }).catch(e => { if (e.name !== 'AbortError') avisar('No se ha podido compartir'); }),
  efectivo: () => aceptar(),
  compartir: async () => {
    const c = cuenta();
    const text = `${c.concepto}: ${euros(c.total)}\n` + c.gente.map(p => `${p.nombre}: ${euros(p.importe)}`).join('\n') + '\nRecibo de demostración de ZumBi';
    try {
      if (navigator.share) await navigator.share({ title: 'ZumBi', text });
      else { await navigator.clipboard.writeText(text); avisar('Recibo copiado'); }
    } catch (e) { if (e.name !== 'AbortError') avisar('No se ha podido compartir'); }
  },
  menu: () => {
    const c = vista === 'cuenta' && cuenta();
    dialogo(`<h2>Menú</h2>
      ${boton('Ir al inicio', 'menuInicio', 'verde')}
      ${c ? boton('Eliminar este gasto', 'pedirEliminar', 'gris') : ''}
      <h3>Controles de la demo</h3>
      <label class="interruptor"><span>Rechazar el próximo pago con tarjeta</span><input type="checkbox" data-c="rechazar" ${rechazar ? 'checked' : ''}></label>
      ${RED.url ? boton('Enlace de cobro y código QR', 'etiqueta', 'gris') : ''}
      ${boton('Reiniciar la demo', 'pedirReinicio', 'gris')}
      ${boton('Cerrar', 'cerrar', 'linea')}`);
  },
  etiqueta: () => {
    const q = qrcode(0, 'M'); q.addData(enlace()); q.make();
    dialogo(`<h2>Enlace de cobro</h2><p class="url">${esc(enlace())}</p>
      <details><summary>Ver como código QR</summary><div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div></details>
      ${boton('Copiar enlace', 'copiarEnlace')}${boton('Cerrar', 'cerrar', 'gris')}`);
  },
  copiarEnlace: async () => {
    try { await navigator.clipboard.writeText(enlace()); cerrar(); avisar('Enlace copiado'); }
    catch { avisar('No se ha podido copiar'); }
  },
  menuInicio: () => { cerrar(); ir('inicio'); },
  pedirEliminar: () => dialogo(`<h2>¿Eliminar este gasto?</h2><p>Se borrarán también los cobros que ya has registrado.</p>
    ${boton('Eliminar', 'eliminar', 'negro')}${boton('Conservar', 'cerrar', 'gris')}`),
  eliminar: () => { datos.cuentas = datos.cuentas.filter(c => c.id !== abierta); guardar(); cerrar(); ir('inicio'); avisar('Gasto eliminado'); },
  pedirReinicio: () => dialogo(`<h2>¿Reiniciar la demo?</h2><p>Se borran tus gastos y vuelven los de ejemplo.</p>
    ${boton('Reiniciar', 'reiniciar', 'negro')}${boton('Cancelar', 'cerrar', 'gris')}`),
  reiniciar: () => { datos = { usuario: '', cuentas: ejemplo() }; rechazar = false; guardar(); cerrar(); ir('entrar'); }
};

const formularios = {
  entrar: f => { const n = f.usuario.value.trim(); if (n) { datos.usuario = n; guardar(); ir('inicio'); } },
  bizum: f => {
    if (/^(\+34)?[67]\d{8}$/.test(f.tel.value.replace(/\s/g, ''))) procesar(2600);
    else { $('#errorTel').hidden = false; f.tel.focus(); }
  },
  ajustar: f => {
    const v = aCentimos(f.parte.value), e = $('#errorParte');
    e.hidden = false;
    if (v == null) return void (e.textContent = 'Escribe un importe, por ejemplo 12,50.');
    if (v > nueva.total) return void (e.textContent = `No puede superar el total, ${euros(nueva.total)}.`);
    nueva.gente.find(p => p.id === +f.dataset.id).fijo = v;
    cerrar(); pintar();
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && !b.disabled) acciones[b.dataset.a](b.dataset.id);
  else if (e.target === $('#dialogo')) cerrar();
});
document.addEventListener('submit', e => { e.preventDefault(); formularios[e.target.dataset.f](e.target); });
document.addEventListener('input', e => {
  const { i, id } = e.target.dataset;
  if (i === 'concepto') nueva.concepto = e.target.value;
  if (i === 'nombre') nueva.gente.find(p => p.id === +id).nombre = e.target.value;
});
document.addEventListener('change', e => {
  const c = e.target.dataset.c;
  if (c === 'rechazar') { rechazar = e.target.checked; if (remoto) ir('cobro'); }
  if (c === 'conmigo') {
    nueva.conmigo = e.target.checked;
    const p = nueva.gente[0];
    p.yo = nueva.conmigo;
    p.nombre = p.yo ? 'Tú' : NOMBRES.find(n => !nueva.gente.some(q => q.nombre === n)) || 'Persona 1';
    pintar();
  }
});
document.addEventListener('keydown', e => {
  if (e.target.matches('.celda') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return acciones.cobrar(e.target.dataset.id); }
  if (vista !== 'importe' || $('#dialogo').open || e.target.matches('input')) return;
  if (/^\d$/.test(e.key)) tecla(e.key);
  if (e.key === 'Enter' && !e.target.matches('button')) acciones.aPersonas();
  if (e.key === 'Backspace') tecla('borrar');
});

/* El gesto «atrás» del móvil vuelve a la pantalla anterior en vez de salir de la app. */
try {
  history.pushState(0, '');
  addEventListener('popstate', () => { atras(); history.pushState(0, ''); });
} catch { /* abierto como archivo local */ }

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
pintar();
