// Simulación mínima, en memoria, de los servicios de Google que usa
// apps-script/Codigo.gs. Solo cubre lo que el script llama. No reproduce
// todas las rarezas de Sheets: solo las que importan para estas pruebas
// (conversión automática a número, apóstrofo inicial, límite de 50.000
// caracteres por celda y pérdida de surrogates sueltos al guardar).

import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const MAX_CELDA = 50000;

function colALetra(n) {
  let s = '';
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function letraACol(s) {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

/** Lo que haría Sheets con un valor escrito en una celda con ese formato. */
function coaccionar(v, formato) {
  if (typeof v !== 'string') return v;
  // El apóstrofo inicial es el escape de Sheets: se come y no se guarda.
  if (v.startsWith("'")) v = v.slice(1);
  // Sheets guarda UTF-8: un surrogate suelto no sobrevive.
  v = v.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�');
  if (v.length > MAX_CELDA) throw new Error('Celda con más de 50000 caracteres');
  if (formato !== '@' && /^[+-]?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(v.trim())) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return v;
}

function mostrar(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') {
    const s = String(v);
    return /e/.test(s) ? v.toExponential(2).toUpperCase() : s;
  }
  if (v instanceof Date || Object.prototype.toString.call(v) === '[object Date]') return new Date(v.getTime()).toISOString();
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}

function encadenable(obj, nombres) {
  for (const n of nombres) obj[n] = () => obj;
  return obj;
}

export class Hoja {
  constructor(libro, nombre) {
    this.libro = libro;
    this.nombre = nombre;
    this.celdas = new Map(); // "f,c" → { v, fmt, fondo, link }
    this.maxFilas = 1000;
    this.maxCols = 26;
    this.oculta = false;
    this.protecciones = [];
    this.reglas = [];
  }
  celda(f, c) {
    const k = f + ',' + c;
    if (!this.celdas.has(k)) this.celdas.set(k, { v: '', fmt: null, fondo: null, link: null });
    return this.celdas.get(k);
  }
  valor(f, c) { const x = this.celdas.get(f + ',' + c); return x ? x.v : ''; }
  getName() { return this.nombre; }
  getFormUrl() { return this.formUrl || null; }
  setName(n) { this.nombre = n; return this; }
  getLastRow() {
    let m = 0;
    for (const [k, x] of this.celdas) if (x.v !== '' && x.v !== null) m = Math.max(m, Number(k.split(',')[0]));
    return m;
  }
  getLastColumn() {
    let m = 0;
    for (const [k, x] of this.celdas) if (x.v !== '' && x.v !== null) m = Math.max(m, Number(k.split(',')[1]));
    return m;
  }
  getMaxRows() { return this.maxFilas; }
  insertRowsAfter(_f, n) { this.maxFilas += n; return this; }
  insertRowAfter(f) { this.desplazar(f + 1, 1); this.maxFilas += 1; return this; }
  /** Solo para las pruebas: borrar una fila como lo haría la usuaria. */
  deleteRow(f) { this.desplazar(f + 1, -1, f); this.maxFilas -= 1; return this; }
  desplazar(desde, delta, borrar) {
    const nuevas = new Map();
    for (const [k, x] of this.celdas) {
      const [f, c] = k.split(',').map(Number);
      if (borrar !== undefined && f === borrar) continue;
      nuevas.set((f >= desde ? f + delta : f) + ',' + c, x);
    }
    this.celdas = nuevas;
  }
  getRange(a, b, c, d) {
    if (typeof a === 'string') {
      const m = a.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+)?)?$/i);
      if (!m) throw new Error('A1 no soportado: ' + a);
      const f1 = Number(m[2]), c1 = letraACol(m[1]);
      const c2 = m[3] ? letraACol(m[3]) : c1;
      const f2 = m[3] ? (m[4] ? Number(m[4]) : this.maxFilas) : f1;
      return new Rango(this, f1, c1, f2 - f1 + 1, c2 - c1 + 1);
    }
    return new Rango(this, a, b, c || 1, d || 1);
  }
  appendRow(fila) {
    const f = this.getLastRow() + 1;
    if (f > this.maxFilas) this.maxFilas = f;
    this.getRange(f, 1, 1, fila.length).setValues([fila]);
    return this;
  }
  clear() { this.celdas = new Map(); return this; }
  clearContents() { for (const x of this.celdas.values()) { x.v = ''; x.link = null; } return this; }
  hideSheet() { this.oculta = true; return this; }
  isSheetHidden() { return this.oculta; }
  protect() { return proteccion(this.protecciones); }
  getProtections() { return this.protecciones.slice(); }
  getConditionalFormatRules() { return this.reglas.slice(); }
  setConditionalFormatRules(r) { this.reglas = r.slice(); return this; }
}
encadenable(Hoja.prototype, ['setFrozenRows', 'setFrozenColumns', 'setRowHeight', 'setColumnWidth', 'setColumnWidths', 'setHiddenGridlines']);

function proteccion(lista) {
  const p = { descripcion: '', soloAviso: false };
  const api = {
    setDescription(d) { p.descripcion = d; return api; },
    getDescription() { return p.descripcion; },
    setWarningOnly(w) { p.soloAviso = w; return api; },
    isWarningOnly() { return p.soloAviso; },
    remove() { const i = lista.indexOf(api); if (i !== -1) lista.splice(i, 1); },
  };
  lista.push(api);
  return api;
}

export class Rango {
  constructor(hoja, f, c, nf, nc) {
    if (f < 1 || c < 1 || nf < 1 || nc < 1) throw new Error(`Rango inválido (${f},${c},${nf},${nc})`);
    Object.assign(this, { hoja, f, c, nf, nc });
  }
  getSheet() { return this.hoja; }
  getRow() { return this.f; }
  getColumn() { return this.c; }
  getNumRows() { return this.nf; }
  getNumColumns() { return this.nc; }
  cada(fn) { for (let i = 0; i < this.nf; i++) for (let j = 0; j < this.nc; j++) fn(this.hoja.celda(this.f + i, this.c + j), i, j); }
  matriz(m, nombre) {
    if (!Array.isArray(m) || m.length !== this.nf || m.some((r) => !Array.isArray(r) || r.length !== this.nc)) {
      throw new Error(`${nombre}: las dimensiones no coinciden con el rango (${this.nf}×${this.nc})`);
    }
  }
  getValues() {
    return Array.from({ length: this.nf }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.hoja.valor(this.f + i, this.c + j)));
  }
  getDisplayValues() { return this.getValues().map((r) => r.map(mostrar)); }
  getValue() { return this.hoja.valor(this.f, this.c); }
  setValues(m) { this.matriz(m, 'setValues'); this.cada((x, i, j) => { x.v = coaccionar(m[i][j], x.fmt); x.link = null; }); return this; }
  setValue(v) { this.cada((x) => { x.v = coaccionar(v, x.fmt); x.link = null; }); return this; }
  setRichTextValues(m) {
    this.matriz(m, 'setRichTextValues');
    this.cada((x, i, j) => { x.v = m[i][j].getText(); x.link = m[i][j].getLinkUrl(); });
    return this;
  }
  getRichTextLinks() { return Array.from({ length: this.nf }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.hoja.celda(this.f + i, this.c + j).link)); }
  setNumberFormat(fmt) { this.cada((x) => { x.fmt = fmt; }); return this; }
  clearContent() { this.cada((x) => { x.v = ''; x.link = null; }); return this; }
  setBackground(col) { this.cada((x) => { x.fondo = col; }); return this; }
  setBackgrounds(m) { this.matriz(m, 'setBackgrounds'); this.cada((x, i, j) => { x.fondo = m[i][j]; }); return this; }
  getBackgrounds() { return Array.from({ length: this.nf }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.hoja.celda(this.f + i, this.c + j).fondo)); }
  protect() { return proteccion(this.hoja.protecciones); }
  getA1Notation() { return colALetra(this.c) + this.f; }
}
encadenable(Rango.prototype, ['setFontWeight', 'setFontColor', 'setVerticalAlignment', 'setWrap', 'setNote', 'setDataValidation', 'setFontSize']);

export class Libro {
  constructor() {
    this.hojas = [new Hoja(this, 'Hoja 1')];
    this.activa = this.hojas[0];
  }
  getId() { return 'libro-de-prueba'; }
  getSheets() { return this.hojas.slice(); }
  getSheetByName(n) { return this.hojas.find((h) => h.nombre === n) || null; }
  insertSheet(n, i) {
    if (this.getSheetByName(n)) throw new Error('Ya existe una hoja llamada ' + n);
    const h = new Hoja(this, n);
    if (i === undefined) this.hojas.push(h); else this.hojas.splice(i, 0, h);
    return h;
  }
  setActiveSheet(h) { this.activa = h; return h; }
  setSpreadsheetTimeZone() {}
  setSpreadsheetLocale() {}
}

function textoEnriquecido() {
  const d = { texto: '', link: null };
  const b = {
    setText(t) { d.texto = t; return b; },
    setLinkUrl(u) { d.link = u; return b; },
    build() { return { getText: () => d.texto, getLinkUrl: () => d.link }; },
  };
  return b;
}

function constructorNoOp() {
  const b = new Proxy({}, { get: (_, k) => (k === 'build' ? () => ({ getRanges: () => [] }) : () => b) });
  return b;
}

/**
 * Crea el entorno y carga Codigo.gs. Devuelve el contexto (las funciones del
 * script quedan como propiedades) y el estado de los mocks para inspeccionar.
 */
export function cargarScript(rutaGs, opciones = {}) {
  const estado = {
    libro: new Libro(),
    alertas: [],
    prompts: [],
    respuestaPrompt: { boton: 'OK', texto: '' },
    propiedades: {},
    pedidos: [],
    respuestaHttp: { codigo: 204, texto: '' },
    archivosDrive: {},
    carpetas: [],
    correoUsuaria: 'emprendedoras@ikigai.test',
    sinPermisoCorreo: false,
    flushes: 0,
    form: null,
    formulariosCreados: 0,
    respuestasForm: [],
    ...opciones,
  };

  const Button = { OK: 'OK', CANCEL: 'CANCEL', YES: 'YES', NO: 'NO', CLOSE: 'CLOSE' };
  const ui = {
    ButtonSet: { OK: 'OK', OK_CANCEL: 'OK_CANCEL', YES_NO: 'YES_NO' },
    Button,
    alert(...args) {
      const [titulo, mensaje] = args.length === 1 ? ['', args[0]] : args;
      estado.alertas.push({ titulo, mensaje: mensaje ?? '' });
      return Button.OK;
    },
    prompt(titulo, mensaje) {
      estado.prompts.push({ titulo, mensaje });
      return { getSelectedButton: () => estado.respuestaPrompt.boton, getResponseText: () => estado.respuestaPrompt.texto };
    },
    createMenu() { const m = { addItem: () => m, addSeparator: () => m, addToUi: () => {} }; return m; },
    showModalDialog(html, titulo) { estado.dialogos = (estado.dialogos || []).concat([{ html: html.html, titulo }]); },
  };

  const SpreadsheetApp = {
    getActiveSpreadsheet: () => estado.libro,
    openById: () => estado.libro,
    getUi: () => ui,
    flush: () => { estado.flushes++; },
    newRichTextValue: textoEnriquecido,
    newDataValidation: constructorNoOp,
    newConditionalFormatRule: constructorNoOp,
    ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' },
  };

  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (k in estado.propiedades ? estado.propiedades[k] : null),
      setProperty(k, v) { estado.propiedades[k] = String(v); return this; },
      deleteProperty(k) { delete estado.propiedades[k]; return this; },
    }),
  };

  const candado = () => ({
    tryLock: () => { if (estado.lockOcupado) return false; estado.lockTomado = true; return true; },
    releaseLock: () => { estado.lockLiberado = true; },
  });
  const LockService = { getDocumentLock: candado, getScriptLock: candado };

  const Session = {
    getActiveUser: () => {
      if (estado.sinPermisoCorreo) {
        throw new Error('You do not have permission to call Session.getActiveUser. Required permissions: https://www.googleapis.com/auth/userinfo.email');
      }
      return { getEmail: () => estado.correoUsuaria };
    },
  };

  const Utilities = {
    // En UTC, no en America/Santiago. Los formatos de día que usa el resumen
    // de métricas se respetan; el resto queda como "aaaa-mm-dd hh:mm".
    formatDate: (d, _tz, fmt) => {
      const iso = new Date(d.getTime()).toISOString();
      if (fmt === 'yyyy-MM-dd') return iso.slice(0, 10);
      if (fmt === 'dd-MM-yyyy') return iso.slice(8, 10) + '-' + iso.slice(5, 7) + '-' + iso.slice(0, 4);
      return iso.slice(0, 16).replace('T', ' ');
    },
    base64Encode: (bytes) => Buffer.from(Uint8Array.from(bytes, (b) => b & 0xff)).toString('base64'),
  };

  function carpeta(nombre) {
    const id = 'carpeta-' + (estado.carpetas.length + 1);
    const c = { id, nombre, getId: () => id, getName: () => nombre, getUrl: () => 'https://drive.google.com/drive/folders/' + id };
    estado.carpetas.push(c);
    return c;
  }
  const DriveApp = {
    getFileById(id) {
      const f = estado.archivosDrive[id];
      if (!f) throw new Error('No item with the given ID could be found.');
      return {
        getMimeType: () => f.mime,
        getSize: () => f.bytes.length,
        getBlob: () => ({ getContentType: () => f.mime, getBytes: () => f.bytes.slice() }),
      };
    },
    getFolderById(id) {
      const c = estado.carpetas.find((x) => x.id === id);
      if (!c) throw new Error('No existe la carpeta');
      return c;
    },
    getFoldersByName(nombre) {
      const hallados = estado.carpetas.filter((x) => x.nombre === nombre);
      let i = 0;
      return { hasNext: () => i < hallados.length, next: () => hallados[i++] };
    },
    createFolder: (nombre) => carpeta(nombre),
  };

  const UrlFetchApp = {
    fetch(url, params = {}) {
      estado.pedidos.push({ url, params });
      const r = estado.respuestaHttp;
      return { getResponseCode: () => r.codigo, getContentText: () => r.texto };
    },
  };

  const ContentService = {
    MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
    createTextOutput(texto) {
      const salida = {
        contenido: texto, mime: 'text/plain',
        setMimeType(m) { salida.mime = m; return salida; },
        getContent: () => salida.contenido,
        getMimeType: () => salida.mime,
      };
      return salida;
    },
  };

  const HtmlService = {
    createHtmlOutput(html) { const o = { html, setWidth: () => o, setHeight: () => o }; return o; },
  };

  // Forms: registra lo que el script arma y entrega las respuestas de
  // estado.respuestasForm ([{ fecha, valores: { título: respuesta } }]).
  function itemForm(tipo) {
    const it = { tipo, titulo: '', requerida: false, opciones: [], otra: false, validacion: null };
    const p = new Proxy(it, {
      get(o, k) {
        if (k in o && typeof o[k] !== 'function') return o[k];
        if (k === 'setTitle') return (t) => { o.titulo = t; return p; };
        if (k === 'setRequired') return (r) => { o.requerida = r; return p; };
        if (k === 'setValidation') return (v) => { o.validacion = v; return p; };
        if (k === 'setChoiceValues') return (v) => { o.opciones = v.slice(); return p; };
        if (k === 'createChoice') return (valor, pagina) => ({ valor, pagina });
        if (k === 'setChoices') return (v) => { o.opciones = v.map((c) => c.valor); o.saltos = v; return p; };
        if (k === 'showOtherOption') return (b) => { o.otra = b; return p; };
        return () => p;
      },
    });
    return p;
  }
  function validacionForm() {
    const v = {};
    const b = {
      requireTextMatchesPattern: (re) => { v.patron = re; return b; },
      requireTextIsEmail: () => { v.correo = true; return b; },
      requireTextLengthLessThanOrEqualTo: (n) => { v.max = n; return b; },
      setHelpText: () => b,
      build: () => v,
    };
    return b;
  }
  const FormApp = {
    DestinationType: { SPREADSHEET: 'SPREADSHEET' },
    PageNavigationType: { CONTINUE: 'CONTINUE', SUBMIT: 'SUBMIT' },
    createTextValidation: validacionForm,
    createParagraphTextValidation: validacionForm,
    create(titulo) {
      const f = { id: 'form-' + (estado.formulariosCreados + 1), titulo, items: [], ajustes: {} };
      estado.formulariosCreados++;
      const agregar = (tipo) => () => { const it = itemForm(tipo); f.items.push(it); return it; };
      const form = new Proxy(f, {
        get(o, k) {
          if (k in o) return o[k];
          if (k === 'getId') return () => o.id;
          if (k === 'getPublishedUrl') return () => 'https://docs.google.com/forms/d/e/' + o.id + '/viewform';
          if (k === 'shortenFormUrl') return () => 'https://forms.gle/' + o.id;
          if (k === 'getEditUrl') return () => 'https://docs.google.com/forms/d/' + o.id + '/edit';
          if (k === 'setDestination') return (_t, id) => {
            o.destino = id;
            const h = estado.libro.insertSheet('Respuestas de formulario 1');
            h.formUrl = 'https://docs.google.com/forms/d/' + o.id + '/viewform';
            return form;
          };
          if (k === 'getResponses') return () => estado.respuestasForm.map((r) => ({
            getTimestamp: () => r.fecha,
            getItemResponses: () => Object.entries(r.valores).map(([t, v]) => ({ getItem: () => ({ getTitle: () => t }), getResponse: () => v })),
          }));
          if (/^add.*Item$/.test(k)) return agregar(k.slice(3, -4));
          if (/^set/.test(k)) return (v) => { o.ajustes[k] = v; return form; };
          return undefined;
        },
      });
      estado.form = form;
      return form;
    },
    openById(id) {
      if (!estado.form || estado.form.id !== id) throw new Error('No item with the given ID could be found.');
      return estado.form;
    },
  };

  // CacheService: estado.cache guarda lo puesto (sin vencimiento).
  estado.cache = estado.cache || {};
  const CacheService = {
    getScriptCache: () => ({
      get: (k) => (k in estado.cache ? estado.cache[k] : null),
      put: (k, v) => { estado.cache[k] = String(v); },
      remove: (k) => { delete estado.cache[k]; },
    }),
  };

  const ctx = vm.createContext({
    SpreadsheetApp, FormApp, PropertiesService, LockService, Session, Utilities, DriveApp, UrlFetchApp, ContentService, HtmlService,
    CacheService, console,
  });
  vm.runInContext(readFileSync(rutaGs, 'utf8'), ctx, { filename: 'Codigo.gs' });
  return { ctx, estado };
}
