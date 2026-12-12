/**
 * Mercadito IKIGAI — script de la planilla
 * ------------------------------------------------------------------------
 * Vive pegado a la planilla "IKIGAI — Mercadito" (Extensiones → Apps Script).
 * Se sube desde el repo con clasp; esta copia está versionada para poder
 * revisarla y recuperarla.
 *
 * Qué hace:
 *   Menú IKIGAI → Publicar cambios
 *       Asigna un código fijo a cada emprendimiento nuevo (es lo que lleva el
 *       QR y no cambia nunca), revisa los datos y, si está todo bien, guarda
 *       una "foto" de lo publicado y avisa a GitHub para que regenere el sitio.
 *   Menú IKIGAI → Formulario para emprendedoras / Traer respuestas
 *       Crea un Google Form para que cada emprendedora llene sus datos y pasa
 *       las respuestas a la hoja como borrador (o actualiza su fila).
 *   doGet()
 *       Entrega esa foto como JSON. El build del sitio la lee de acá.
 *       Solo entrega lo publicado: las notas internas y los borradores nunca
 *       salen de la planilla.
 *   doPost()  (accion "suscribir")
 *       Recibe las inscripciones a la Comunidad IKIGAI desde mercadito.ikigaiwoman.cl/ikigai
 *       y las anota en la hoja "Comunidad IKIGAI". Nunca publica ni lee nada más.
 *   doPost()  (accion "medir")
 *       Recibe las métricas anónimas del sitio (visitas y botones usados) y las
 *       anota en la hoja "Métricas". Menú IKIGAI → Actualizar resumen de
 *       métricas arma la hoja "Resumen de métricas" para leerlas.
 *
 * Lo que se publica es la foto, no la planilla en vivo: se puede editar con
 * calma y nada cambia en el sitio hasta apretar "Publicar cambios".
 */

var CONFIG = {
  SITIO: 'https://mercadito.ikigaiwoman.cl',
  REPO: 'Martinviald/ikigai-mercadito',
  WORKFLOW: 'publicar.yml',
  HOJA: 'Emprendimientos',
  HOJA_FOTO: '_publicado',
  HOJA_REGISTRO: 'Registro',
  HOJA_INSTRUCCIONES: 'Instrucciones',
  HOJA_CLUB: 'Comunidad IKIGAI',
  HOJA_METRICAS: 'Métricas',
  HOJA_RESUMEN: 'Resumen de métricas',
  ALFABETO: 'abcdefghjkmnpqrstuvwxyz23456789',
  LARGO_CODIGO: 6,
  MAX_LOGO_BYTES: 8 * 1024 * 1024,
};

var ESTADOS = { PUBLICADO: 'Publicado', BORRADOR: 'Borrador', BAJA: 'Dado de baja' };

// clave → título de la columna. El script busca las columnas por su título,
// así que se pueden reordenar, pero no renombrar.
var COLUMNAS = [
  { clave: 'codigo', titulo: 'Código', ancho: 80, auto: true, nota: 'Lo pone el script al publicar. Es lo que lleva el QR: no lo cambies nunca.' },
  { clave: 'estado', titulo: 'Estado', ancho: 115, nota: 'Publicado: se ve en el sitio. Borrador: no se ve. Dado de baja: su QR muestra "no disponible".' },
  { clave: 'nombre', titulo: 'Nombre del emprendimiento', ancho: 210 },
  { clave: 'rubro', titulo: 'Rubro', ancho: 170, nota: 'Una frase corta: "Cerámica hecha a mano", "Cosmética natural".' },
  { clave: 'mision', titulo: 'Misión', ancho: 320, nota: 'Dos o tres líneas sobre qué hace y por qué. Se muestra bajo el nombre.' },
  { clave: 'logo', titulo: 'Logo', ancho: 200, nota: 'Sube el logo a la carpeta "Mercadito IKIGAI — logos" de Drive y pega aquí su enlace (clic derecho → Compartir → Copiar enlace). También sirve un enlace directo a una imagen.' },
  { clave: 'color', titulo: 'Color de marca', ancho: 110, nota: 'Opcional. Un código como #C4704F. Si lo dejas vacío, se toma del logo.' },
  { clave: 'whatsapp', titulo: 'WhatsApp', ancho: 140, texto: true, nota: 'Celular con o sin +56: +56 9 1234 5678.' },
  { clave: 'instagram', titulo: 'Instagram', ancho: 150, nota: 'El usuario (@usuaria) o el enlace al perfil.' },
  { clave: 'web', titulo: 'Sitio web', ancho: 170 },
  { clave: 'titular', titulo: 'Titular de la cuenta', ancho: 200 },
  { clave: 'rut', titulo: 'RUT del titular', ancho: 120, texto: true, nota: 'Con o sin puntos: 12.345.678-5. Se revisa el dígito verificador.' },
  { clave: 'banco', titulo: 'Banco', ancho: 140 },
  { clave: 'tipo_cuenta', titulo: 'Tipo de cuenta', ancho: 140 },
  { clave: 'numero_cuenta', titulo: 'Número de cuenta', ancho: 150, texto: true, nota: 'Tal como lo entrega el banco. Se respetan los ceros del comienzo.' },
  { clave: 'correo_transferencia', titulo: 'Correo para transferencias', ancho: 210 },
  { clave: 'enlace', titulo: 'Ficha en el sitio', ancho: 150, auto: true, nota: 'Lo pone el script. Es la dirección a la que lleva el QR.' },
  { clave: 'tarjeta', titulo: 'Tarjeta QR', ancho: 120, auto: true, nota: 'Lo pone el script. Abre la tarjeta lista para imprimir (se activa unos minutos después de publicar por primera vez).' },
  { clave: 'revision', titulo: 'Revisión', ancho: 280, auto: true, nota: 'Lo escribe el script al publicar: si hay algo que corregir, aparece aquí.' },
  { clave: 'notas', titulo: 'Notas internas', ancho: 220, nota: 'Solo para ustedes. Nunca se publica.' },
];

var PUBLICAS = ['codigo', 'nombre', 'rubro', 'mision', 'color', 'whatsapp', 'instagram', 'web', 'titular', 'rut', 'banco', 'tipo_cuenta', 'numero_cuenta', 'correo_transferencia'];

var BANCOS = [
  'BancoEstado', 'Banco de Chile', 'Banco Santander', 'Banco BCI', 'Scotiabank', 'Banco Itaú', 'Banco Security',
  'Banco Falabella', 'Banco Ripley', 'Banco BICE', 'Banco Consorcio', 'Banco Internacional', 'Coopeuch',
  'Tenpo', 'Mercado Pago', 'MACH', 'Tapp Caja Los Andes', 'Copec Pay', 'Prepago Los Héroes', 'Global66',
];
var TIPOS_CUENTA = ['Cuenta corriente', 'Cuenta vista', 'Cuenta RUT', 'Cuenta de ahorro'];

var COLOR = { ok: '#e3efd9', error: '#f8d9d6', pendiente: '#f4ecd2', auto: '#f1f1ec', cabecera: '#546038' };

// =========================================================================
// Menú
// =========================================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('IKIGAI')
    .addItem('Publicar cambios', 'publicar')
    .addItem('Revisar sin publicar', 'revisar')
    .addSeparator()
    .addItem('Abrir el sitio', 'abrirSitio')
    .addSeparator()
    .addItem('Formulario para emprendedoras', 'crearFormulario')
    .addItem('Traer respuestas del formulario', 'traerRespuestas')
    .addSeparator()
    .addItem('Actualizar resumen de métricas', 'actualizarResumenMetricas')
    .addSeparator()
    .addItem('Configurar planilla', 'configurar')
    .addItem('Conectar publicación inmediata (GitHub)', 'conectarGithub')
    .addToUi();
}

/** Marca la fila como "cambios sin publicar" cuando alguien la edita. */
function onEdit(e) {
  try {
    var hoja = e.range.getSheet();
    if (hoja.getName() !== CONFIG.HOJA || e.range.getRow() < 2) return;
    var cols = mapaColumnas(hoja);
    var colRev = cols.revision;
    if (!colRev) return;
    var autos = COLUMNAS.filter(function (c) { return c.auto; }).map(function (c) { return cols[c.clave]; });
    if (autos.indexOf(e.range.getColumn()) !== -1 && e.range.getNumColumns() === 1) return;
    var filas = e.range.getNumRows();
    hoja.getRange(e.range.getRow(), colRev, filas, 1)
      .setValue('✎ Cambios sin publicar')
      .setBackground(COLOR.pendiente);
  } catch (err) {
    // onEdit no debe molestar nunca a quien está escribiendo.
  }
}

function abrirSitio() {
  var html = HtmlService.createHtmlOutput(
    '<p style="font-family:sans-serif">Abriendo… si no se abre, <a href="' + CONFIG.SITIO + '" target="_blank">haz clic aquí</a>.</p>' +
    '<script>window.open(' + JSON.stringify(CONFIG.SITIO) + ');google.script.host.close();</script>'
  ).setWidth(320).setHeight(80);
  SpreadsheetApp.getUi().showModalDialog(html, 'Mercadito IKIGAI');
}

// =========================================================================
// Publicar
// =========================================================================

function revisar() {
  var r = prepararPublicacion_({ soloRevisar: true });
  var ui = SpreadsheetApp.getUi();
  if (r.errores.length) {
    ui.alert('Hay ' + r.errores.length + ' cosa(s) que corregir', r.errores.slice(0, 15).join('\n') + '\n\nEstán marcadas en rojo en la columna "Revisión".', ui.ButtonSet.OK);
  } else {
    ui.alert('Todo en orden', r.publicados.length + ' emprendimiento(s) listos para publicar. Usa IKIGAI → Publicar cambios.', ui.ButtonSet.OK);
  }
}

function publicar() {
  var ui = SpreadsheetApp.getUi();
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) {
    ui.alert('Alguien más está publicando en este momento. Vuelve a intentarlo en un minuto.');
    return;
  }
  try {
    var r = prepararPublicacion_({ soloRevisar: false });
    if (r.errores.length) {
      ui.alert(
        'No se publicó nada',
        'Hay ' + r.errores.length + ' cosa(s) que corregir antes de publicar:\n\n' + r.errores.slice(0, 15).join('\n') +
          (r.errores.length > 15 ? '\n…y ' + (r.errores.length - 15) + ' más.' : '') +
          '\n\nEstán marcadas en rojo en la columna "Revisión". El sitio sigue igual que antes.',
        ui.ButtonSet.OK
      );
      return;
    }

    var anterior = leerFoto_();
    var historicos = {};
    (anterior.historicos || []).forEach(function (c) { historicos[c] = true; });
    r.publicados.forEach(function (p) { historicos[p.codigo] = true; });
    r.reservados.forEach(function (c) { historicos[c] = true; });
    var publicadosSet = {};
    r.publicados.forEach(function (p) { publicadosSet[p.codigo] = true; });

    var foto = {
      version: new Date().toISOString(),
      publicado_en: new Date().toISOString(),
      publicado_por: correoActivo_(),
      emprendimientos: r.publicados,
      no_disponibles: Object.keys(historicos).filter(function (c) { return !publicadosSet[c]; }).sort(),
      historicos: Object.keys(historicos).sort(),
    };
    guardarFoto_(foto);

    var aviso = avisarGithub_();
    registrar_(r.publicados.length, foto.no_disponibles.length, aviso.ok ? 'GitHub avisado' : aviso.mensaje);

    ui.alert(
      'Publicado',
      r.publicados.length + ' emprendimiento(s) publicados.\n\n' +
        (aviso.ok
          ? 'El sitio se actualiza en 1 o 2 minutos.'
          : 'El sitio se actualiza solo en los próximos 10 a 15 minutos.') +
        '\n\n' + CONFIG.SITIO,
      ui.ButtonSet.OK
    );
  } finally {
    lock.releaseLock();
  }
}

/**
 * Asigna códigos, escribe enlaces y revisa cada fila. Devuelve los
 * emprendimientos publicables y la lista de errores.
 */
function prepararPublicacion_(opciones) {
  var hoja = hojaPrincipal_();
  var cols = mapaColumnas(hoja);
  var faltan = COLUMNAS.filter(function (c) { return !cols[c.clave]; }).map(function (c) { return c.titulo; });
  if (faltan.length) {
    throw new Error('Faltan columnas en la hoja "' + CONFIG.HOJA + '": ' + faltan.join(', ') + '. Usa IKIGAI → Configurar planilla.');
  }
  var ultima = hoja.getLastRow();
  var resultado = { publicados: [], errores: [], reservados: [] };
  if (ultima < 2) return resultado;

  var rango = hoja.getRange(2, 1, ultima - 1, hoja.getLastColumn());
  var valores = rango.getDisplayValues();
  var foto = leerFoto_();
  var usados = {};
  (foto.historicos || []).forEach(function (c) { usados[c] = true; });
  valores.forEach(function (fila) {
    var c = String(fila[cols.codigo - 1]).trim().toLowerCase();
    if (c) usados[c] = true;
  });

  var vistos = {};
  var revisiones = [];
  var fondos = [];
  var codigosNuevos = [];
  var enlaces = [];
  var tarjetas = [];

  valores.forEach(function (fila, i) {
    var o = {};
    COLUMNAS.forEach(function (c) { o[c.clave] = String(fila[cols[c.clave] - 1] || '').trim(); });
    var vacia = !o.nombre && !o.estado && !o.titular && !o.rut;
    var codigo = o.codigo.toLowerCase();

    // Código: se asigna apenas la fila tiene nombre, aunque sea borrador, para
    // poder imprimir el QR antes de publicar.
    if (!vacia && o.nombre && !codigo && !opciones.soloRevisar) {
      codigo = nuevoCodigo_(usados);
      usados[codigo] = true;
    }
    var estado = normEstado_(o.estado);
    var publicado = estado === ESTADOS.PUBLICADO;
    codigosNuevos.push([codigo || o.codigo]);
    enlaces.push([codigo ? CONFIG.SITIO + '/e/' + codigo : '']);
    // Enlace como texto enriquecido y no como fórmula: HYPERLINK cambia de
    // separador según el idioma de la planilla. La tarjeta solo existe en el
    // sitio para lo publicado.
    tarjetas.push([
      codigo && publicado
        ? SpreadsheetApp.newRichTextValue().setText('Ver tarjeta').setLinkUrl(CONFIG.SITIO + '/qr/' + codigo).build()
        : SpreadsheetApp.newRichTextValue().setText(codigo ? 'Al publicar' : '').build(),
    ]);

    if (vacia) {
      revisiones.push(['']);
      fondos.push([null]);
      return;
    }

    // Un código repetido es un problema aunque la fila esté en borrador: dos
    // emprendimientos terminarían compartiendo el mismo QR.
    var repetido = codigo && vistos[codigo];
    if (codigo) vistos[codigo] = true;

    if (!publicado) {
      // Su código ya existe (y quizás su QR ya está impreso): que responda con
      // "no disponible" y nunca con un 404.
      if (codigo && codigoValido_(codigo) && !repetido) resultado.reservados.push(codigo);
      if (repetido) {
        revisiones.push(['✗ el código ' + codigo + ' está repetido en otra fila: deja el código solo en la fila original']);
        fondos.push([COLOR.error]);
        resultado.errores.push('Fila ' + (i + 2) + ' (' + (o.nombre || 'sin nombre') + '): el código ' + codigo + ' está repetido en otra fila');
        return;
      }
      revisiones.push([estado === ESTADOS.BAJA ? 'Dado de baja: su QR muestra "no disponible"' : 'Borrador: no se publica']);
      fondos.push([COLOR.auto]);
      return;
    }

    o.codigo = codigo;
    var errs = validar_(o);
    if (codigo && !codigoValido_(codigo)) errs.push('el código "' + o.codigo + '" no es válido: si lo editaste a mano, vuelve a poner el original (o bórralo para que se asigne uno nuevo, pero su QR impreso deja de servir)');
    if (repetido) errs.push('el código ' + codigo + ' está repetido en otra fila');

    if (errs.length) {
      revisiones.push(['✗ ' + errs.join(' · ')]);
      fondos.push([COLOR.error]);
      errs.forEach(function (m) { resultado.errores.push('Fila ' + (i + 2) + ' (' + (o.nombre || 'sin nombre') + '): ' + m); });
      return;
    }

    var p = {};
    PUBLICAS.forEach(function (k) { p[k] = o[k]; });
    p.codigo = codigo;
    p.logo = origenLogo_(o.logo);
    resultado.publicados.push(p);
    revisiones.push([opciones.soloRevisar ? '✓ Lista para publicar' : '✓ Publicado ' + fechaCorta_(new Date())]);
    fondos.push([COLOR.ok]);
  });

  var n = valores.length;
  if (!opciones.soloRevisar) {
    // Texto plano: un código como "22e222" o "234567" no debe volverse número.
    hoja.getRange(2, cols.codigo, n, 1).setNumberFormat('@').setValues(codigosNuevos);
    hoja.getRange(2, cols.enlace, n, 1).setValues(enlaces);
    hoja.getRange(2, cols.tarjeta, n, 1).setRichTextValues(tarjetas);
  }
  hoja.getRange(2, cols.revision, n, 1).setValues(revisiones).setBackgrounds(fondos);
  SpreadsheetApp.flush();
  return resultado;
}

/** "publicado", " Publicado " → "Publicado". Lo que no se reconoce queda en borrador. */
function normEstado_(s) {
  var t = String(s || '').trim().toLowerCase();
  if (t === 'publicado') return ESTADOS.PUBLICADO;
  if (t === 'dado de baja' || t === 'baja') return ESTADOS.BAJA;
  return ESTADOS.BORRADOR;
}

function nuevoCodigo_(usados) {
  for (var intento = 0; intento < 1000; intento++) {
    var c = '';
    for (var i = 0; i < CONFIG.LARGO_CODIGO; i++) {
      c += CONFIG.ALFABETO.charAt(Math.floor(Math.random() * CONFIG.ALFABETO.length));
    }
    if (!usados[c]) return c;
  }
  throw new Error('No se pudo generar un código nuevo.');
}

function codigoValido_(c) {
  if (c.length !== CONFIG.LARGO_CODIGO) return false;
  for (var i = 0; i < c.length; i++) {
    if (CONFIG.ALFABETO.indexOf(c.charAt(i)) === -1) return false;
  }
  return true;
}

function fechaCorta_(d) {
  return Utilities.formatDate(d, 'America/Santiago', 'dd-MM-yyyy HH:mm');
}

// =========================================================================
// Validación (la misma de src/datos.mjs: si cambias una, cambia la otra)
// =========================================================================

function validar_(o) {
  var e = [];
  if (!o.nombre) e.push('falta el nombre');
  if (o.whatsapp && !normWhatsapp_(o.whatsapp)) e.push('el WhatsApp no parece un celular (ej: +56 9 1234 5678)');
  if (o.instagram && !normInstagram_(o.instagram)) e.push('el Instagram no es un usuario válido');
  if (o.web && !normWeb_(o.web)) e.push('la web no es una dirección válida');
  if (o.color && !/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(o.color)) e.push('el color debe ser un código como #546038');

  var t = [o.titular, o.rut, o.banco, o.tipo_cuenta, o.numero_cuenta, o.correo_transferencia];
  if (t.some(function (x) { return x; })) {
    var faltan = [];
    if (!o.titular) faltan.push('titular');
    if (!o.rut) faltan.push('RUT');
    if (!o.banco) faltan.push('banco');
    if (!o.tipo_cuenta) faltan.push('tipo de cuenta');
    if (!o.numero_cuenta) faltan.push('número de cuenta');
    if (faltan.length) e.push('datos de transferencia incompletos, falta: ' + faltan.join(', '));
    if (o.rut && !rutValido_(o.rut)) e.push('el RUT no es válido (revisa el dígito verificador)');
    if (o.tipo_cuenta && !normTipoCuenta_(o.tipo_cuenta)) e.push('el tipo de cuenta no se reconoce');
    if (o.numero_cuenta) {
      var d = o.numero_cuenta.replace(/[^0-9]/g, '');
      if (d.length < 4 || d.length > 20) e.push('el número de cuenta no es válido');
    }
    if (o.correo_transferencia && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(o.correo_transferencia)) e.push('el correo no es válido');
  }
  if (o.logo) {
    var err = revisarLogo_(o.logo);
    if (err) e.push(err);
  }
  return e;
}

function rutValido_(s) {
  var t = String(s).toUpperCase().replace(/[^0-9K]/g, '');
  if (t.length < 2) return false;
  var cuerpo = t.slice(0, -1).replace(/^0+/, '');
  var dv = t.slice(-1);
  if (!/^\d{6,8}$/.test(cuerpo)) return false;
  var suma = 0, mul = 2;
  for (var i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo.charAt(i)) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  var r = 11 - (suma % 11);
  var esperado = r === 11 ? '0' : r === 10 ? 'K' : String(r);
  return esperado === dv;
}

function normWhatsapp_(s) {
  var crudo = String(s).trim();
  var d = crudo.replace(/\D/g, '');
  if (/^9\d{8}$/.test(d)) return '56' + d;
  if (/^569\d{8}$/.test(d)) return d;
  // Un número chileno que no es celular (un fijo, +56 2 ...) no tiene WhatsApp.
  if (/^56/.test(d)) return null;
  if (/^\+/.test(crudo) && d.length >= 10 && d.length <= 15) return d;
  return null;
}

// Primeras partes de una URL de Instagram que no son un perfil: si pegan el
// enlace a una publicación o a una historia, no se adivina el usuario.
var IG_RESERVADAS = ['p', 'reel', 'reels', 'stories', 'explore', '_u', 'tv', 'accounts', 'direct'];

function normInstagram_(s) {
  var t = String(s).trim();
  var m = t.match(/instagram\.com\/([^/?#\s]+)/i);
  if (m) {
    if (IG_RESERVADAS.indexOf(m[1].toLowerCase()) !== -1) return null;
    t = m[1];
  }
  t = t.replace(/^@/, '').replace(/\/$/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(t) || /^\.|\.$|\.\./.test(t)) return null;
  return t;
}

function normWeb_(s) {
  var t = String(s).trim();
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  if (/\s/.test(t)) return null;
  // Solo se revisa el dominio: letras (con tildes), números y guiones,
  // separados por puntos, y un puerto opcional. Misma regla que en el build.
  var host = t.replace(/^https?:\/\//i, '').split(/[\/?#]/)[0].replace(/:\d{1,5}$/, '');
  return /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u.test(host) ? t : null;
}

function normTipoCuenta_(s) {
  var t = String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/corriente|cte/.test(t)) return 'Cuenta corriente';
  if (/rut/.test(t)) return 'Cuenta RUT';
  if (/vista|chequera/.test(t)) return 'Cuenta vista';
  if (/ahorro/.test(t)) return 'Cuenta de ahorro';
  return null;
}

// =========================================================================
// Logos
// =========================================================================

function idDrive_(s) {
  var m = String(s).match(/\/d\/([A-Za-z0-9_-]{20,})/) || String(s).match(/[?&]id=([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : null;
}

function origenLogo_(s) {
  if (!s) return null;
  var id = idDrive_(s);
  if (id) return { tipo: 'drive', id: id };
  return { tipo: 'url', url: String(s).trim() };
}

function revisarLogo_(s) {
  var id = idDrive_(s);
  if (id) {
    try {
      var f = DriveApp.getFileById(id);
      if (!/^image\//.test(f.getMimeType())) return 'el logo de Drive no es una imagen (' + f.getMimeType() + ')';
      if (f.getSize() > CONFIG.MAX_LOGO_BYTES) return 'el logo pesa más de 8 MB';
      return null;
    } catch (err) {
      return 'no se puede abrir el logo de Drive: revisa que el enlace sea correcto y que el archivo esté en tu Drive o compartido contigo';
    }
  }
  if (/^https?:\/\/\S+$/i.test(String(s).trim())) return null;
  return 'el logo debe ser un enlace de Drive o una dirección web que empiece con https://';
}

// =========================================================================
// Foto de lo publicado
// =========================================================================

var TROZO = 40000;

function leerFoto_() {
  var hoja = libro_().getSheetByName(CONFIG.HOJA_FOTO);
  if (!hoja || hoja.getLastRow() < 1) return { emprendimientos: [], no_disponibles: [], historicos: [] };
  var texto = hoja.getRange(1, 1, hoja.getLastRow(), 1).getValues().map(function (f) { return f[0]; }).join('');
  if (!texto) return { emprendimientos: [], no_disponibles: [], historicos: [] };
  return JSON.parse(texto);
}

function guardarFoto_(foto) {
  var libro = libro_();
  var hoja = libro.getSheetByName(CONFIG.HOJA_FOTO) || crearHojaFoto_(libro);
  // Solo ASCII: así un corte entre trozos nunca parte un emoji en dos, y un
  // trozo nunca empieza con ' = + - @ (Sheets se come el apóstrofo inicial).
  var texto = JSON.stringify(foto).replace(/[^\x20-\x7e]|['=+\-@]/g, function (ch) {
    return '\\u' + ('000' + ch.charCodeAt(0).toString(16)).slice(-4);
  });
  var trozos = [];
  for (var i = 0; i < texto.length; i += TROZO) trozos.push([texto.slice(i, i + TROZO)]);
  // Primero se escribe y después se limpia lo que sobra: si algo falla a mitad
  // de camino, nunca queda la foto vacía (y con ella la lista de códigos).
  // Texto plano: así Sheets no interpreta el JSON como fórmula o número.
  hoja.getRange(1, 1, trozos.length, 1).setNumberFormat('@').setValues(trozos);
  var sobra = hoja.getLastRow() - trozos.length;
  if (sobra > 0) hoja.getRange(trozos.length + 1, 1, sobra, 1).clearContent();
  SpreadsheetApp.flush();
}

function crearHojaFoto_(libro) {
  var hoja = libro.insertSheet(CONFIG.HOJA_FOTO);
  hoja.getRange('B1').setValue('Hoja técnica: guarda lo último publicado. No la edites.');
  hoja.hideSheet();
  hoja.protect().setDescription('Lo último publicado (lo escribe el script)').setWarningOnly(true);
  return hoja;
}

// =========================================================================
// Endpoint para el build
// =========================================================================

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    var foto = leerFoto_();
    if (p.accion === 'version') return json_({ version: foto.version || null });
    if (p.logo) return json_(logoDe_(foto, String(p.logo).toLowerCase()));
    return json_({
      version: foto.version || null,
      publicado_en: foto.publicado_en || null,
      emprendimientos: foto.emprendimientos || [],
      no_disponibles: foto.no_disponibles || [],
    });
  } catch (err) {
    return json_({ error: String(err && err.message || err) });
  }
}

function logoDe_(foto, codigo) {
  var emp = (foto.emprendimientos || []).filter(function (x) { return x.codigo === codigo; })[0];
  if (!emp || !emp.logo || emp.logo.tipo !== 'drive') return { error: 'sin logo en Drive para ' + codigo };
  var blob = DriveApp.getFileById(emp.logo.id).getBlob();
  if (!/^image\//.test(blob.getContentType())) return { error: 'el archivo no es una imagen' };
  if (blob.getBytes().length > CONFIG.MAX_LOGO_BYTES) return { error: 'la imagen pesa más de 8 MB' };
  return { mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

// =========================================================================
// Comunidad IKIGAI: inscripciones desde el sitio
// =========================================================================

// Columnas de la hoja "Comunidad IKIGAI". El script las lee por posición: no las
// reordenes. "Baja" la llena IKIGAI a mano (con la fecha) cuando alguien pide
// no recibir más correos.
var COLUMNAS_CLUB = ['Fecha', 'Correo', 'Nombre', 'Origen', 'Consentimiento', 'Baja'];
var MAX_CLUB = { correo: 254, nombre: 80, origen: 60, consentimiento: 400 };

/**
 * El sitio manda JSON como text/plain (así el navegador no hace la consulta
 * previa de CORS). Sin JavaScript, el formulario llega como campos normales:
 * se aceptan las dos formas. Siempre responde JSON, nunca HTML.
 *
 *   { ok: true }               inscrita
 *   { ok: true, ya: true }     ese correo ya estaba inscrito
 *   { ok: false, error: 'correo' | 'consentimiento' | 'accion' | 'ocupado' | 'interno' }
 *
 * Con accion "medir" responde lo que devuelve medir_ (más abajo).
 */
function doPost(e) {
  try {
    var datos = datosPost_(e);
    if (datos.accion === 'medir') return json_(medir_(datos));
    if (datos.accion !== 'suscribir') return json_({ ok: false, error: 'accion' });
    return json_(suscribir_(datos));
  } catch (err) {
    // El detalle queda en los registros del script, no en la respuesta pública.
    console.error('doPost: ' + (err && err.stack || err));
    return json_({ ok: false, error: 'interno' });
  }
}

function datosPost_(e) {
  var contenido = e && e.postData && e.postData.contents;
  if (contenido && /^\s*\{/.test(contenido)) {
    try {
      var o = JSON.parse(contenido);
      if (o && typeof o === 'object') return o;
    } catch (err) {
      // No era JSON: se sigue con los parámetros del formulario.
    }
  }
  var p = (e && e.parameter) || {};
  var o2 = {};
  Object.keys(p).forEach(function (k) { o2[k] = p[k]; });
  if (!o2.accion && o2.correo) o2.accion = 'suscribir';
  if (o2.acepto && !o2.consentimiento) o2.consentimiento = 'Acepto recibir correos de IKIGAI con descuentos, novedades y concursos. Puedo darme de baja cuando quiera.';
  return o2;
}

function textoClub_(v, max) {
  return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Lo mismo que valida el sitio (estaticos/club.js). */
function correoClubValido_(c) {
  return c.length <= MAX_CLUB.correo && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c);
}

/** Un texto que empieza con = + - @ sería una fórmula en Sheets: se escapa. */
function celdaSegura_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function suscribir_(d) {
  // Trampa para robots: un campo oculto que una persona nunca llena. Se
  // responde "ok" para que el robot no aprenda nada, pero no se guarda.
  if (textoClub_(d.sitio_web, 200)) return { ok: true };

  var correo = textoClub_(d.correo, 400).toLowerCase();
  if (!correoClubValido_(correo)) return { ok: false, error: 'correo' };
  var consentimiento = textoClub_(d.consentimiento, MAX_CLUB.consentimiento);
  if (!consentimiento) return { ok: false, error: 'consentimiento' };
  var nombre = textoClub_(d.nombre, MAX_CLUB.nombre);
  var origen = textoClub_(d.origen, MAX_CLUB.origen) || 'sitio';

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'ocupado' };
  try {
    var hoja = hojaClub_();
    var n = hoja.getLastRow() - 1;
    if (n > 0) {
      var filas = hoja.getRange(2, 2, n, COLUMNAS_CLUB.length - 1).getValues();
      for (var i = 0; i < filas.length; i++) {
        if (String(filas[i][0]).trim().toLowerCase() !== correo) continue;
        var fila = i + 2;
        // Se había dado de baja y vuelve a inscribirse: se anota el nuevo
        // consentimiento y se borra la baja.
        if (String(filas[i][4]).trim()) {
          hoja.getRange(fila, 1).setValue(new Date());
          hoja.getRange(fila, 5, 1, 2).setValues([[celdaSegura_(consentimiento), '']]);
          return { ok: true, reactivada: true };
        }
        return { ok: true, ya: true };
      }
    }
    hoja.appendRow([new Date(), celdaSegura_(correo), celdaSegura_(nombre), celdaSegura_(origen), celdaSegura_(consentimiento), '']);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function hojaClub_() {
  var libro = libro_();
  return libro.getSheetByName(CONFIG.HOJA_CLUB) || configurarClub_(libro);
}

/** Crea o arregla la hoja "Comunidad IKIGAI". Se puede correr más de una vez. */
function configurarClub_(libro) {
  var hoja = libro.getSheetByName(CONFIG.HOJA_CLUB) || libro.insertSheet(CONFIG.HOJA_CLUB);
  if (hoja.getLastRow() === 0) hoja.getRange(1, 1, 1, COLUMNAS_CLUB.length).setValues([COLUMNAS_CLUB]);
  hoja.getRange(1, 1, 1, COLUMNAS_CLUB.length)
    .setBackground(COLOR.cabecera).setFontWeight('bold').setFontColor('#ffffff').setVerticalAlignment('middle');
  hoja.setFrozenRows(1);
  hoja.setColumnWidth(1, 140);
  hoja.setColumnWidth(2, 240);
  hoja.setColumnWidth(3, 160);
  hoja.setColumnWidth(4, 120);
  hoja.setColumnWidth(5, 420);
  hoja.setColumnWidth(6, 120);
  hoja.getRange('A2:A').setNumberFormat('dd-mm-yyyy hh:mm');
  // Texto plano: un correo o un nombre nunca se convierte en número o fórmula.
  hoja.getRange('B2:E').setNumberFormat('@');
  hoja.getRange(1, 2).setNote('Se guarda en minúsculas. Un mismo correo se anota una sola vez.');
  hoja.getRange(1, 5).setNote('El texto exacto que aceptó la persona al inscribirse.');
  hoja.getRange(1, 6).setNote('Si alguien pide no recibir más correos, escribe aquí la fecha. No borres la fila: así no se vuelve a inscribir sin querer en una importación.');
  var protegida = hoja.getProtections(SpreadsheetApp.ProtectionType.SHEET).some(function (p) {
    return /^Comunidad IKIGAI/.test(p.getDescription());
  });
  if (!protegida) {
    hoja.protect().setDescription('Comunidad IKIGAI: la llena el sitio. Edita solo la columna Baja.').setWarningOnly(true);
  }
  return hoja;
}

// =========================================================================
// Métricas anónimas del sitio (estaticos/medir.js)
// =========================================================================

// Columnas de la hoja "Métricas". El script las escribe por posición: no las
// reordenes.
var COLUMNAS_METRICAS = ['Fecha', 'Sesión', 'Evento', 'Página', 'Código', 'Emprendimiento', 'Detalle', 'Origen', 'Dispositivo'];
var MAX_LOTE_METRICAS = 20;
var MAX_METRICA = { sesion: 32, detalle: 20, nombre: 120 };

// Lo único que se acepta. Así nadie puede escribir texto libre en la planilla
// (ni un correo, ni una dirección) aunque la URL del script sea pública.
var EVENTOS_METRICAS = {
  vista: /^$/,
  contacto: /^(whatsapp|instagram|web)$/,
  copiar: /^(todo|rut|numero|correo)$/,
  buscar: /^\d{1,4}$/,
  ficha_desde_indice: /^$/,
  comunidad: /^(tarjeta|inscripcion|ya_inscrita)$/,
};
var PAGINAS_METRICAS = ['indice', 'ficha', 'ikigai', 'no_disponible', '404'];
var ORIGENES_METRICAS = ['directo', 'interno', 'instagram', 'whatsapp', 'google', 'otro'];
var DISPOSITIVOS_METRICAS = ['movil', 'escritorio'];
var SEGUNDOS_CACHE_NOMBRES = 300;

/**
 * Recibe un lote de hasta 20 eventos: { accion: 'medir', eventos: [...] }.
 * Los eventos que no pasan la revisión se descartan uno a uno; el resto se
 * anota en una sola escritura.
 *
 *   { ok: true, guardados: n, descartados: m }
 *   { ok: false, error: 'eventos' }   sin eventos, no es una lista o son más de 20
 *   { ok: false, error: 'evento' }    ninguno era válido
 */
function medir_(d) {
  var lista = d && d.eventos;
  if (!Array.isArray(lista) || !lista.length || lista.length > MAX_LOTE_METRICAS) return { ok: false, error: 'eventos' };
  var filas = [];
  var ahora = new Date();
  var nombres = null;
  for (var i = 0; i < lista.length; i++) {
    var ev = limpiarEvento_(lista[i]);
    if (!ev) continue;
    if (ev.codigo && !nombres) nombres = nombresPublicados_();
    filas.push([
      ahora, ev.sesion, ev.evento, ev.pagina, ev.codigo,
      ev.codigo ? celdaSegura_(textoClub_(nombres[ev.codigo] || '', MAX_METRICA.nombre)) : '',
      ev.detalle, ev.origen, ev.dispositivo,
    ]);
  }
  if (!filas.length) return { ok: false, error: 'evento' };
  anotarMetricas_(filas);
  return { ok: true, guardados: filas.length, descartados: lista.length - filas.length };
}

/** Un evento revisado y recortado, o null si algo no calza. */
function limpiarEvento_(x) {
  if (!x || typeof x !== 'object') return null;
  var t = function (v, max) { return textoClub_(v, max).toLowerCase(); };
  var ev = {
    evento: t(x.evento, 30),
    pagina: t(x.pagina, 20),
    codigo: t(x.codigo, 10),
    detalle: t(x.detalle, MAX_METRICA.detalle),
    origen: t(x.origen, 20),
    sesion: t(x.sesion, MAX_METRICA.sesion + 1),
    dispositivo: t(x.dispositivo, 20),
  };
  if (!EVENTOS_METRICAS.hasOwnProperty(ev.evento) || !EVENTOS_METRICAS[ev.evento].test(ev.detalle)) return null;
  if (PAGINAS_METRICAS.indexOf(ev.pagina) === -1) return null;
  if (ev.codigo && ev.codigo !== 'ikigai' && !codigoValido_(ev.codigo)) return null;
  if (!/^[a-z0-9]{8,32}$/.test(ev.sesion)) return null;
  if (ev.evento === 'vista' ? ORIGENES_METRICAS.indexOf(ev.origen) === -1 : ev.origen) return null;
  if (DISPOSITIVOS_METRICAS.indexOf(ev.dispositivo) === -1) ev.dispositivo = '';
  return ev;
}

/**
 * { código: nombre } de lo publicado. Se guarda unos minutos en CacheService:
 * leer la foto en cada visita sería lo más lento de todo.
 */
function nombresPublicados_() {
  var cache = null;
  try {
    cache = CacheService.getScriptCache();
    var guardado = cache.get('nombres_metricas');
    if (guardado) return JSON.parse(guardado);
  } catch (err) {
    // Sin caché se lee la foto, nada más.
  }
  var nombres = { ikigai: 'IKIGAI Women' };
  try {
    (leerFoto_().emprendimientos || []).forEach(function (x) { nombres[x.codigo] = x.nombre; });
  } catch (err) {
    // Sin foto legible se anota el código sin nombre: el resumen lo completa.
  }
  try {
    if (cache) cache.put('nombres_metricas', JSON.stringify(nombres), SEGUNDOS_CACHE_NOMBRES);
  } catch (err) {
    // idem
  }
  return nombres;
}

/**
 * Escribe las filas al final de la hoja en un solo setValues.
 *
 * "Buscar la última fila y escribir debajo" no es atómico: dos visitas al
 * mismo tiempo podrían escribir en la misma fila y pisarse. Por eso va dentro
 * de un candado del script, corto (espera hasta 5 s y lo suelta apenas
 * escribe). No es el candado del documento: publicar lo toma hasta 20 s y las
 * visitas no deben esperar eso. Si el candado está ocupado, se usa appendRow,
 * que Google garantiza atómico, fila por fila: más lento, pero no se pierde nada.
 */
function anotarMetricas_(filas) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    var h = hojaMetricas_();
    filas.forEach(function (f) { h.appendRow(f); });
    return;
  }
  try {
    var hoja = hojaMetricas_();
    hoja.getRange(hoja.getLastRow() + 1, 1, filas.length, COLUMNAS_METRICAS.length).setValues(filas);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function hojaMetricas_() {
  var libro = libro_();
  return libro.getSheetByName(CONFIG.HOJA_METRICAS) || configurarMetricas_(libro);
}

/** Crea o arregla la hoja "Métricas". Se puede correr más de una vez. */
function configurarMetricas_(libro) {
  var hoja = libro.getSheetByName(CONFIG.HOJA_METRICAS) || libro.insertSheet(CONFIG.HOJA_METRICAS);
  if (hoja.getLastRow() === 0) hoja.getRange(1, 1, 1, COLUMNAS_METRICAS.length).setValues([COLUMNAS_METRICAS]);
  hoja.getRange(1, 1, 1, COLUMNAS_METRICAS.length)
    .setBackground(COLOR.cabecera).setFontWeight('bold').setFontColor('#ffffff').setVerticalAlignment('middle');
  hoja.setFrozenRows(1);
  hoja.setColumnWidth(1, 140);
  hoja.setColumnWidth(6, 200);
  hoja.getRange('A2:A').setNumberFormat('dd-mm-yyyy hh:mm:ss');
  // Texto plano: un código como "234567" no debe volverse número.
  hoja.getRange('B2:I').setNumberFormat('@');
  hoja.getRange(1, 2).setNote('Un número al azar por pestaña del navegador. No identifica a nadie y no sirve para seguir a una persona.');
  hoja.getRange(1, 8).setNote('De dónde llegó la visita, solo como categoría: directo (casi siempre, un QR), interno, instagram, whatsapp, google u otro.');
  var protegida = hoja.getProtections(SpreadsheetApp.ProtectionType.SHEET).some(function (p) {
    return /^Métricas/.test(p.getDescription());
  });
  if (!protegida) {
    hoja.protect().setDescription('Métricas: la llena el sitio. No la edites; usa IKIGAI → Actualizar resumen de métricas.').setWarningOnly(true);
  }
  return hoja;
}

/** Menú IKIGAI → Actualizar resumen de métricas. */
function actualizarResumenMetricas() {
  var libro = libro_();
  var origen = libro.getSheetByName(CONFIG.HOJA_METRICAS);
  var n = origen ? origen.getLastRow() - 1 : 0;
  var filas = n > 0 ? origen.getRange(2, 1, n, COLUMNAS_METRICAS.length).getValues() : [];
  var r = resumirMetricas_(filas, nombresPublicados_());
  var tabla = tablaResumen_(r);

  var hoja = libro.getSheetByName(CONFIG.HOJA_RESUMEN) || libro.insertSheet(CONFIG.HOJA_RESUMEN);
  hoja.clear();
  hoja.getRange(1, 1, tabla.valores.length, tabla.ancho).setValues(tabla.valores);
  hoja.getRange('A1').setFontSize(16).setFontWeight('bold').setFontColor(COLOR.cabecera);
  tabla.titulos.forEach(function (f) { hoja.getRange(f, 1).setFontWeight('bold').setFontSize(12).setFontColor(COLOR.cabecera); });
  tabla.cabeceras.forEach(function (f) {
    hoja.getRange(f, 1, 1, tabla.ancho).setFontWeight('bold').setBackground(COLOR.auto);
  });
  hoja.setColumnWidth(1, 260);
  hoja.setColumnWidth(2, 200);
  libro.setActiveSheet(hoja);
  try {
    SpreadsheetApp.getUi().alert(
      'Resumen actualizado',
      r.totales.visitas + ' visita(s) y ' + r.totales.sesiones + ' sesión(es) en total. Está en la hoja "' + CONFIG.HOJA_RESUMEN + '".',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {
    // Sin interfaz (desde el editor): no hay alerta.
  }
}

/** Una visita directa a una ficha (sin página anterior) casi siempre es un QR. */
function esEscaneoQR_(evento, pagina, origen) {
  return evento === 'vista' && origen === 'directo' && (pagina === 'ficha' || pagina === 'ikigai' || pagina === 'no_disponible');
}

/**
 * Cuenta todo a partir de las filas de "Métricas". Valores simples, sin
 * fórmulas: así el resumen no se rompe si alguien ordena o borra filas.
 */
function resumirMetricas_(filas, nombres) {
  nombres = nombres || {};
  var nuevoGrupo = function () {
    return { visitas: 0, sesiones: {}, qr: 0, whatsapp: 0, instagram: 0, web: 0, copias: 0, inscripciones: 0 };
  };
  var tot = nuevoGrupo();
  tot.busquedas = 0;
  tot.desdeIndice = 0;
  tot.tarjetaComunidad = 0;
  var porCodigo = {};
  var porDia = {};

  filas.forEach(function (f) {
    var fecha = f[0], sesion = String(f[1] || ''), evento = String(f[2] || ''), pagina = String(f[3] || '');
    var codigo = String(f[4] || ''), nombre = String(f[5] || ''), detalle = String(f[6] || ''), origen = String(f[7] || '');
    if (!evento) return;
    var grupos = [tot];
    if (codigo) {
      if (!porCodigo[codigo]) { porCodigo[codigo] = nuevoGrupo(); porCodigo[codigo].nombre = ''; }
      if (nombre) porCodigo[codigo].nombre = nombre;
      grupos.push(porCodigo[codigo]);
    }
    var esFecha = fecha && typeof fecha.getTime === 'function' && !isNaN(fecha.getTime());
    if (esFecha) {
      var dia = Utilities.formatDate(fecha, 'America/Santiago', 'yyyy-MM-dd');
      if (!porDia[dia]) { porDia[dia] = nuevoGrupo(); porDia[dia].etiqueta = Utilities.formatDate(fecha, 'America/Santiago', 'dd-MM-yyyy'); }
      grupos.push(porDia[dia]);
    }
    var qr = esEscaneoQR_(evento, pagina, origen);
    grupos.forEach(function (g) {
      if (sesion) g.sesiones[sesion] = true;
      if (evento === 'vista') g.visitas++;
      if (qr) g.qr++;
      if (evento === 'contacto' && g.hasOwnProperty(detalle)) g[detalle]++;
      if (evento === 'copiar') g.copias++;
      if (evento === 'comunidad' && detalle === 'inscripcion') g.inscripciones++;
    });
    if (evento === 'buscar') tot.busquedas++;
    if (evento === 'ficha_desde_indice') tot.desdeIndice++;
    if (evento === 'comunidad' && detalle === 'tarjeta') tot.tarjetaComunidad++;
  });

  var cuenta = function (g) { return Object.keys(g.sesiones).length; };
  var emprendimientos = Object.keys(porCodigo).map(function (c) {
    var g = porCodigo[c];
    return {
      codigo: c, nombre: nombres[c] || g.nombre || '', visitas: g.visitas, sesiones: cuenta(g), qr: g.qr,
      whatsapp: g.whatsapp, instagram: g.instagram, web: g.web, copias: g.copias,
    };
  }).sort(function (a, b) { return b.visitas - a.visitas || b.sesiones - a.sesiones || (a.nombre < b.nombre ? -1 : 1); });
  var dias = Object.keys(porDia).sort().map(function (k) {
    var g = porDia[k];
    return {
      dia: g.etiqueta, visitas: g.visitas, sesiones: cuenta(g), qr: g.qr,
      contactos: g.whatsapp + g.instagram + g.web, copias: g.copias, inscripciones: g.inscripciones,
    };
  });
  return {
    totales: {
      visitas: tot.visitas, sesiones: cuenta(tot), qr: tot.qr, whatsapp: tot.whatsapp, instagram: tot.instagram,
      web: tot.web, copias: tot.copias, inscripciones: tot.inscripciones, busquedas: tot.busquedas,
      desdeIndice: tot.desdeIndice, tarjetaComunidad: tot.tarjetaComunidad,
    },
    emprendimientos: emprendimientos,
    dias: dias,
  };
}

/** El resumen como una sola matriz para un solo setValues. */
function tablaResumen_(r) {
  var ancho = 9;
  var valores = [];
  var titulos = [];
  var cabeceras = [];
  var fila = function (celdas) {
    var f = celdas.slice();
    while (f.length < ancho) f.push('');
    valores.push(f);
    return valores.length;
  };
  var t = r.totales;
  fila(['Resumen de métricas del Mercadito IKIGAI']);
  fila(['Actualizado el ' + fechaCorta_(new Date()) + '. Para ponerlo al día: IKIGAI → Actualizar resumen de métricas.']);
  fila(['']);
  titulos.push(fila(['Totales']));
  fila(['Visitas', t.visitas]);
  fila(['Sesiones únicas (pestañas del navegador)', t.sesiones]);
  fila(['Escaneos de QR (probables)', t.qr]);
  fila(['Clics en WhatsApp', t.whatsapp]);
  fila(['Clics en Instagram', t.instagram]);
  fila(['Clics en sitio web', t.web]);
  fila(['Datos de transferencia copiados', t.copias]);
  fila(['Inscripciones a la Comunidad IKIGAI', t.inscripciones]);
  fila(['Búsquedas en el índice', t.busquedas]);
  fila(['Fichas abiertas desde el índice', t.desdeIndice]);
  fila(['']);
  titulos.push(fila(['Por emprendimiento (de más a menos visitas)']));
  cabeceras.push(fila(['Emprendimiento', 'Código', 'Visitas', 'Sesiones', 'Escaneos de QR', 'WhatsApp', 'Instagram', 'Sitio web', 'Copias']));
  r.emprendimientos.forEach(function (e) {
    fila([e.nombre || '(sin nombre)', e.codigo, e.visitas, e.sesiones, e.qr, e.whatsapp, e.instagram, e.web, e.copias]);
  });
  if (!r.emprendimientos.length) fila(['Todavía no hay visitas a fichas.']);
  fila(['']);
  titulos.push(fila(['Por día']));
  cabeceras.push(fila(['Día', 'Visitas', 'Sesiones', 'Escaneos de QR', 'Contactos', 'Copias', 'Inscripciones']));
  r.dias.forEach(function (d) {
    fila([d.dia, d.visitas, d.sesiones, d.qr, d.contactos, d.copias, d.inscripciones]);
  });
  if (!r.dias.length) fila(['Todavía no hay visitas.']);
  return { valores: valores, ancho: ancho, titulos: titulos, cabeceras: cabeceras };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// =========================================================================
// GitHub: publicación inmediata
// =========================================================================

/**
 * Pide a GitHub que regenere el sitio ya. Si no hay token, no pasa nada
 * grave: el sitio revisa la planilla cada 10 minutos y se actualiza solo.
 */
function avisarGithub_() {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) return { ok: false, mensaje: 'sin token: se actualiza en la próxima revisión automática' };
  try {
    var r = UrlFetchApp.fetch('https://api.github.com/repos/' + CONFIG.REPO + '/actions/workflows/' + CONFIG.WORKFLOW + '/dispatches', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      payload: JSON.stringify({ ref: 'main' }),
      muteHttpExceptions: true,
    });
    if (r.getResponseCode() === 204) return { ok: true };
    return { ok: false, mensaje: 'GitHub respondió ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200) };
  } catch (err) {
    return { ok: false, mensaje: 'no se pudo avisar a GitHub: ' + err.message };
  }
}

function conectarGithub() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt(
    'Publicación inmediata',
    'Pega el token de GitHub (fine-grained, solo para el repo ' + CONFIG.REPO + ', permiso "Actions: Read and write").\n' +
      'Sin token, el sitio igual se actualiza solo cada 10 a 15 minutos.\n\nDeja vacío y acepta para borrar el token guardado.',
    ui.ButtonSet.OK_CANCEL
  );
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var token = r.getResponseText().trim();
  var props = PropertiesService.getScriptProperties();
  if (!token) {
    props.deleteProperty('GITHUB_TOKEN');
    ui.alert('Token borrado. El sitio se actualizará con la revisión automática.');
    return;
  }
  var prueba = UrlFetchApp.fetch('https://api.github.com/repos/' + CONFIG.REPO + '/actions/workflows/' + CONFIG.WORKFLOW, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    muteHttpExceptions: true,
  });
  if (prueba.getResponseCode() !== 200) {
    ui.alert('Ese token no sirve (GitHub respondió ' + prueba.getResponseCode() + '). No se guardó.');
    return;
  }
  props.setProperty('GITHUB_TOKEN', token);
  ui.alert('Listo. Desde ahora, "Publicar cambios" actualiza el sitio en 1 o 2 minutos.');
}

// =========================================================================
// Registro
// =========================================================================

function registrar_(publicados, noDisponibles, nota) {
  var libro = libro_();
  var hoja = libro.getSheetByName(CONFIG.HOJA_REGISTRO);
  if (!hoja) return;
  hoja.insertRowAfter(1);
  hoja.getRange(2, 1, 1, 5).setValues([[new Date(), correoActivo_(), publicados, noDisponibles, nota || '']]);
}

// =========================================================================
// Formulario para emprendedoras
// =========================================================================

// clave → título de la pregunta. Los títulos son lo que une el formulario con
// las columnas: si cambias el texto de una pregunta en el editor de Forms,
// cámbialo también aquí.
var PREGUNTAS = {
  persona: 'Tu nombre',
  nombre: 'Nombre del emprendimiento',
  rubro: 'Rubro',
  mision: 'Misión',
  logo: 'Logo',
  color: 'Color de marca',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  web: 'Sitio web',
  quiere_transferencia: '¿Quieres que tu ficha muestre datos para recibir transferencias?',
  titular: 'Titular de la cuenta',
  rut: 'RUT del titular',
  banco: 'Banco',
  tipo_cuenta: 'Tipo de cuenta',
  numero_cuenta: 'Número de cuenta',
  correo_transferencia: 'Correo para transferencias',
  autorizacion: 'Autorización',
  // En el formulario real, los datos de la cuenta se piden en una sola
  // pregunta de texto libre. Como cada persona los escribe en otro orden, no
  // se reparten solos: quedan en Notas internas para pasarlos a sus columnas.
  cuenta_libre: 'Cuenta bancaria',
};
var CAMPOS_FORMULARIO = ['nombre', 'rubro', 'mision', 'logo', 'color', 'whatsapp', 'instagram', 'web'];
var CAMPOS_TRANSFERENCIA = ['titular', 'rut', 'banco', 'tipo_cuenta', 'numero_cuenta', 'correo_transferencia'];
var HOJA_RESPUESTAS = 'Respuestas del formulario';

/** Crea el formulario la primera vez; después solo muestra sus enlaces. */
function crearFormulario() {
  var props = PropertiesService.getScriptProperties();
  var form = formulario_();
  if (!form) {
    form = construirFormulario_();
    props.setProperty('FORM_ID', form.getId());
    props.deleteProperty('FORM_ULTIMA');
    try {
      form.setDestination(FormApp.DestinationType.SPREADSHEET, libro_().getId());
      SpreadsheetApp.flush();
      // Solo la hoja de este formulario: puede quedar otra de un formulario anterior.
      libro_().getSheets().forEach(function (h) {
        var url = h.getFormUrl();
        if (url && url.indexOf(form.getId()) !== -1 && !libro_().getSheetByName(HOJA_RESPUESTAS)) h.setName(HOJA_RESPUESTAS);
      });
    } catch (err) {
      // Las respuestas igual quedan en el formulario: traerRespuestas las lee de ahí.
    }
  }
  mostrarFormulario_(form);
}

function formulario_() {
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (!id) return null;
  try {
    return FormApp.openById(id);
  } catch (err) {
    return null;
  }
}

function construirFormulario_() {
  var form = FormApp.create('Mercadito IKIGAI · Tu ficha');
  form
    .setDescription(
      'Con estos datos armamos la ficha de tu emprendimiento en ' + CONFIG.SITIO.replace('https://', '') +
      ', la que abre tu QR en el Mercadito IKIGAI.\n\n' +
      'Las preguntas con * son obligatorias; el resto puedes dejarlo vacío. Si ya enviaste el formulario y quieres cambiar algo, ' +
      'vuelve a llenarlo con el mismo nombre de emprendimiento: se actualiza tu ficha.'
    )
    .setConfirmationMessage('¡Gracias! Revisaremos tus datos y tu ficha aparecerá en ' + CONFIG.SITIO.replace('https://', '') + '.')
    .setAllowResponseEdits(true)
    .setProgressBar(true)
    .setCollectEmail(false);

  var patron = function (re, ayuda) {
    return FormApp.createTextValidation().requireTextMatchesPattern(re).setHelpText(ayuda).build();
  };
  var texto = function (clave, requerida, ayuda, validacion) {
    var it = form.addTextItem().setTitle(PREGUNTAS[clave]).setRequired(requerida);
    if (ayuda) it.setHelpText(ayuda);
    if (validacion) it.setValidation(validacion);
    return it;
  };

  // Página 1: el emprendimiento
  form.addSectionHeaderItem().setTitle('Tu emprendimiento');
  texto('persona', false, 'Para saber con quién hablamos. No se publica.');
  texto('nombre', true, 'Tal como quieres que aparezca en tu ficha.');
  texto('rubro', false, 'Una frase corta. Ej: "Cerámica hecha a mano", "Cosmética natural".');
  form.addParagraphTextItem().setTitle(PREGUNTAS.mision).setRequired(true)
    .setHelpText('Dos o tres líneas sobre qué haces y por qué. Se muestra bajo el nombre.')
    .setValidation(FormApp.createParagraphTextValidation().requireTextLengthLessThanOrEqualTo(400)
      .setHelpText('Máximo 400 caracteres: con dos o tres líneas basta.').build());
  texto('logo', false,
    'Pega el enlace a tu logo: un archivo de Google Drive compartido como "Cualquier persona con el enlace" o una imagen en la web. ' +
    'Si no lo tienes a mano, déjalo vacío y mándalo por WhatsApp a la organización.');
  texto('color', false, 'El color principal de tu marca, como código. Ej: #C4704F. Si no lo sabes, déjalo vacío y lo tomamos de tu logo.',
    patron('^\\s*#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})\\s*$', 'Escribe un código de color como #C4704F, o deja la respuesta vacía.'));

  // Página 2: contacto
  form.addPageBreakItem().setTitle('Contacto').setHelpText('Lo que aparece en los botones de tu ficha.');
  texto('whatsapp', true, 'Celular chileno con WhatsApp. Ej: +56 9 1234 5678.',
    patron('^\\s*(\\+?\\s*56)?[\\s-]*9([\\s-]*[0-9]){8}\\s*$', 'Escribe un celular chileno: +56 9 1234 5678 o 9 1234 5678.'));
  texto('instagram', false, 'Tu usuario (@tu_cuenta) o el enlace a tu perfil.',
    patron('^\\s*(@?[A-Za-z0-9._]{1,30}|(https?://)?(www\\.)?instagram\\.com/\\S+)\\s*$', 'Escribe tu usuario de Instagram (@tu_cuenta) o el enlace a tu perfil.'));
  texto('web', false, 'Ej: www.tumarca.cl');

  // Página 3: ¿transferencias? (todo o nada: el sitio no muestra datos a medias)
  var pagTransferencia = form.addPageBreakItem().setTitle('Pagos por transferencia');
  var pregunta = form.addMultipleChoiceItem().setTitle(PREGUNTAS.quiere_transferencia).setRequired(true)
    .setHelpText('Tu ficha tendrá un botón "Copiar datos" para que te paguen por transferencia en el momento.');

  // Página 4: la cuenta
  var pagCuenta = form.addPageBreakItem().setTitle('Datos de la cuenta')
    .setHelpText('Revísalos bien: es lo que copia quien te paga.');
  texto('titular', true, 'Nombre de quien es dueña de la cuenta.');
  texto('rut', true, 'Ej: 12.345.678-5.',
    patron('^\\s*[0-9]{1,2}\\.?[0-9]{3}\\.?[0-9]{3}\\s*-?\\s*[0-9kK]\\s*$', 'Escribe el RUT con su dígito verificador. Ej: 12.345.678-5.'));
  form.addMultipleChoiceItem().setTitle(PREGUNTAS.banco).setRequired(true).setChoiceValues(BANCOS).showOtherOption(true);
  form.addMultipleChoiceItem().setTitle(PREGUNTAS.tipo_cuenta).setRequired(true).setChoiceValues(TIPOS_CUENTA);
  texto('numero_cuenta', true, 'Tal como te lo entrega el banco.',
    patron('^\\s*[0-9][0-9\\s-]{2,24}\\s*$', 'Escribe solo números (puede llevar guiones).'));
  form.addTextItem().setTitle(PREGUNTAS.correo_transferencia).setRequired(false)
    .setHelpText('Opcional. El correo al que llega el aviso de la transferencia.')
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().setHelpText('Escribe un correo válido.').build());

  // Página 5: autorización
  var pagFinal = form.addPageBreakItem().setTitle('Último paso');
  form.addCheckboxItem().setTitle(PREGUNTAS.autorizacion).setRequired(true)
    .setChoiceValues(['Autorizo que estos datos se publiquen en la ficha de mi emprendimiento en ' + CONFIG.SITIO.replace('https://', '') + '.']);

  pregunta.setChoices([
    pregunta.createChoice('Sí', pagCuenta),
    pregunta.createChoice('No', pagFinal),
  ]);
  pagTransferencia.setGoToPage(FormApp.PageNavigationType.CONTINUE);
  // Los formularios nuevos pueden nacer sin publicar (sin aceptar respuestas).
  if (typeof form.setPublished === 'function') {
    try { form.setPublished(true); } catch (err) { /* versiones sin publicación aparte */ }
  }
  form.setAcceptingResponses(true);
  return form;
}

function mostrarFormulario_(form) {
  var publico = form.getPublishedUrl();
  try { publico = form.shortenFormUrl(publico); } catch (err) { /* el enlace largo también sirve */ }
  var a = function (url, texto) { return '<a href="' + url + '" target="_blank">' + texto + '</a>'; };
  var html = HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;font-size:14px;line-height:1.5">' +
    '<p><b>Enlace para enviar a las emprendedoras:</b><br>' +
    '<input style="width:100%;padding:6px;font-size:14px" readonly value="' + publico + '" onclick="this.select()"></p>' +
    '<p>' + a(publico, 'Ver el formulario') + ' · ' + a(form.getEditUrl(), 'Editarlo') + '</p>' +
    '<p style="color:#5a6049">Las respuestas no aparecen solas en la hoja Emprendimientos: usa IKIGAI → Traer respuestas del formulario.</p>' +
    '</div>'
  ).setWidth(460).setHeight(220);
  SpreadsheetApp.getUi().showModalDialog(html, 'Formulario para emprendedoras');
}

/** "Talismanes ", "talismanes" y "Tálismanes" son el mismo emprendimiento. */
function claveNombre_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

function claveInstagram_(s) {
  var ig = s ? normInstagram_(s) : null;
  return ig ? ig.toLowerCase() : '';
}

/** Respuesta de Forms → { persona, nombre, …, transferencia: bool }. */
function leerRespuesta_(resp) {
  var porTitulo = {};
  resp.getItemResponses().forEach(function (ir) { porTitulo[ir.getItem().getTitle()] = ir.getResponse(); });
  var valor = function (clave) {
    var v = porTitulo[PREGUNTAS[clave]];
    if (v === undefined || v === null) return '';
    // Una pregunta de "Subir archivo" entrega una lista de IDs de Drive.
    if (Array.isArray(v)) return clave === 'logo' && v.length ? 'https://drive.google.com/file/d/' + v[0] + '/view' : v.join(', ');
    return String(v).trim();
  };
  var r = { persona: valor('persona'), fecha: resp.getTimestamp(), cuenta_libre: valor('cuenta_libre').replace(/\s*\n\s*/g, ' / ') };
  CAMPOS_FORMULARIO.forEach(function (c) { r[c] = valor(c); });
  r.transferencia = /^s[ií]/i.test(valor('quiere_transferencia'));
  if (r.transferencia) CAMPOS_TRANSFERENCIA.forEach(function (c) { r[c] = valor(c); });
  return r;
}

/**
 * Pasa las respuestas nuevas a la hoja. Si el emprendimiento ya existe (mismo
 * Instagram o mismo nombre) actualiza su fila sin tocar Estado ni Código; si
 * no, agrega una fila en Borrador. Nada se publica hasta "Publicar cambios".
 */
function traerRespuestas() {
  var ui = SpreadsheetApp.getUi();
  var form = formulario_();
  if (!form) {
    ui.alert('Todavía no hay formulario', 'Créalo con IKIGAI → Formulario para emprendedoras.', ui.ButtonSet.OK);
    return;
  }
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) {
    ui.alert('Alguien más está usando la planilla en este momento. Vuelve a intentarlo en un minuto.');
    return;
  }
  try {
    var props = PropertiesService.getScriptProperties();
    var desde = Number(props.getProperty('FORM_ULTIMA') || 0);
    var respuestas = form.getResponses()
      .filter(function (r) { return r.getTimestamp().getTime() > desde; })
      .sort(function (a, b) { return a.getTimestamp().getTime() - b.getTimestamp().getTime(); });
    if (!respuestas.length) {
      ui.alert('No hay respuestas nuevas', 'Todas las respuestas del formulario ya están en la hoja.', ui.ButtonSet.OK);
      return;
    }

    var hoja = hojaPrincipal_();
    var cols = mapaColumnas(hoja);
    var ncols = hoja.getLastColumn();
    var nfilas = Math.max(hoja.getLastRow() - 1, 0);
    var datos = nfilas ? hoja.getRange(2, 1, nfilas, ncols).getValues() : [];
    var cambios = {}; // índice de fila en datos → { clave: true }
    var nuevas = 0, actualizadas = 0, nombres = [];

    respuestas.forEach(function (resp) {
      var r = leerRespuesta_(resp);
      if (!r.nombre) return;
      var fecha = fechaCorta_(r.fecha);
      var ig = claveInstagram_(r.instagram), nom = claveNombre_(r.nombre);
      var i = -1;
      if (ig) i = indiceDonde_(datos, function (f) { return claveInstagram_(f[cols.instagram - 1]) === ig; });
      if (i === -1) i = indiceDonde_(datos, function (f) { return claveNombre_(f[cols.nombre - 1]) === nom; });

      var fila, nota;
      if (i === -1) {
        fila = []; for (var k = 0; k < ncols; k++) fila.push('');
        fila[cols.estado - 1] = ESTADOS.BORRADOR;
        datos.push(fila);
        i = datos.length - 1;
        cambios[i] = { estado: true };
        nota = 'Llegó por el formulario el ' + fecha + (r.persona ? ' · Contacto: ' + r.persona : '');
        nuevas++;
      } else {
        fila = datos[i];
        cambios[i] = cambios[i] || {};
        nota = 'Formulario ' + fecha + ': actualizó sus datos' + (r.persona ? ' (' + r.persona + ')' : '');
        actualizadas++;
      }
      if (r.transferencia && r.cuenta_libre) {
        nota += ' · Cuenta bancaria (pásala a sus columnas): ' + r.cuenta_libre;
      }
      CAMPOS_FORMULARIO.concat(r.transferencia ? CAMPOS_TRANSFERENCIA : []).forEach(function (c) {
        if (r[c] && cols[c]) { fila[cols[c] - 1] = r[c]; cambios[i][c] = true; }
      });
      if (cols.notas) {
        var previa = String(fila[cols.notas - 1] || '');
        fila[cols.notas - 1] = previa ? previa + ' · ' + nota : nota;
        cambios[i].notas = true;
      }
      if (cols.revision) {
        fila[cols.revision - 1] = '✎ Datos nuevos del formulario (' + fecha + '): revísalos y publica';
        cambios[i].revision = true;
      }
      nombres.push(r.nombre);
    });

    // Se escriben solo las celdas que cambiaron, en tramos de columnas
    // seguidas: así no se pisan los enlaces de "Ficha en el sitio" y "Tarjeta QR".
    Object.keys(cambios).forEach(function (idx) {
      var filaHoja = Number(idx) + 2;
      var colsCambiadas = Object.keys(cambios[idx]).map(function (c) { return cols[c]; }).sort(function (a, b) { return a - b; });
      COLUMNAS.forEach(function (c) {
        if (c.texto && cambios[idx][c.clave]) hoja.getRange(filaHoja, cols[c.clave]).setNumberFormat('@');
      });
      var inicio = 0;
      for (var j = 1; j <= colsCambiadas.length; j++) {
        if (j === colsCambiadas.length || colsCambiadas[j] !== colsCambiadas[j - 1] + 1) {
          var c0 = colsCambiadas[inicio], ancho = colsCambiadas[j - 1] - c0 + 1;
          hoja.getRange(filaHoja, c0, 1, ancho).setValues([datos[idx].slice(c0 - 1, c0 - 1 + ancho)]);
          inicio = j;
        }
      }
      if (cols.revision) hoja.getRange(filaHoja, cols.revision).setBackground(COLOR.pendiente);
    });

    props.setProperty('FORM_ULTIMA', String(respuestas[respuestas.length - 1].getTimestamp().getTime()));
    ui.alert(
      'Respuestas traídas',
      nuevas + ' emprendimiento(s) nuevo(s), en Borrador.\n' + actualizadas + ' actualizado(s).\n\n' +
        nombres.slice(0, 20).join('\n') + (nombres.length > 20 ? '\n…' : '') +
        '\n\nEstán marcados en amarillo en "Revisión". Revísalos y usa IKIGAI → Publicar cambios.',
      ui.ButtonSet.OK
    );
  } finally {
    lock.releaseLock();
  }
}

function indiceDonde_(lista, condicion) {
  for (var i = 0; i < lista.length; i++) if (condicion(lista[i])) return i;
  return -1;
}

// =========================================================================
// Configuración inicial (se puede correr más de una vez sin romper nada)
// =========================================================================

function configurar() {
  var libro = libro_();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', libro.getId());
  libro.setSpreadsheetTimeZone('America/Santiago');
  libro.setSpreadsheetLocale('es_CL');

  var hoja = libro.getSheetByName(CONFIG.HOJA);
  if (!hoja) {
    var primera = libro.getSheets()[0];
    hoja = primera.getLastRow() === 0 && primera.getName() !== CONFIG.HOJA_INSTRUCCIONES ? primera.setName(CONFIG.HOJA) : libro.insertSheet(CONFIG.HOJA, 0);
  }
  var nueva = hoja.getLastRow() === 0;
  if (nueva) {
    hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS.map(function (c) { return c.titulo; })]);
  }
  var cols = mapaColumnas(hoja);
  var faltan = COLUMNAS.filter(function (c) { return !cols[c.clave]; });
  faltan.forEach(function (c) {
    var col = hoja.getLastColumn() + 1;
    hoja.getRange(1, col).setValue(c.titulo);
  });
  cols = mapaColumnas(hoja);

  var maxFilas = Math.max(hoja.getMaxRows(), 300);
  if (hoja.getMaxRows() < maxFilas) hoja.insertRowsAfter(hoja.getMaxRows(), maxFilas - hoja.getMaxRows());
  var n = maxFilas - 1;

  hoja.setFrozenRows(1);
  hoja.setFrozenColumns(cols.nombre);
  hoja.getRange(1, 1, 1, hoja.getLastColumn())
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(COLOR.cabecera)
    .setVerticalAlignment('middle').setWrap(true);
  hoja.setRowHeight(1, 42);

  COLUMNAS.forEach(function (c) {
    var col = cols[c.clave];
    hoja.setColumnWidth(col, c.ancho);
    if (c.nota) hoja.getRange(1, col).setNote(c.nota);
    var cuerpo = hoja.getRange(2, col, n, 1);
    // Texto plano: si no, Sheets se come los ceros iniciales de una cuenta o
    // convierte el WhatsApp en un número con notación científica.
    if (c.texto) cuerpo.setNumberFormat('@');
    if (c.auto) cuerpo.setBackground(COLOR.auto).setFontColor('#5a6049');
  });
  hoja.getRange(2, cols.mision, n, 1).setWrap(true);
  hoja.getRange(2, cols.revision, n, 1).setWrap(true);

  var regla = function (lista, estricta, ayuda) {
    return SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(!estricta).setHelpText(ayuda).build();
  };
  hoja.getRange(2, cols.estado, n, 1).setDataValidation(regla([ESTADOS.BORRADOR, ESTADOS.PUBLICADO, ESTADOS.BAJA], true, 'Elige Borrador, Publicado o Dado de baja.'));
  hoja.getRange(2, cols.banco, n, 1).setDataValidation(regla(BANCOS, false, 'Elige de la lista o escribe el nombre del banco.'));
  hoja.getRange(2, cols.tipo_cuenta, n, 1).setDataValidation(regla(TIPOS_CUENTA, true, 'Elige el tipo de cuenta.'));

  // Colores del estado.
  var rangoEstado = hoja.getRange(2, cols.estado, n, 1);
  var reglas = hoja.getConditionalFormatRules().filter(function (r) {
    return !r.getRanges().some(function (rg) { return rg.getColumn() === cols.estado; });
  });
  reglas.push(
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(ESTADOS.PUBLICADO).setBackground('#d5e8c8').setFontColor('#2f4a1c').setRanges([rangoEstado]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(ESTADOS.BORRADOR).setBackground('#eeeeea').setFontColor('#5a6049').setRanges([rangoEstado]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(ESTADOS.BAJA).setBackground('#f3d6d2').setFontColor('#7a2a20').setRanges([rangoEstado]).build()
  );
  hoja.setConditionalFormatRules(reglas);

  // Advertencia (no bloqueo) al tocar las columnas automáticas.
  hoja.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
    if (/^auto:/.test(p.getDescription())) p.remove();
  });
  COLUMNAS.filter(function (c) { return c.auto; }).forEach(function (c) {
    hoja.getRange(2, cols[c.clave], n, 1).protect().setDescription('auto: ' + c.titulo).setWarningOnly(true);
  });

  if (nueva) cargarEjemplos_(hoja, cols);
  configurarRegistro_(libro);
  configurarClub_(libro);
  configurarMetricas_(libro);
  configurarInstrucciones_(libro);
  if (!libro.getSheetByName(CONFIG.HOJA_FOTO)) crearHojaFoto_(libro);
  var carpeta = carpetaLogos_();

  libro.setActiveSheet(hoja);
  try {
    SpreadsheetApp.getUi().alert(
      'Planilla lista',
      'Ya puedes agregar emprendimientos en la hoja "' + CONFIG.HOJA + '" y publicarlos con IKIGAI → Publicar cambios.\n\n' +
        'Los logos van en la carpeta de Drive "' + carpeta.getName() + '":\n' + carpeta.getUrl(),
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (err) {
    // Sin interfaz (por ejemplo, si se corre desde el editor): no hay alerta.
  }
}

function carpetaLogos_() {
  var nombre = 'Mercadito IKIGAI — logos';
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('CARPETA_LOGOS');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (err) { /* la borraron: se crea otra */ }
  }
  var it = DriveApp.getFoldersByName(nombre);
  var carpeta = it.hasNext() ? it.next() : DriveApp.createFolder(nombre);
  props.setProperty('CARPETA_LOGOS', carpeta.getId());
  return carpeta;
}

function cargarEjemplos_(hoja, cols) {
  var ejemplos = [
    { estado: ESTADOS.BORRADOR, nombre: 'EJEMPLO · Luna Cerámica', rubro: 'Cerámica hecha a mano', mision: 'Piezas utilitarias en gres, torneadas una a una. Objetos para la mesa de todos los días, hechos para durar.', color: '#C4704F', whatsapp: '+56 9 8765 4321', instagram: '@lunaceramica', web: 'lunaceramica.cl', titular: 'Josefina Rivas Soto', rut: '16.543.210-K', banco: 'Banco de Chile', tipo_cuenta: 'Cuenta corriente', numero_cuenta: '00-123-45678-09', correo_transferencia: 'pagos@lunaceramica.cl', notas: 'Fila de ejemplo: bórrala o reemplázala por un emprendimiento real.' },
    { estado: ESTADOS.BORRADOR, nombre: 'EJEMPLO · Raíz Botánica', rubro: 'Cosmética natural', mision: 'Cosmética sólida con plantas del sur de Chile y cero plástico.', color: '', whatsapp: '912345678', instagram: 'raiz.botanica', web: '', titular: 'Camila Muñoz Pérez', rut: '17.890.123-0', banco: 'BancoEstado', tipo_cuenta: 'Cuenta RUT', numero_cuenta: '17890123', correo_transferencia: 'camila.raiz@gmail.com', notas: 'Fila de ejemplo: bórrala o reemplázala por un emprendimiento real.' },
  ];
  ejemplos.forEach(function (ej, i) {
    Object.keys(ej).forEach(function (k) {
      if (cols[k]) hoja.getRange(2 + i, cols[k]).setValue(ej[k]);
    });
  });
}

function configurarRegistro_(libro) {
  var hoja = libro.getSheetByName(CONFIG.HOJA_REGISTRO) || libro.insertSheet(CONFIG.HOJA_REGISTRO);
  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, 5).setValues([['Fecha', 'Quién', 'Publicados', 'No disponibles', 'Nota']])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground(COLOR.cabecera);
    hoja.setFrozenRows(1);
    hoja.setColumnWidths(1, 5, 170);
    hoja.setColumnWidth(5, 380);
    hoja.getRange('A2:A').setNumberFormat('dd-mm-yyyy hh:mm');
  }
}

function configurarInstrucciones_(libro) {
  var hoja = libro.getSheetByName(CONFIG.HOJA_INSTRUCCIONES) || libro.insertSheet(CONFIG.HOJA_INSTRUCCIONES);
  hoja.clear();
  var t = [
    ['Mercadito IKIGAI · cómo usar esta planilla'],
    [''],
    ['Agregar un emprendimiento'],
    ['1. En la hoja "Emprendimientos", llena una fila nueva. Pasa el mouse por cada título de columna para ver qué va.'],
    ['2. Deja el Estado en "Borrador" mientras completas los datos.'],
    ['3. Logo: súbelo a la carpeta de Drive "Mercadito IKIGAI — logos" y pega su enlace en la columna Logo.'],
    ['4. Cuando esté listo, cambia el Estado a "Publicado" y usa el menú IKIGAI → Publicar cambios.'],
    [''],
    ['Publicar'],
    ['• Nada cambia en el sitio hasta que usas IKIGAI → Publicar cambios. Puedes editar con calma.'],
    ['• Si hay algo mal escrito (un RUT, un WhatsApp), no se publica nada y la columna "Revisión" te dice qué corregir.'],
    ['• Las filas con cambios sin publicar quedan marcadas en amarillo en "Revisión".'],
    ['• Para revisar sin publicar: IKIGAI → Revisar sin publicar.'],
    [''],
    ['El código y el QR'],
    ['• Al publicar, cada emprendimiento recibe un código de 6 letras (columna "Código"). Ese código es lo que lleva su QR.'],
    ['• El QR no cambia aunque cambies el nombre, el logo o los datos de transferencia. Nunca edites ni borres el código.'],
    ['• En la columna "Tarjeta QR" está la tarjeta lista para imprimir (9 × 13 cm). Todas juntas: ' + CONFIG.SITIO + '/qr/'],
    [''],
    ['Sacar un emprendimiento'],
    ['• Cambia su Estado a "Dado de baja" y publica. Su QR seguirá funcionando, pero mostrará "no disponible".'],
    ['• Si lo vuelves a poner en "Publicado", reaparece con el mismo QR.'],
    ['• Si borras la fila, su QR también muestra "no disponible". Es mejor usar "Dado de baja": así no se pierde el código.'],
    [''],
    ['Formulario para emprendedoras'],
    ['• IKIGAI → Formulario para emprendedoras: la primera vez lo crea; después muestra el enlace para enviarlo.'],
    ['• Las respuestas no pasan solas a "Emprendimientos": usa IKIGAI → Traer respuestas del formulario.'],
    ['• Si el emprendimiento ya está en la hoja (mismo Instagram o mismo nombre), se actualiza su fila sin tocar el Estado ni el Código. Si no, se agrega en Borrador.'],
    ['• Revisa las filas marcadas en amarillo antes de publicar: lo que escribe la emprendedora pasa tal cual.'],
    [''],
    ['Comunidad IKIGAI (correos para descuentos y sorteos)'],
    ['• Quienes se inscriben en ' + CONFIG.SITIO + '/ikigai quedan en la hoja "' + CONFIG.HOJA_CLUB + '": fecha, correo, nombre, de dónde vino y el texto que aceptó.'],
    ['• Para exportarlos: abre esa hoja y usa Archivo → Descargar → Valores separados por comas (.csv). Antes, quita las filas con fecha en "Baja".'],
    ['• Si alguien pide no recibir más correos, escribe la fecha en su columna "Baja" (no borres la fila) y sácala de tu lista de envío.'],
    ['• Usa estos correos solo para lo que aceptaron: descuentos, novedades y concursos de IKIGAI. No los compartas con nadie.'],
    [''],
    ['Métricas de visitas'],
    ['• El sitio anota cada visita y cada botón usado (WhatsApp, Instagram, web, Copiar datos) en la hoja "' + CONFIG.HOJA_METRICAS + '". Es anónimo: sin cookies, sin correos y sin saber quién es la persona.'],
    ['• Para verlo resumido: IKIGAI → Actualizar resumen de métricas. Arma la hoja "' + CONFIG.HOJA_RESUMEN + '" con los totales, una tabla por emprendimiento y otra por día.'],
    ['• "Escaneos de QR (probables)" son las visitas que llegaron directo a una ficha, sin pasar por otra página: casi siempre, alguien que escaneó el QR.'],
    ['• No edites la hoja "' + CONFIG.HOJA_METRICAS + '": la llena el sitio. El resumen se puede volver a armar cuando quieras.'],
    [''],
    ['Sitio: ' + CONFIG.SITIO],
  ];
  hoja.getRange(1, 1, t.length, 1).setValues(t).setWrap(true).setVerticalAlignment('top');
  hoja.setColumnWidth(1, 820);
  hoja.getRange('A1').setFontSize(16).setFontWeight('bold').setFontColor(COLOR.cabecera);
  ['A3', 'A9', 'A15', 'A20', 'A25', 'A31', 'A37'].forEach(function (a) { hoja.getRange(a).setFontWeight('bold').setFontSize(12).setFontColor(COLOR.cabecera); });
  hoja.setHiddenGridlines(true);
}

// =========================================================================
// Utilidades
// =========================================================================

function libro_() {
  var activo = SpreadsheetApp.getActiveSpreadsheet();
  if (activo) return activo;
  // En la aplicación web no siempre hay planilla activa.
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return SpreadsheetApp.openById(id);
}

/**
 * Correo de quien publica. Sin el permiso userinfo.email en appsscript.json,
 * Session.getActiveUser() lanza un error: eso no debe impedir publicar.
 */
function correoActivo_() {
  try {
    return Session.getActiveUser().getEmail() || '';
  } catch (err) {
    return '';
  }
}

function hojaPrincipal_() {
  var hoja = libro_().getSheetByName(CONFIG.HOJA);
  if (!hoja) throw new Error('No existe la hoja "' + CONFIG.HOJA + '". Usa IKIGAI → Configurar planilla.');
  return hoja;
}

/** { clave: númeroDeColumna } según los títulos de la fila 1. */
function mapaColumnas(hoja) {
  var titulos = hoja.getLastColumn() ? hoja.getRange(1, 1, 1, hoja.getLastColumn()).getDisplayValues()[0] : [];
  var mapa = {};
  COLUMNAS.forEach(function (c) {
    var i = titulos.indexOf(c.titulo);
    if (i !== -1) mapa[c.clave] = i + 1;
  });
  return mapa;
}
