// Utilidades puras: validan y normalizan lo que viene de la planilla.
// El Apps Script valida lo mismo antes de publicar (apps-script/Codigo.gs);
// el build vuelve a validar por si alguien edita el JSON a mano o el script
// cambia. Si tocas una regla aquí, tócala también allá.

import { domainToUnicode } from 'node:url';

/** Alfabeto de los códigos: sin 0/o, 1/l/i, para que se puedan dictar. */
export const ALFABETO_CODIGO = 'abcdefghjkmnpqrstuvwxyz23456789';
export const RE_CODIGO = /^[a-hjkmnp-z2-9]{6}$/;

// ---------------------------------------------------------------- texto

export function escapar(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function limpiar(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** "María José Pérez" → "MP"; "Cerámica Lúa" → "CL". */
export function iniciales(nombre) {
  const palabras = limpiar(nombre)
    .split(' ')
    .filter((p) => /[\p{L}\p{N}]/u.test(p) && !/^(de|del|la|las|el|los|y|e)$/i.test(p));
  const letras = palabras.slice(0, 2).map((p) => p.match(/[\p{L}\p{N}]/u)[0]);
  return (letras.join('') || '·').toUpperCase();
}

// ---------------------------------------------------------------- RUT

export function rutDV(cuerpo) {
  let suma = 0;
  let mul = 2;
  for (let i = String(cuerpo).length - 1; i >= 0; i--) {
    suma += Number(String(cuerpo)[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (suma % 11);
  return r === 11 ? '0' : r === 10 ? 'K' : String(r);
}

/** Devuelve {cuerpo, dv} o null si no tiene forma de RUT. */
export function rutPartes(s) {
  const t = String(s ?? '').toUpperCase().replace(/[^0-9K]/g, '');
  if (t.length < 2) return null;
  const cuerpo = t.slice(0, -1).replace(/^0+/, '');
  const dv = t.slice(-1);
  if (!/^\d{6,8}$/.test(cuerpo)) return null;
  return { cuerpo, dv };
}

export function rutValido(s) {
  const p = rutPartes(s);
  return !!p && rutDV(p.cuerpo) === p.dv;
}

/** "123456785" → "12.345.678-5" */
export function rutFormato(s) {
  const p = rutPartes(s);
  if (!p) return limpiar(s);
  return p.cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + p.dv;
}

// ---------------------------------------------------------------- contacto

/**
 * Acepta "+56 9 1234 5678", "912345678", "56912345678", "9 1234 5678".
 * Devuelve {numero: "56912345678", visible: "+56 9 1234 5678"} o null.
 * Números de otro país se aceptan si vienen con + y tienen 10 a 15 dígitos.
 */
export function whatsapp(s) {
  const crudo = limpiar(s);
  if (!crudo) return null;
  const d = crudo.replace(/\D/g, '');
  let n = null;
  if (/^9\d{8}$/.test(d)) n = '56' + d;
  else if (/^569\d{8}$/.test(d)) n = d;
  // Un número chileno que no es celular (un fijo, +56 2 ...) no tiene WhatsApp.
  else if (/^56/.test(d)) n = null;
  else if (/^\+/.test(crudo) && d.length >= 10 && d.length <= 15) n = d;
  if (!n) return null;
  const visible = n.startsWith('569')
    ? `+56 9 ${n.slice(3, 7)} ${n.slice(7)}`
    : '+' + n;
  return { numero: n, visible };
}

// Primeras partes de una URL de Instagram que no son un perfil: si pegan el
// enlace a una publicación o a una historia, no se adivina el usuario.
const IG_RESERVADAS = ['p', 'reel', 'reels', 'stories', 'explore', '_u', 'tv', 'accounts', 'direct'];

/** Acepta "@usuaria", "usuaria" o la URL del perfil. Devuelve el usuario o null. */
export function instagram(s) {
  let t = limpiar(s);
  if (!t) return null;
  const m = t.match(/instagram\.com\/([^/?#\s]+)/i);
  if (m) {
    if (IG_RESERVADAS.includes(m[1].toLowerCase())) return null;
    t = m[1];
  }
  t = t.replace(/^@/, '').replace(/\/$/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(t) || /^\.|\.$|\.\./.test(t)) return null;
  return t;
}

/** Agrega https:// si falta. Devuelve la URL normalizada o null. */
export function web(s) {
  let t = String(s ?? '').trim();
  if (!t) return null;
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  if (/\s/.test(t)) return null;
  // Misma regla que normWeb_ en el Apps Script: el dominio son letras (con
  // tildes), números y guiones separados por puntos, con un puerto opcional.
  const host = t.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/:\d{1,5}$/, '');
  if (!/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u.test(host)) return null;
  try {
    const u = new URL(t);
    if (!/^https?:$/.test(u.protocol)) return null;
    return u.href;
  } catch {
    return null;
  }
}

/** "https://www.cerámica.cl/tienda/" → "cerámica.cl/tienda" */
export function webVisible(href) {
  try {
    const u = new URL(href);
    const ruta = decodeURI(u.pathname).replace(/\/$/, '');
    return domainToUnicode(u.hostname).replace(/^www\./, '') + (ruta || '');
  } catch {
    return href;
  }
}

export function correo(s) {
  const t = limpiar(s).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t) ? t : null;
}

// ---------------------------------------------------------------- color

export function hex(s) {
  let t = limpiar(s).replace(/^#?/, '#').toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(t)) t = '#' + [...t.slice(1)].map((c) => c + c).join('');
  return /^#[0-9a-f]{6}$/.test(t) ? t : null;
}

const aRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const aHex = (rgb) =>
  '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

export function luminancia(h) {
  const [r, g, b] = aRgb(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a, b) {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

function mezclar(a, b, t) {
  const A = aRgb(a);
  const B = aRgb(b);
  return aHex(A.map((v, i) => v + (B[i] - v) * t));
}

/**
 * Lleva el color hacia `hacia` (negro o blanco) lo justo para alcanzar el
 * contraste mínimo contra `fondo`. Así una marca amarillo limón o celeste
 * pastel sigue siendo legible sin dejar de parecerse a sí misma.
 */
export function ajustarContraste(color, fondo, minimo = 4.5, hacia = '#000000') {
  if (contraste(color, fondo) >= minimo) return color;
  for (let t = 0.04; t <= 1; t += 0.04) {
    const c = mezclar(color, hacia, t);
    if (contraste(c, fondo) >= minimo) return c;
  }
  return hacia;
}

export const FONDO_CLARO = '#edeee7';
export const FONDO_OSCURO = '#1f2418';
export const ACENTO_IKIGAI = '#546038';

/** Los dos tonos de acento de una ficha: para tema claro y para tema oscuro. */
export function acentos(color) {
  const base = hex(color) || ACENTO_IKIGAI;
  return {
    base,
    claro: ajustarContraste(base, FONDO_CLARO, 4.6, '#000000'),
    oscuro: ajustarContraste(base, FONDO_OSCURO, 4.6, '#ffffff'),
  };
}

// ---------------------------------------------------------------- transferencia

export const TIPOS_CUENTA = ['Cuenta corriente', 'Cuenta vista', 'Cuenta RUT', 'Cuenta de ahorro'];

/** Normaliza lo que escriben en la planilla ("cta cte", "vista", "rut"). */
export function tipoCuenta(s) {
  const t = limpiar(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!t) return null;
  if (/corriente|cte/.test(t)) return 'Cuenta corriente';
  if (/rut/.test(t)) return 'Cuenta RUT';
  if (/vista|chequera/.test(t)) return 'Cuenta vista';
  if (/ahorro/.test(t)) return 'Cuenta de ahorro';
  return null;
}

/** Deja solo los dígitos: "00-123-456-78" → "0012345678". Los ceros iniciales se respetan. */
export function numeroCuenta(s) {
  const d = String(s ?? '').replace(/[^0-9]/g, '');
  return d.length >= 4 && d.length <= 20 ? d : null;
}

/**
 * El bloque que copia el botón "Copiar datos". Una etiqueta por línea, con dos
 * puntos: es el formato que reconoce el "pegar datos" de las apps de bancos
 * chilenos y el que la gente está acostumbrada a pegar en un chat.
 */
export function textoTransferencia(t) {
  const lineas = [
    ['Nombre', t.titular],
    ['RUT', t.rut],
    ['Banco', t.banco],
    ['Tipo de cuenta', t.tipo],
    ['Número de cuenta', t.numero],
    ['Correo', t.correo],
  ];
  return lineas
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}
