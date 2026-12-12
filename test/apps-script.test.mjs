// Pruebas del Apps Script (apps-script/Codigo.gs) en Node, con mocks en
// memoria de los servicios de Google (test/mocks-apps-script.mjs).
//
// Lo que estas pruebas NO garantizan: el comportamiento real de Sheets
// (formatos, validaciones, protecciones, cuotas, permisos, triggers). Los
// mocks imitan solo lo necesario para recorrer los flujos del script.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarScript } from './mocks-apps-script.mjs';
import { prepararTodo } from '../src/datos.mjs';
import { rutValido, whatsapp, instagram, web, tipoCuenta, hex, numeroCuenta, correo, RE_CODIGO, ALFABETO_CODIGO } from '../src/utiles.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GS = path.join(raiz, 'apps-script', 'Codigo.gs');

const ID_DRIVE = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const LINK_DRIVE = `https://drive.google.com/file/d/${ID_DRIVE}/view?usp=sharing`;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x10];

// ------------------------------------------------------------ ayudantes

/** Copia sin el realm del vm (deepStrictEqual compara prototipos). */
const plano = (x) => JSON.parse(JSON.stringify(x));

function nuevoEntorno(opciones) {
  const { ctx, estado } = cargarScript(GS, opciones);
  estado.archivosDrive[ID_DRIVE] = { mime: 'image/png', bytes: PNG };
  return { ctx, estado };
}

function hoja(estado, nombre = 'Emprendimientos') {
  return estado.libro.getSheetByName(nombre);
}

function columnas(estado) {
  const h = hoja(estado);
  const titulos = h.getRange(1, 1, 1, h.getLastColumn()).getDisplayValues()[0];
  return titulos;
}

/** Escribe como lo haría una persona: celda por celda (pasa por la coacción de Sheets). */
function escribir(ctx, estado, fila, datos) {
  const h = hoja(estado);
  const titulos = columnas(estado);
  for (const c of ctx.COLUMNAS) {
    if (!(c.clave in datos)) continue;
    const col = titulos.indexOf(c.titulo) + 1;
    assert.ok(col > 0, 'falta la columna ' + c.titulo);
    h.getRange(fila, col).setValue(datos[c.clave]);
  }
}

function borrarFila(estado, fila) {
  const h = hoja(estado);
  for (let c = 1; c <= h.getLastColumn(); c++) h.getRange(fila, c).setValue('');
}

function leerFila(ctx, estado, fila) {
  const h = hoja(estado);
  const titulos = columnas(estado);
  const o = {};
  for (const c of ctx.COLUMNAS) {
    const col = titulos.indexOf(c.titulo) + 1;
    o[c.clave] = h.getRange(fila, col).getDisplayValues()[0][0];
    o['_fondo_' + c.clave] = h.getRange(fila, col).getBackgrounds()[0][0];
    o['_link_' + c.clave] = h.getRange(fila, col).getRichTextLinks()[0][0];
  }
  return o;
}

function doGet(ctx, parametros) {
  const salida = ctx.doGet(parametros === undefined ? undefined : { parameter: parametros });
  assert.equal(salida.getMimeType(), 'application/json');
  return JSON.parse(salida.getContent());
}

function textoFoto(estado) {
  const h = hoja(estado, '_publicado');
  if (!h || h.getLastRow() < 1) return '';
  return h.getRange(1, 1, h.getLastRow(), 1).getValues().map((f) => f[0]).join('');
}

const ultimaAlerta = (estado) => estado.alertas[estado.alertas.length - 1];

function fijarAzar(ctx, codigos) {
  const seq = codigos.flatMap((c) => [...c].map((ch) => (ALFABETO_CODIGO.indexOf(ch) + 0.5) / ALFABETO_CODIGO.length));
  vm.runInContext(`(function(){var s=${JSON.stringify(seq)},i=0;Math.random=function(){return s[i++ % s.length];};})()`, ctx);
}

const LUNA = {
  estado: 'Publicado', nombre: 'Luna Cerámica', rubro: 'Cerámica hecha a mano',
  mision: 'Piezas utilitarias en gres, torneadas una a una.', color: '#C4704F',
  whatsapp: '+56 9 8765 4321', instagram: '@lunaceramica', web: 'lunaceramica.cl',
  titular: 'Josefina Rivas Soto', rut: '16.543.210-K', banco: 'Banco de Chile',
  tipo_cuenta: 'Cuenta corriente', numero_cuenta: '00-123-45678-09',
  correo_transferencia: 'pagos@lunaceramica.cl', logo: LINK_DRIVE, notas: 'NOTA-SECRETA no publicar',
};
const RAIZ = {
  estado: 'Publicado', nombre: 'Raíz Botánica', rubro: 'Cosmética natural', mision: 'Cosmética sólida.',
  whatsapp: '912345678', instagram: 'instagram.com/raiz.botanica/?hl=es', titular: 'Camila Muñoz Pérez',
  rut: '12.345.678-9', banco: 'BancoEstado', tipo_cuenta: 'Cuenta RUT', numero_cuenta: '0012345678',
  correo_transferencia: 'camila@gmail.com',
};
const TELAR = { estado: 'Borrador', nombre: 'Telar del Sur (BORRADOR-OCULTO)', rubro: 'Textil', notas: 'interna' };

// ------------------------------------------------------------ configurar

test('configurar() en una planilla vacía crea las hojas, las cabeceras y dos ejemplos', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();

  const nombres = estado.libro.getSheets().map((h) => h.getName());
  for (const n of ['Emprendimientos', 'Registro', 'Instrucciones', '_publicado', 'Comunidad IKIGAI']) assert.ok(nombres.includes(n), 'falta la hoja ' + n);
  assert.equal(nombres[0], 'Emprendimientos', 'la hoja vacía inicial se reutiliza');

  assert.deepEqual(columnas(estado), plano(ctx.COLUMNAS.map((c) => c.titulo)));
  assert.equal(hoja(estado, '_publicado').isSheetHidden(), true);
  assert.ok(hoja(estado, '_publicado').getProtections().some((p) => p.isWarningOnly()));
  assert.equal(hoja(estado, 'Registro').getRange(1, 1, 1, 5).getValues()[0].join('|'), 'Fecha|Quién|Publicados|No disponibles|Nota');
  assert.match(hoja(estado, 'Instrucciones').getRange('A1').getValue(), /cómo usar esta planilla/);

  const f2 = leerFila(ctx, estado, 2);
  const f3 = leerFila(ctx, estado, 3);
  assert.equal(f2.estado, 'Borrador');
  assert.equal(f3.estado, 'Borrador');
  assert.match(f2.nombre, /^EJEMPLO/);
  assert.equal(f2.numero_cuenta, '00-123-45678-09', 'el número de cuenta conserva sus ceros');
  assert.equal(f3.whatsapp, '912345678', 'el WhatsApp queda como texto');
  assert.equal(hoja(estado).getLastRow(), 3);
  assert.equal(estado.propiedades.SPREADSHEET_ID, 'libro-de-prueba');
  assert.ok(estado.propiedades.CARPETA_LOGOS);
  assert.equal(ultimaAlerta(estado).titulo, 'Planilla lista');

  // Los ejemplos son válidos: si se publican tal cual, el build los acepta.
  assert.equal(rutValido(f2.rut), true);
  assert.equal(rutValido(f3.rut), true);

  // Se puede correr dos veces sin duplicar nada.
  ctx.configurar();
  assert.deepEqual(columnas(estado), plano(ctx.COLUMNAS.map((c) => c.titulo)));
  assert.equal(estado.libro.getSheets().length, 5);
  assert.equal(estado.carpetas.length, 1, 'reutiliza la carpeta de logos');
  assert.equal(hoja(estado).getLastRow(), 3, 'no vuelve a cargar los ejemplos');
});

// ------------------------------------------------------------ flujo completo

test('flujo: error bloquea, corrección publica, baja y borrado pasan a no_disponibles', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  escribir(ctx, estado, 3, RAIZ);
  // fila 4 vacía a propósito
  escribir(ctx, estado, 5, TELAR);

  // 1) RUT malo: no se publica nada.
  ctx.publicar();
  let alerta = ultimaAlerta(estado);
  assert.equal(alerta.titulo, 'No se publicó nada');
  assert.match(alerta.mensaje, /Fila 3 \(Raíz Botánica\): el RUT no es válido/);
  assert.doesNotMatch(alerta.mensaje, /Fila 2|Fila 4|Fila 5/);
  assert.equal(textoFoto(estado), '', 'la foto no cambia');
  assert.equal(doGet(ctx).version, null);
  assert.equal(estado.lockLiberado, true);

  let f2 = leerFila(ctx, estado, 2), f3 = leerFila(ctx, estado, 3), f4 = leerFila(ctx, estado, 4), f5 = leerFila(ctx, estado, 5);
  assert.match(f3.revision, /^✗ .*RUT/);
  assert.equal(f3._fondo_revision, ctx.COLOR.error);
  assert.match(f2.revision, /^✓/);
  assert.equal(f5.revision, 'Borrador: no se publica');
  assert.equal(f4.revision, '');
  assert.equal(f4.codigo, '');
  for (const f of [f2, f3, f5]) assert.match(f.codigo, RE_CODIGO, 'código asignado aunque no se publique');
  assert.equal(new Set([f2.codigo, f3.codigo, f5.codigo]).size, 3);
  assert.equal(f2.enlace, 'https://mercadito.ikigaiwoman.cl/e/' + f2.codigo);
  assert.equal(f2.tarjeta, 'Ver tarjeta');
  assert.equal(f2._link_tarjeta, 'https://mercadito.ikigaiwoman.cl/qr/' + f2.codigo);
  const codigos = { luna: f2.codigo, raiz: f3.codigo, telar: f5.codigo };

  // 2) Se corrige el RUT y se publica.
  escribir(ctx, estado, 3, { rut: '12.345.678-5' });
  ctx.publicar();
  alerta = ultimaAlerta(estado);
  assert.equal(alerta.titulo, 'Publicado', alerta.mensaje);
  assert.match(alerta.mensaje, /^2 emprendimiento\(s\) publicados/);
  assert.notEqual(textoFoto(estado), '');

  const datos = doGet(ctx);
  assert.deepEqual(Object.keys(datos).sort(), ['emprendimientos', 'no_disponibles', 'publicado_en', 'version']);
  assert.match(datos.version, /^\d{4}-\d\d-\d\dT/);
  assert.equal(datos.emprendimientos.length, 2);
  // El borrador ya tiene código (y quizás su QR impreso): responde "no disponible".
  assert.deepEqual(datos.no_disponibles, [codigos.telar]);
  const claves = [...plano(ctx.PUBLICAS), 'logo'].sort();
  for (const e of datos.emprendimientos) assert.deepEqual(Object.keys(e).sort(), claves);
  const luna = datos.emprendimientos.find((e) => e.nombre === 'Luna Cerámica');
  assert.equal(luna.codigo, codigos.luna);
  assert.deepEqual(luna.logo, { tipo: 'drive', id: ID_DRIVE });
  assert.equal(luna.numero_cuenta, '00-123-45678-09');
  const crudo = ctx.doGet().getContent();
  assert.doesNotMatch(crudo, /NOTA-SECRETA|BORRADOR-OCULTO|interna/, 'ni notas ni borradores salen de la planilla');

  // El build acepta lo que el script publicó.
  const listo = prepararTodo(datos);
  assert.equal(listo.fichas.length, 2);
  assert.equal(listo.fichas.find((f) => f.codigo === codigos.luna).transferencia.rut, '16.543.210-K');
  assert.equal(listo.fichas.find((f) => f.codigo === codigos.raiz).contacto.instagram, 'raiz.botanica');

  // Registro de la publicación.
  const reg = hoja(estado, 'Registro').getRange(2, 1, 1, 5).getValues()[0];
  assert.equal(reg[2], 2);
  assert.equal(reg[3], 1);

  // Versión.
  assert.deepEqual(doGet(ctx, { accion: 'version' }), { version: datos.version });

  // 3) Los códigos no cambian al publicar de nuevo.
  ctx.publicar();
  for (const [fila, c] of [[2, codigos.luna], [3, codigos.raiz], [5, codigos.telar]]) {
    assert.equal(leerFila(ctx, estado, fila).codigo, c);
  }

  // 4) Dar de baja.
  escribir(ctx, estado, 3, { estado: 'Dado de baja' });
  ctx.publicar();
  let d = doGet(ctx);
  assert.deepEqual(d.emprendimientos.map((e) => e.codigo), [codigos.luna]);
  assert.deepEqual(d.no_disponibles, [codigos.raiz, codigos.telar].sort());
  assert.equal(leerFila(ctx, estado, 3).revision, 'Dado de baja: su QR muestra "no disponible"');
  assert.ok(prepararTodo(d).noDisponibles.includes(codigos.raiz));

  // 5) Borrar la fila de Luna entera.
  hoja(estado).deleteRow(2);
  ctx.publicar();
  d = doGet(ctx);
  assert.deepEqual(d.emprendimientos, []);
  assert.deepEqual(d.no_disponibles, [codigos.luna, codigos.raiz, codigos.telar].sort());
  assert.equal(leerFila(ctx, estado, 2).codigo, codigos.raiz, 'las filas de abajo suben con su código');

  // 6) Volver a publicar la dada de baja: reaparece con el mismo código.
  escribir(ctx, estado, 2, { estado: 'Publicado' });
  ctx.publicar();
  d = doGet(ctx);
  assert.deepEqual(d.emprendimientos.map((e) => e.codigo), [codigos.raiz]);
  assert.deepEqual(d.no_disponibles, [codigos.luna, codigos.telar].sort());
});

test('borradores: la tarjeta se activa al publicar y el estado se lee sin importar mayúsculas', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, { ...LUNA, estado: 'publicado ' });
  escribir(ctx, estado, 3, TELAR);
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado', ultimaAlerta(estado).mensaje);
  const f2 = leerFila(ctx, estado, 2);
  const f3 = leerFila(ctx, estado, 3);
  assert.equal(doGet(ctx).emprendimientos.length, 1, '"publicado " en minúscula y con espacio cuenta como Publicado');
  assert.equal(f2.tarjeta, 'Ver tarjeta');
  assert.equal(f3.tarjeta, 'Al publicar');
  assert.equal(f3._link_tarjeta, null, 'un borrador no enlaza a una tarjeta que todavía no existe');
});

test('un código repetido bloquea aunque la copia esté en borrador', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  ctx.publicar();
  const codigo = leerFila(ctx, estado, 2).codigo;
  const antes = textoFoto(estado);
  escribir(ctx, estado, 3, { ...TELAR, codigo });
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'No se publicó nada');
  assert.match(leerFila(ctx, estado, 3).revision, /repetido/);
  assert.equal(textoFoto(estado), antes);
});

test('guardar la foto escribe antes de limpiar: nunca queda vacía a mitad de camino', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  ctx.publicar();
  const h = hoja(estado, '_publicado');
  assert.equal(h.getRange('B1').getDisplayValues()[0][0], 'Hoja técnica: guarda lo último publicado. No la edites.', 'el aviso de la hoja técnica sigue ahí');
});

test('revisar() no asigna códigos ni toca la foto', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  ctx.revisar();
  assert.equal(ultimaAlerta(estado).titulo, 'Todo en orden');
  assert.equal(leerFila(ctx, estado, 2).codigo, '');
  assert.equal(leerFila(ctx, estado, 2).revision, '✓ Lista para publicar');
  assert.equal(textoFoto(estado), '');
});

// ------------------------------------------------------------ validadores

test('los validadores del script y del build coinciden en casos difíciles', () => {
  const { ctx } = nuevoEntorno();
  const ruts = ['16.543.210-k', '16.543.210-K', '0016543210K', '16543210K', '16.543.210-0', '12345678-5', '1-9', '', 'K', '123.456-0', '99.999.999-9', '7.654.321-6', 'abc'];
  for (const s of ruts) assert.equal(ctx.rutValido_(s), rutValido(s), `RUT ${JSON.stringify(s)}`);

  const was = ['+56 9 1234 5678', '56 9 1234 5678', '9 1234 5678', '912345678', '+56912345678', '56912345678', '12345678', '+54 9 11 1234 5678', '54 9 11 1234 5678', '+1 (555) 123-4567', '+56 2 2345 6789', '9-1234-5678', '+5691234567890123', 'whatsapp'];
  for (const s of was) assert.equal(ctx.normWhatsapp_(s), whatsapp(s)?.numero ?? null, `WhatsApp ${JSON.stringify(s)}`);

  const igs = ['instagram.com/x/?hl=es', '@a.b_c', 'https://www.instagram.com/luna.ceramica/', '@luna ceramica', 'luna-ceramica', '@' + 'a'.repeat(30), '@' + 'a'.repeat(31), 'http://instagram.com/x#y', '@@x', 'instagram.com/p/Cx12', 'https://instagram.com/stories/luna/1', 'instagram.com/_u/luna', 'luna..cer', '.luna', 'luna.'];
  for (const s of igs) assert.equal(ctx.normInstagram_(s), instagram(s), `Instagram ${JSON.stringify(s)}`);

  const tipos = ['cta cte', 'Cuenta Corriente', 'Cuenta RUT', 'cuenta vista', 'Chequera electrónica', 'Ahorro vivienda', 'tarjeta'];
  for (const s of tipos) assert.equal(ctx.normTipoCuenta_(s), tipoCuenta(s), `tipo ${JSON.stringify(s)}`);

  // La web: todo lo que el script deja publicar, el build tiene que aceptarlo
  // (si no, la planilla dice "Publicado" y el sitio nunca se actualiza).
  const webs = ['ejemplo.cl', 'www.ejemplo.cl/tienda', 'https://ejemplo.cl/?x=1', 'ejemplo.cl:8080', 'ejemplo.cl:abc', 'ejemplo.cl%', 'ejemplo.cl|x', '[x].cl', 'ejemplo.cl<', 'ejemplo^.cl', 'https://ejemplo.cl:80:80', 'ejemplo', 'http://ejemplo', 'ejemplo .cl', 'cerámica.cl', 'user@ejemplo.cl', 'ejemplo.cl#contacto', 'luna.cl"onmouseover=x', 'javascript:alert(1)', 'ñandú.cl/tienda', 'a_b.cl'];
  for (const s of webs) {
    // Ahora las dos reglas son la misma: tienen que coincidir en ambos sentidos.
    assert.equal(!!ctx.normWeb_(s), !!web(s), `web ${JSON.stringify(s)}`);
  }
  for (const s of ['ejemplo.cl', 'www.ejemplo.cl/tienda', 'https://ejemplo.cl/?x=1', 'cerámica.cl', 'ejemplo.cl:8080']) {
    assert.ok(ctx.normWeb_(s), `web ${JSON.stringify(s)} debería aceptarse`);
  }

  // Color, número de cuenta y correo, a través de validar_ completo.
  const base = { nombre: 'X', titular: 'A', rut: '16.543.210-K', banco: 'B', tipo_cuenta: 'Cuenta RUT', numero_cuenta: '1234', correo_transferencia: '' };
  for (const color of ['#abc', 'abc', '#C4704F', '#abcd', 'rojo', '#12345g']) {
    assert.equal(ctx.validar_({ ...base, color }).length === 0, !!hex(color), `color ${color}`);
  }
  for (const numero_cuenta of ['123', '1234', '00-123-45678-09', '1'.repeat(21), 'abc12']) {
    assert.equal(ctx.validar_({ ...base, numero_cuenta }).length === 0, !!numeroCuenta(numero_cuenta), `cuenta ${numero_cuenta}`);
  }
  for (const correo_transferencia of ['a@b.cl', 'A@B.CL', 'a@b', 'a b@c.cl', 'a@b.c']) {
    assert.equal(ctx.validar_({ ...base, correo_transferencia }).length === 0, !!correo(correo_transferencia), `correo ${correo_transferencia}`);
  }
});

test('un código escrito a mano que no es válido se rechaza antes de publicar', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, { ...LUNA, codigo: 'abc1de' }); // "1" no está en el alfabeto
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'No se publicó nada');
  assert.match(ultimaAlerta(estado).mensaje, /código/);

  // En mayúsculas sí sirve: se normaliza a minúsculas y el build lo acepta.
  escribir(ctx, estado, 2, { codigo: 'ABCDEF' });
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado');
  const d = doGet(ctx);
  assert.equal(d.emprendimientos[0].codigo, 'abcdef');
  prepararTodo(d);
});

test('un código con forma de número (p. ej. 22e222) no se deforma en la planilla', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  escribir(ctx, estado, 310, { ...RAIZ, rut: '12.345.678-5' }); // fuera del rango preformateado
  fijarAzar(ctx, ['22e222', '234567']);
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado', ultimaAlerta(estado).mensaje);
  assert.equal(leerFila(ctx, estado, 2).codigo, '22e222');
  assert.equal(leerFila(ctx, estado, 310).codigo, '234567');
  // Y en la siguiente publicación el código sigue siendo el mismo.
  ctx.publicar();
  const d = doGet(ctx);
  assert.deepEqual(d.emprendimientos.map((e) => e.codigo).sort(), ['22e222', '234567']);
  assert.deepEqual(d.no_disponibles, []);
});

// ------------------------------------------------------------ logos

test('logo de Drive: se publica como {tipo, id} y doGet?logo= entrega la imagen', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  escribir(ctx, estado, 3, { ...RAIZ, rut: '12.345.678-5', logo: 'https://ejemplo.cl/logo.png' });
  ctx.publicar();
  const d = doGet(ctx);
  const luna = d.emprendimientos.find((e) => e.nombre === 'Luna Cerámica');
  const raiz = d.emprendimientos.find((e) => e.nombre === 'Raíz Botánica');
  assert.deepEqual(luna.logo, { tipo: 'drive', id: ID_DRIVE });
  assert.deepEqual(raiz.logo, { tipo: 'url', url: 'https://ejemplo.cl/logo.png' });

  const r = doGet(ctx, { logo: luna.codigo.toUpperCase() });
  assert.deepEqual(r, { mime: 'image/png', base64: Buffer.from(PNG).toString('base64') });
  assert.match(doGet(ctx, { logo: raiz.codigo }).error, /sin logo en Drive/);
  assert.match(doGet(ctx, { logo: 'zzzzzz' }).error, /sin logo en Drive/);

  // Un enlace de Drive que no abre o que no es imagen no se publica.
  escribir(ctx, estado, 2, { logo: 'https://drive.google.com/file/d/' + 'X'.repeat(33) + '/view' });
  ctx.publicar();
  assert.match(ultimaAlerta(estado).mensaje, /no se puede abrir el logo de Drive/);
  estado.archivosDrive['Y'.repeat(33)] = { mime: 'application/pdf', bytes: [1, 2] };
  escribir(ctx, estado, 2, { logo: 'https://drive.google.com/open?id=' + 'Y'.repeat(33) });
  ctx.publicar();
  assert.match(ultimaAlerta(estado).mensaje, /no es una imagen/);
});

// ------------------------------------------------------------ GitHub

test('GitHub: con token se dispara el workflow; sin token no se llama a nadie', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);

  ctx.publicar();
  assert.equal(estado.pedidos.length, 0);
  assert.match(ultimaAlerta(estado).mensaje, /10 a 15 minutos/);
  assert.match(hoja(estado, 'Registro').getRange(2, 5).getValue(), /sin token/);

  estado.propiedades.GITHUB_TOKEN = 'github_pat_prueba';
  ctx.publicar();
  assert.equal(estado.pedidos.length, 1);
  const { url, params } = estado.pedidos[0];
  assert.equal(url, 'https://api.github.com/repos/Martinviald/ikigai-mercadito/actions/workflows/publicar.yml/dispatches');
  assert.equal(params.method.toLowerCase(), 'post');
  assert.deepEqual(JSON.parse(params.payload), { ref: 'main' });
  assert.equal(params.headers.Authorization, 'Bearer github_pat_prueba');
  assert.equal(params.muteHttpExceptions, true);
  assert.match(ultimaAlerta(estado).mensaje, /1 o 2 minutos/);
  assert.equal(hoja(estado, 'Registro').getRange(2, 5).getValue(), 'GitHub avisado');

  // Si GitHub responde mal, igual se publica la foto y queda anotado.
  estado.respuestaHttp = { codigo: 401, texto: 'Bad credentials' };
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado');
  assert.match(hoja(estado, 'Registro').getRange(2, 5).getValue(), /GitHub respondió 401: Bad credentials/);
});

test('conectarGithub(): guarda el token solo si GitHub lo acepta, y vacío lo borra', () => {
  const { ctx, estado } = nuevoEntorno();
  estado.respuestaPrompt = { boton: 'OK', texto: '  tok  ' };
  estado.respuestaHttp = { codigo: 404, texto: '' };
  ctx.conectarGithub();
  assert.equal(estado.propiedades.GITHUB_TOKEN, undefined);
  estado.respuestaHttp = { codigo: 200, texto: '{}' };
  ctx.conectarGithub();
  assert.equal(estado.propiedades.GITHUB_TOKEN, 'tok');
  assert.equal(estado.pedidos.at(-1).url, 'https://api.github.com/repos/Martinviald/ikigai-mercadito/actions/workflows/publicar.yml');
  estado.respuestaPrompt = { boton: 'OK', texto: '' };
  ctx.conectarGithub();
  assert.equal(estado.propiedades.GITHUB_TOKEN, undefined);
});

// ------------------------------------------------------------ foto grande

test('una foto grande (150 filas, misión larga) sobrevive al guardado en trozos', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  const misiones = [];
  for (let i = 0; i < 150; i++) {
    const m = `${i}: L'Atelier de ñandú 🌿 "comillas" \\ barra — ` + 'Tejidos y cerámica del sur, hechos a mano con calma. '.repeat(8) + '🧶👩🏽‍🎨 fin ' + i;
    misiones.push(m);
    escribir(ctx, estado, 2 + i, { ...LUNA, nombre: 'Emprendimiento ' + i, mision: m, logo: '' });
  }
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado', ultimaAlerta(estado).mensaje);
  assert.ok(hoja(estado, '_publicado').getLastRow() > 1, 'se guardó en más de un trozo');
  const d = doGet(ctx);
  assert.equal(d.emprendimientos.length, 150);
  d.emprendimientos.forEach((e) => assert.equal(e.mision, misiones[Number(e.nombre.split(' ')[1])]));
  assert.equal(prepararTodo(d).fichas.length, 150);

  // La foto se achica: no quedan trozos viejos.
  for (let i = 1; i < 150; i++) escribir(ctx, estado, 2 + i, { estado: 'Borrador' });
  ctx.publicar();
  const d2 = doGet(ctx);
  assert.equal(d2.emprendimientos.length, 1);
  assert.equal(d2.no_disponibles.length, 149);
});

test('guardarFoto_/leerFoto_: un corte de trozo en medio de un emoji o antes de un apóstrofo no corrompe la foto', () => {
  const { ctx } = nuevoEntorno();
  const prefijo = '{"a":"';
  const trozo = ctx.TROZO;
  // Emoji partido justo en el borde del primer trozo; apóstrofo al comienzo del tercero.
  let a = 'x'.repeat(trozo - 1 - prefijo.length) + '😀';
  a += 'y'.repeat(2 * trozo - (prefijo.length + a.length)) + "'z = +1 @x -2";
  const foto = { a, emprendimientos: [], no_disponibles: [], historicos: ['abcdef'] };
  assert.equal(JSON.stringify(foto).charCodeAt(trozo - 1), 0xd83d);
  assert.equal(JSON.stringify(foto)[2 * trozo], "'");
  ctx.guardarFoto_(foto);
  assert.deepEqual(plano(ctx.leerFoto_()), foto);
});

// ------------------------------------------------------------ permisos

test('publicar() funciona aunque el script no tenga permiso para leer el correo de quien publica', () => {
  const { ctx, estado } = nuevoEntorno({ sinPermisoCorreo: true });
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado');
  assert.equal(doGet(ctx).emprendimientos.length, 1);
});

test('doGet() sin foto y con la planilla rota responde JSON, nunca HTML', () => {
  const { ctx, estado } = nuevoEntorno();
  assert.deepEqual(doGet(ctx), { version: null, publicado_en: null, emprendimientos: [], no_disponibles: [] });
  ctx.configurar();
  hoja(estado, '_publicado').getRange(1, 1).setValue('{roto');
  assert.ok(doGet(ctx).error);
});

test('onEdit marca la fila como pendiente, salvo en columnas automáticas', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  const h = hoja(estado);
  const cols = ctx.mapaColumnas(h);
  ctx.onEdit({ range: h.getRange(2, cols.nombre) });
  assert.equal(leerFila(ctx, estado, 2).revision, '✎ Cambios sin publicar');
  ctx.onEdit({ range: h.getRange(3, cols.codigo) });
  assert.equal(leerFila(ctx, estado, 3).revision, '');
  ctx.onEdit({ range: h.getRange(1, cols.nombre) });
  assert.equal(h.getRange(1, cols.revision).getValue(), 'Revisión');
});

// ------------------------------------------------------------ formulario

/** Las preguntas del formulario creado, por título. */
function preguntas(estado) {
  return Object.fromEntries(estado.form.items.filter((i) => i.titulo).map((i) => [i.titulo, i]));
}
const RE = (p) => new RegExp(p.validacion.patron);

test('crearFormulario(): arma el formulario una sola vez, con lo obligatorio y lo opcional', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  ctx.crearFormulario();
  assert.equal(estado.formulariosCreados, 1);
  assert.equal(estado.propiedades.FORM_ID, 'form-1');
  assert.ok(estado.libro.getSheetByName('Respuestas del formulario'), 'las respuestas van a una hoja con nombre claro');
  assert.match(estado.dialogos.at(-1).html, /forms\.gle\/form-1/);

  const q = preguntas(estado);
  const P = ctx.PREGUNTAS;
  // Todo lo que acepta la hoja (salvo lo automático y lo interno) tiene su pregunta.
  for (const c of ctx.COLUMNAS) {
    if (c.auto || c.clave === 'estado' || c.clave === 'notas') continue;
    assert.ok(q[P[c.clave]], 'falta la pregunta para ' + c.clave);
  }
  const obligatorias = Object.values(q).filter((i) => i.requerida).map((i) => i.titulo).sort();
  assert.deepEqual(obligatorias, [
    P.autorizacion, P.banco, P.mision, P.nombre, P.numero_cuenta, P.quiere_transferencia, P.rut, P.tipo_cuenta, P.titular, P.whatsapp,
  ].sort());
  // Los datos de la cuenta son obligatorios solo si dice que sí: "No" salta a la última página.
  const salto = q[P.quiere_transferencia].saltos;
  assert.deepEqual(plano(salto.map((s) => s.valor)), ['Sí', 'No']);
  assert.notEqual(salto[0].pagina, salto[1].pagina);
  assert.equal(q[P.banco].otra, true, 'se puede escribir un banco que no está en la lista');
  assert.deepEqual(plano(q[P.tipo_cuenta].opciones), plano(ctx.TIPOS_CUENTA));

  // La segunda vez solo muestra el enlace.
  ctx.crearFormulario();
  assert.equal(estado.formulariosCreados, 1);
  assert.equal(estado.dialogos.length, 2);
});

test('las validaciones del formulario dejan pasar lo que el sitio acepta y frenan lo que rechaza', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  ctx.crearFormulario();
  const q = preguntas(estado);
  const P = ctx.PREGUNTAS;

  const wa = RE(q[P.whatsapp]);
  for (const ok of ['+56 9 1234 5678', '912345678', '+56912345678', '56 9 8765-4321', ' 9 1234 5678 ']) {
    assert.ok(wa.test(ok), 'WhatsApp debería pasar: ' + ok);
    assert.ok(whatsapp(ok), 'y el sitio lo acepta: ' + ok);
  }
  for (const malo of ['99197944', '+56 2 2345 6789', '12345678901', 'hola']) assert.ok(!wa.test(malo), 'WhatsApp debería frenar: ' + malo);

  const ig = RE(q[P.instagram]);
  for (const ok of ['@da_luz_velas', 'fl.bijoux', 'https://www.instagram.com/enebra.cl/']) {
    assert.ok(ig.test(ok), 'Instagram debería pasar: ' + ok);
    assert.ok(instagram(ok), 'y el sitio lo acepta: ' + ok);
  }
  assert.ok(!ig.test('aia camila y humo sagrado'));

  const rut = RE(q[P.rut]);
  for (const ok of ['12.345.678-5', '12345678-5', '16543210k', '9.876.543-3']) assert.ok(rut.test(ok), 'RUT debería pasar: ' + ok);
  assert.ok(!rut.test('12.345.678'));

  const color = RE(q[P.color]);
  assert.ok(color.test('#C4704F') && color.test('c4704f') && color.test('#abc'));
  assert.ok(!color.test('verde'));

  const cuenta = RE(q[P.numero_cuenta]);
  for (const ok of ['00-123-45678-09', '17890123']) {
    assert.ok(cuenta.test(ok));
    assert.ok(numeroCuenta(ok));
  }
  assert.equal(q[P.correo_transferencia].validacion.correo, true);
});

test('traerRespuestas(): actualiza la fila existente sin tocar Estado ni Código, y agrega las nuevas en Borrador', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  escribir(ctx, estado, 2, LUNA);
  escribir(ctx, estado, 3, { estado: 'Publicado', nombre: 'Talismanes', whatsapp: '+56 9 8360 0323', instagram: 'paolayancovic', notas: 'Stand HALL (1)' });
  fijarAzar(ctx, ['k7m2qx', 'p4w9za', 'n3c8tv']);
  ctx.publicar();
  const antes = leerFila(ctx, estado, 3);
  assert.equal(antes.codigo, 'p4w9za');
  assert.ok(antes._link_tarjeta, 'la tarjeta publicada tiene su enlace');

  ctx.crearFormulario();
  const P = ctx.PREGUNTAS;
  estado.respuestasForm.push(
    { fecha: new Date('2026-12-13T10:00:00Z'), valores: {
      [P.persona]: 'Paola Yankovic', [P.nombre]: 'Talismanes ', [P.rubro]: 'Talismanes y amuletos',
      [P.mision]: 'Talismanes hechos a mano.', [P.whatsapp]: '+56 9 8360 0323', [P.instagram]: '@PaolaYancovic',
      [P.quiere_transferencia]: 'Sí', [P.titular]: 'Paola Yankovic', [P.rut]: '12.345.678-5', [P.banco]: 'Banco de Chile',
      [P.tipo_cuenta]: 'Cuenta vista', [P.numero_cuenta]: '0012345678', [P.correo_transferencia]: '',
      [P.autorizacion]: ['Autorizo…'],
    } },
    { fecha: new Date('2026-12-13T11:00:00Z'), valores: {
      [P.nombre]: 'Nativo Açaí', [P.mision]: 'Açaí natural.', [P.whatsapp]: '912345678', [P.logo]: ['IDlogoSubido123'],
      [P.quiere_transferencia]: 'No', [P.autorizacion]: ['Autorizo…'],
    } },
    // Luna responde que no quiere transferencias: no se le borran las que ya tenía.
    { fecha: new Date('2026-12-13T12:00:00Z'), valores: {
      [P.nombre]: 'luna ceramica', [P.mision]: 'Misión nueva de Luna.', [P.whatsapp]: '+56 9 8765 4321',
      [P.quiere_transferencia]: 'No', [P.autorizacion]: ['Autorizo…'],
    } },
  );
  ctx.traerRespuestas();
  assert.equal(ultimaAlerta(estado).titulo, 'Respuestas traídas');
  assert.match(ultimaAlerta(estado).mensaje, /1 emprendimiento\(s\) nuevo/);
  assert.match(ultimaAlerta(estado).mensaje, /2 actualizado/);

  const t = leerFila(ctx, estado, 3);
  assert.equal(t.estado, 'Publicado', 'el estado no cambia');
  assert.equal(t.codigo, 'p4w9za', 'el código no cambia');
  assert.equal(t._link_tarjeta, antes._link_tarjeta, 'no se pisa el enlace de la tarjeta');
  assert.equal(t.nombre, 'Talismanes');
  assert.equal(t.rubro, 'Talismanes y amuletos');
  assert.equal(t.numero_cuenta, '0012345678', 'la cuenta conserva sus ceros');
  assert.equal(t.tipo_cuenta, 'Cuenta vista');
  assert.match(t.notas, /^Stand HALL \(1\) · Formulario .*Paola Yankovic/);
  assert.match(t.revision, /Datos nuevos del formulario/);

  const l = leerFila(ctx, estado, 2);
  assert.equal(l.mision, 'Misión nueva de Luna.');
  assert.equal(l.titular, LUNA.titular, 'decir "No" no borra los datos de transferencia');

  const n = leerFila(ctx, estado, 4);
  assert.equal(n.estado, 'Borrador');
  assert.equal(n.nombre, 'Nativo Açaí');
  assert.equal(n.whatsapp, '912345678');
  assert.equal(n.logo, 'https://drive.google.com/file/d/IDlogoSubido123/view', 'un logo subido como archivo llega como enlace de Drive');
  assert.match(n.notas, /Llegó por el formulario/);

  // Lo ya traído no se vuelve a traer.
  ctx.traerRespuestas();
  assert.equal(ultimaAlerta(estado).titulo, 'No hay respuestas nuevas');

  // Una respuesta editada después (nueva fecha) vuelve a pasar.
  estado.respuestasForm[1].fecha = new Date('2026-12-14T09:00:00Z');
  estado.respuestasForm[1].valores[P.mision] = 'Açaí 100% natural.';
  ctx.traerRespuestas();
  assert.equal(leerFila(ctx, estado, 4).mision, 'Açaí 100% natural.');
  assert.equal(hoja(estado).getLastRow(), 4, 'no duplica la fila');

  // Lo que llega por el formulario se puede publicar tal cual (Talismanes ya trae transferencia).
  escribir(ctx, estado, 4, { estado: 'Publicado', logo: '' });
  ctx.publicar();
  assert.equal(ultimaAlerta(estado).titulo, 'Publicado', JSON.stringify(ultimaAlerta(estado)));
});

test('traerRespuestas() sin formulario creado avisa y no toca nada', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  ctx.traerRespuestas();
  assert.equal(ultimaAlerta(estado).titulo, 'Todavía no hay formulario');
});

// ------------------------------------------------------------ Comunidad IKIGAI (doPost)

const CONSENTIMIENTO = 'Acepto recibir correos de IKIGAI con descuentos, novedades y concursos. Puedo darme de baja cuando quiera.';

/** Como llega desde el sitio: JSON en un cuerpo text/plain. */
function doPost(ctx, cuerpo, { crudo = false } = {}) {
  const contents = crudo ? cuerpo : JSON.stringify(cuerpo);
  const salida = ctx.doPost({ postData: { contents, type: 'text/plain' }, parameter: {} });
  assert.equal(salida.getMimeType(), 'application/json', 'siempre JSON');
  return JSON.parse(salida.getContent());
}

const suscripcion = (extra) => ({ accion: 'suscribir', correo: 'ana@ejemplo.cl', nombre: 'Ana', consentimiento: CONSENTIMIENTO, origen: 'sitio /ikigai', sitio_web: '', ...extra });

function filasClub(estado) {
  const h = hoja(estado, 'Comunidad IKIGAI');
  const n = h.getLastRow();
  return n < 2 ? [] : h.getRange(2, 1, n - 1, 6).getValues();
}

test('configurar() crea la hoja Comunidad IKIGAI con cabecera, protección de aviso y una sola vez', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  ctx.configurar();
  const h = hoja(estado, 'Comunidad IKIGAI');
  assert.equal(h.getRange(1, 1, 1, 6).getValues()[0].join('|'), 'Fecha|Correo|Nombre|Origen|Consentimiento|Baja');
  assert.equal(h.getRange(1, 1).getBackgrounds()[0][0], '#546038');
  const protecciones = h.getProtections();
  assert.equal(protecciones.length, 1, 'no duplica la protección');
  assert.equal(protecciones[0].isWarningOnly(), true);
  const instrucciones = hoja(estado, 'Instrucciones').getRange(1, 1, 40, 1).getValues().map((f) => f[0]).join('\n');
  assert.match(instrucciones, /Comunidad IKIGAI/);
  assert.match(instrucciones, /Descargar/);
});

test('doPost: una inscripción válida se guarda normalizada', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  const r = doPost(ctx, suscripcion({ correo: '  Ana.Perez@Ejemplo.CL ', nombre: '  Ana   Pérez ' }));
  assert.deepEqual(r, { ok: true });
  const filas = filasClub(estado);
  assert.equal(filas.length, 1);
  const [fecha, correo, nombre, origen, consentimiento, baja] = filas[0];
  assert.ok(fecha instanceof Date || Object.prototype.toString.call(fecha) === '[object Date]');
  assert.equal(correo, 'ana.perez@ejemplo.cl');
  assert.equal(nombre, 'Ana Pérez');
  assert.equal(origen, 'sitio /ikigai');
  assert.equal(consentimiento, CONSENTIMIENTO);
  assert.equal(baja, '');
  assert.equal(estado.lockTomado, true);
  assert.equal(estado.lockLiberado, true);
});

test('doPost: crea la hoja si nadie corrió configurar() después de actualizar el script', () => {
  const { ctx, estado } = nuevoEntorno();
  estado.propiedades.SPREADSHEET_ID = 'libro-de-prueba';
  assert.deepEqual(doPost(ctx, suscripcion()), { ok: true });
  assert.equal(filasClub(estado).length, 1);
});

test('doPost: un correo inválido se rechaza y no se guarda', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  for (const correo of ['', 'ana', 'ana@', 'ana@ejemplo', 'ana @ejemplo.cl', 'a@b.c', 'x'.repeat(250) + '@ejemplo.cl']) {
    assert.deepEqual(doPost(ctx, suscripcion({ correo })), { ok: false, error: 'correo' }, correo);
  }
  assert.equal(filasClub(estado).length, 0);
});

test('doPost: el mismo correo con otras mayúsculas no se duplica y responde ya:true', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  assert.deepEqual(doPost(ctx, suscripcion({ correo: 'ana@ejemplo.cl' })), { ok: true });
  assert.deepEqual(doPost(ctx, suscripcion({ correo: 'ANA@Ejemplo.cl' })), { ok: true, ya: true });
  assert.equal(filasClub(estado).length, 1);
});

test('doPost: quien se dio de baja y vuelve a inscribirse queda activa en la misma fila', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  doPost(ctx, suscripcion());
  hoja(estado, 'Comunidad IKIGAI').getRange(2, 6).setValue('12-12-2026');
  assert.deepEqual(doPost(ctx, suscripcion()), { ok: true, reactivada: true });
  const filas = filasClub(estado);
  assert.equal(filas.length, 1);
  assert.equal(filas[0][5], '');
});

test('doPost: con la trampa llena responde ok sin guardar nada', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  assert.deepEqual(doPost(ctx, suscripcion({ sitio_web: 'https://spam.example' })), { ok: true });
  assert.equal(filasClub(estado).length, 0);
});

test('doPost: sin consentimiento se rechaza', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  assert.deepEqual(doPost(ctx, suscripcion({ consentimiento: '' })), { ok: false, error: 'consentimiento' });
  assert.deepEqual(doPost(ctx, suscripcion({ consentimiento: undefined })), { ok: false, error: 'consentimiento' });
  assert.equal(filasClub(estado).length, 0);
});

test('doPost: recorta los largos y no deja entrar fórmulas', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  doPost(ctx, suscripcion({ nombre: '=HYPERLINK("http://malo")' + 'x'.repeat(200), origen: 'o'.repeat(500), consentimiento: CONSENTIMIENTO + 'z'.repeat(1000) }));
  const [, , nombre, origen, consentimiento] = filasClub(estado)[0];
  assert.ok(nombre.length <= 80);
  // Sheets guarda "'=..." como texto: el apóstrofo no se ve y no se evalúa.
  assert.equal(ctx.celdaSegura_('=1+1'), "'=1+1");
  assert.equal(ctx.celdaSegura_('ana@ejemplo.cl'), 'ana@ejemplo.cl');
  assert.equal(hoja(estado, 'Comunidad IKIGAI').celda(2, 3).fmt, '@', 'la columna está en texto plano');
  assert.ok(String(nombre).startsWith('=HYPERLINK'), 'el texto se conserva tal cual, como texto');
  assert.ok(origen.length <= 60);
  assert.ok(consentimiento.length <= 400);
});

test('doPost: siempre JSON, también con cuerpo roto, otra acción, sin cuerpo o con la planilla ocupada', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  assert.deepEqual(doPost(ctx, '{no es json', { crudo: true }), { ok: false, error: 'accion' });
  assert.deepEqual(doPost(ctx, { accion: 'borrar_todo' }), { ok: false, error: 'accion' });
  const sinNada = ctx.doPost(undefined);
  assert.equal(sinNada.getMimeType(), 'application/json');
  assert.deepEqual(JSON.parse(sinNada.getContent()), { ok: false, error: 'accion' });
  estado.lockOcupado = true;
  assert.deepEqual(doPost(ctx, suscripcion()), { ok: false, error: 'ocupado' });
  estado.lockOcupado = false;
  // Si algo falla adentro, responde JSON y no filtra el detalle.
  estado.libro.getSheetByName = () => { throw new Error('Sheets se cayó con datos internos'); };
  const r = doPost(ctx, suscripcion());
  assert.deepEqual(r, { ok: false, error: 'interno' });
});

test('doPost: sin JavaScript, el formulario llega como campos y también se guarda', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  const salida = ctx.doPost({ postData: { contents: 'correo=bea%40ejemplo.cl&acepto=on', type: 'application/x-www-form-urlencoded' }, parameter: { correo: 'bea@ejemplo.cl', acepto: 'on', sitio_web: '' } });
  assert.deepEqual(JSON.parse(salida.getContent()), { ok: true });
  assert.equal(filasClub(estado)[0][1], 'bea@ejemplo.cl');
  assert.equal(filasClub(estado)[0][4], CONSENTIMIENTO);
});

test('doGet sigue respondiendo igual después de agregar doPost', () => {
  const { ctx } = nuevoEntorno();
  ctx.configurar();
  doPost(ctx, suscripcion());
  const r = doGet(ctx);
  assert.deepEqual(Object.keys(r).sort(), ['emprendimientos', 'no_disponibles', 'publicado_en', 'version']);
  assert.ok(!JSON.stringify(r).includes('ana@ejemplo.cl'), 'los correos de la comunidad nunca salen por doGet');
});

test('traerRespuestas(): la cuenta escrita en texto libre ("Cuenta bancaria") queda en Notas internas', () => {
  const { ctx, estado } = nuevoEntorno();
  ctx.configurar();
  borrarFila(estado, 2);
  borrarFila(estado, 3);
  ctx.crearFormulario();
  const P = ctx.PREGUNTAS;
  estado.respuestasForm.push({ fecha: new Date('2026-12-13T10:00:00Z'), valores: {
    [P.nombre]: 'Fran del Solar', [P.mision]: 'Collage y pintura', [P.whatsapp]: '+56991613037',
    [P.quiere_transferencia]: 'Sí', [P.cuenta_libre]: 'Francisca del Solar\n10319072-k\nBanco Falabella\nCuenta corriente\n19811035492',
    [P.autorizacion]: ['Autorizo…'],
  } });
  ctx.traerRespuestas();
  const f = leerFila(ctx, estado, 2);
  assert.equal(f.nombre, 'Fran del Solar');
  assert.equal(f.titular, '', 'no se adivina qué línea es qué');
  assert.match(f.notas, /Cuenta bancaria \(pásala a sus columnas\): Francisca del Solar \/ 10319072-k \/ Banco Falabella \/ Cuenta corriente \/ 19811035492$/);
  assert.match(ultimaAlerta(estado).mensaje, /1 emprendimiento\(s\) nuevo/);
});
