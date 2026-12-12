// Carga lo publicado desde la planilla y lo deja listo para las plantillas.
//
// Contrato con el Apps Script (apps-script/Codigo.gs, función doGet):
//
//   GET <endpoint>                 → { version, publicado_en, emprendimientos: [...], no_disponibles: [...] }
//   GET <endpoint>?accion=version  → { version }
//   GET <endpoint>?logo=<codigo>   → { mime, base64 }   (solo logos subidos a Drive)
//
// Cada emprendimiento trae las columnas públicas de la planilla, ya con su
// código asignado. `no_disponibles` son códigos que alguna vez se publicaron y
// hoy están en borrador, dados de baja o borrados: su QR sigue existiendo en
// el mundo, así que su página tiene que seguir respondiendo.

import { readFile } from 'node:fs/promises';
import {
  RE_CODIGO, limpiar, iniciales, rutValido, rutFormato, whatsapp, instagram, web,
  webVisible, correo, hex, acentos, tipoCuenta, numeroCuenta, textoTransferencia,
} from './utiles.mjs';

export class ErrorDatos extends Error {}

async function pedirJSON(url, intentos = 3) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { redirect: 'follow', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      const texto = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      try {
        return JSON.parse(texto);
      } catch {
        // Apps Script responde una página HTML cuando el script todavía no
        // tiene permisos o la implementación no es pública.
        throw new Error('la respuesta no es JSON (¿el Apps Script ya tiene permisos y está publicado para "cualquier usuario"?)');
      }
    } catch (e) {
      ultimo = e;
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
  }
  // Sin la URL en el mensaje: los registros de un repo público son públicos.
  throw new ErrorDatos(`No se pudo leer la planilla: ${ultimo.message}`);
}

export async function cargarDesdeEndpoint(endpoint) {
  const datos = await pedirJSON(endpoint);
  if (!datos || !Array.isArray(datos.emprendimientos)) {
    throw new ErrorDatos('El endpoint respondió, pero sin la lista "emprendimientos".');
  }
  return datos;
}

export async function cargarDesdeArchivo(ruta) {
  return JSON.parse(await readFile(ruta, 'utf8'));
}

export function urlLogoDrive(endpoint, codigo) {
  const u = new URL(endpoint);
  u.searchParams.set('logo', codigo);
  return u.href;
}

export { pedirJSON };

/**
 * Valida y normaliza un emprendimiento. Nunca lanza: devuelve la ficha y la
 * lista de errores, para poder informarlos todos de una vez.
 */
export function normalizar(e, { sinCodigo = false } = {}) {
  const errores = [];
  const codigo = limpiar(e.codigo).toLowerCase();
  const nombre = limpiar(e.nombre);
  const etiqueta = nombre || codigo || '(sin nombre)';
  const err = (m) => errores.push(`${etiqueta}: ${m}`);

  if (!sinCodigo && !RE_CODIGO.test(codigo)) err(`el código "${e.codigo ?? ''}" no es válido`);
  if (!nombre) err('falta el nombre');

  // Contacto: un dato mal escrito es un error, no algo que se omite en
  // silencio. Si no, la emprendedora pierde un botón y nadie se entera.
  const wa = limpiar(e.whatsapp) ? whatsapp(e.whatsapp) : null;
  if (limpiar(e.whatsapp) && !wa) err(`el WhatsApp "${e.whatsapp}" no parece un celular (ej: +56 9 1234 5678)`);
  const ig = limpiar(e.instagram) ? instagram(e.instagram) : null;
  if (limpiar(e.instagram) && !ig) err(`el Instagram "${e.instagram}" no es un usuario válido`);
  const url = limpiar(e.web) ? web(e.web) : null;
  if (limpiar(e.web) && !url) err(`la web "${e.web}" no es una dirección válida`);
  if (limpiar(e.color) && !hex(e.color)) err(`el color "${e.color}" no es un código como #546038`);

  // Transferencia: todo o nada. Unos datos a medias son peores que ninguno,
  // porque la transferencia rebota y la clienta no sabe por qué.
  const campos = {
    titular: limpiar(e.titular),
    rut: limpiar(e.rut),
    banco: limpiar(e.banco),
    tipo: limpiar(e.tipo_cuenta),
    numero: limpiar(e.numero_cuenta),
    correo: limpiar(e.correo_transferencia),
  };
  let transferencia = null;
  const algunDato = Object.values(campos).some(Boolean);
  if (algunDato) {
    const faltan = [];
    if (!campos.titular) faltan.push('titular');
    if (!campos.rut) faltan.push('RUT');
    if (!campos.banco) faltan.push('banco');
    if (!campos.tipo) faltan.push('tipo de cuenta');
    if (!campos.numero) faltan.push('número de cuenta');
    if (faltan.length) err(`datos de transferencia incompletos, falta: ${faltan.join(', ')}`);
    if (campos.rut && !rutValido(campos.rut)) err(`el RUT "${campos.rut}" no es válido (revisa el dígito verificador)`);
    const tipo = campos.tipo ? tipoCuenta(campos.tipo) : null;
    if (campos.tipo && !tipo) err(`el tipo de cuenta "${campos.tipo}" no se reconoce`);
    const numero = campos.numero ? numeroCuenta(campos.numero) : null;
    if (campos.numero && !numero) err(`el número de cuenta "${campos.numero}" no es válido`);
    const mail = campos.correo ? correo(campos.correo) : null;
    if (campos.correo && !mail) err(`el correo "${campos.correo}" no es válido`);
    transferencia = {
      titular: campos.titular,
      rut: rutFormato(campos.rut),
      banco: campos.banco,
      tipo,
      numero,
      correo: mail,
    };
  }

  const ficha = {
    codigo,
    // Dirección fija de la ficha: es lo que codifica su QR.
    ruta: `/e/${codigo}`,
    // Nombre de sus archivos en /qr/ (svg, png, html).
    archivoQR: codigo,
    nombre,
    rubro: limpiar(e.rubro),
    mision: String(e.mision ?? '').trim(),
    iniciales: iniciales(nombre),
    colorPlanilla: hex(e.color),
    acentos: acentos(e.color),
    logoOrigen: e.logo || null,
    logo: null, // lo completa imagenes.mjs
    contacto: {
      whatsapp: wa,
      instagram: ig,
      web: url,
      webVisible: url ? webVisible(url) : null,
    },
    transferencia,
    textoCopiar: transferencia ? textoTransferencia(transferencia) : '',
  };
  return { ficha, errores };
}

/**
 * La ficha de IKIGAI (/ikigai) sale de datos/ikigai.json, no de la planilla.
 * Pasa por la misma validación que una ficha normal: un WhatsApp o un RUT mal
 * escrito en ese archivo detiene el build igual que en la planilla.
 */
export async function cargarIkigai(ruta, { raiz } = {}) {
  const crudo = JSON.parse(await readFile(ruta, 'utf8'));
  const { ficha, errores } = normalizar({ ...crudo, codigo: '' }, { sinCodigo: true });
  if (errores.length) {
    throw new ErrorDatos('datos/ikigai.json tiene datos que no se pueden publicar:\n  - ' + errores.join('\n  - '));
  }
  ficha.codigo = null;
  ficha.ruta = '/ikigai';
  ficha.archivoQR = 'ikigai';
  ficha.esIkigai = true;
  // El logo de IKIGAI es una silueta blanca (se usa como máscara en el CSS):
  // para el recuadro blanco de la ficha se pinta del color de la marca.
  ficha.logoOrigen = { tipo: 'archivo', ruta: 'estaticos/img/logo-ikigai.png', pintar: ficha.acentos.base };
  return ficha;
}

/** Valida el conjunto completo. Lanza ErrorDatos con todos los problemas juntos. */
export function prepararTodo(datos) {
  const errores = [];
  const fichas = [];
  const vistos = new Set();
  for (const e of datos.emprendimientos) {
    const { ficha, errores: errs } = normalizar(e);
    errores.push(...errs);
    if (vistos.has(ficha.codigo)) errores.push(`${ficha.nombre}: el código ${ficha.codigo} está repetido`);
    vistos.add(ficha.codigo);
    fichas.push(ficha);
  }
  const noDisponibles = [...new Set((datos.no_disponibles || []).map((c) => limpiar(c).toLowerCase()))]
    .filter((c) => RE_CODIGO.test(c) && !vistos.has(c));
  if (errores.length) {
    throw new ErrorDatos('La planilla tiene datos que no se pueden publicar:\n  - ' + errores.join('\n  - '));
  }
  fichas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
  return { fichas, noDisponibles, version: datos.version || null, publicadoEn: datos.publicado_en || null };
}
