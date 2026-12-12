// Plantillas HTML. Todo lo que viene de la planilla pasa por escapar().

import { siWhatsapp, siInstagram } from 'simple-icons';
import { escapar as e } from './utiles.mjs';

export const SITIO = {
  nombre: 'Mercadito IKIGAI',
  comunidad: 'IKIGAI Women',
  webComunidad: 'https://ikigaiwoman.cl/',
  instagramComunidad: 'https://www.instagram.com/ikigai.women/',
};

// ---------------------------------------------------------------- íconos

const svgMarca = (icono) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${icono.path}" fill="currentColor"/></svg>`;
const svgTrazo = (cuerpo) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${cuerpo}</svg>`;

export const ICONOS = {
  whatsapp: svgMarca(siWhatsapp),
  instagram: svgMarca(siInstagram),
  web: svgTrazo('<circle cx="12" cy="12" r="9.2"/><path d="M2.8 12h18.4"/><path d="M12 2.8c2.5 2.6 3.8 5.7 3.8 9.2s-1.3 6.6-3.8 9.2c-2.5-2.6-3.8-5.7-3.8-9.2S9.5 5.4 12 2.8z"/>'),
  copiar: svgTrazo('<rect x="8.5" y="8.5" width="12" height="12" rx="2.6"/><path d="M15.5 8.5V6.1A2.6 2.6 0 0 0 12.9 3.5H6.1A2.6 2.6 0 0 0 3.5 6.1v6.8a2.6 2.6 0 0 0 2.6 2.6h2.4"/>'),
  listo: svgTrazo('<path d="M4.5 12.5l4.8 4.8L19.5 7"/>'),
  flecha: svgTrazo('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
  volver: svgTrazo('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
  buscar: svgTrazo('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  correo: svgTrazo('<rect x="3" y="5.5" width="18" height="13" rx="2.6"/><path d="M3.8 7l8.2 6 8.2-6"/>'),
  imprimir: svgTrazo('<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>'),
};

// ---------------------------------------------------------------- base

/**
 * Esqueleto común. `acento` define las variables de color de la ficha; en el
 * resto de las páginas manda el musgo de IKIGAI.
 */
export function pagina({ titulo, descripcion, cuerpo, ctx, acento, noindex, og, canonica, clase = '', scripts = [], medir }) {
  const vars = acento
    ? ` style="--a-claro:${acento.claro};--a-oscuro:${acento.oscuro};--a-base:${acento.base}"`
    : '';
  const v = ctx.versionAssets;
  return `<!DOCTYPE html>
<html lang="es-CL"${vars}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(titulo)}</title>
<meta name="description" content="${e(descripcion)}">
${noindex ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<meta name="theme-color" content="${acento ? acento.claro : '#546038'}">
${canonica ? `<link rel="canonical" href="${e(canonica)}">\n` : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(SITIO.nombre)}">
<meta property="og:title" content="${e(titulo)}">
<meta property="og:description" content="${e(descripcion)}">
${og ? `<meta property="og:image" content="${e(og)}">\n` : ''}${canonica ? `<meta property="og:url" content="${e(canonica)}">\n` : ''}<link rel="icon" href="/assets/img/favicon.png">
<link rel="apple-touch-icon" href="/assets/img/favicon.png">
<link rel="preload" href="/assets/fuentes/fraunces-300-600.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fuentes/karla-400-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/estilo.css?v=${v}">
${scripts.map((s) => `<script src="/assets/${s}?v=${v}" defer></script>`).join('\n')}
${medir ? scriptMedir(medir, ctx) + '\n' : ''}</head>
<body class="${clase}">
${cuerpo}
</body>
</html>
`;
}

/**
 * Métricas anónimas (estaticos/medir.js). `pagina` es el tipo de página y
 * `codigo` el del emprendimiento, si hay. Sin endpoint, el script no hace nada.
 * Va en todas las páginas menos en las tarjetas QR.
 */
function scriptMedir({ pagina: tipo, codigo = '' }, ctx) {
  return `<script src="/assets/medir.js?v=${ctx.versionAssets}" defer data-endpoint="${e(ctx.endpoint || '')}" data-pagina="${e(tipo)}" data-codigo="${e(codigo)}"></script>`;
}

function barra() {
  return `<header class="barra">
  <a class="barra-marca" href="/" aria-label="${e(SITIO.nombre)}: ver todos los emprendimientos">
    <i class="marca" aria-hidden="true"></i><span class="u">${e(SITIO.nombre)}</span>
  </a>
</header>`;
}

function pie({ conVolver = true, conClub = true } = {}) {
  return `<footer class="pie">
  ${conVolver ? `<a class="pie-volver" href="/">${ICONOS.volver}<span>Ver todos los emprendimientos</span></a>` : ''}
  <div class="pie-firma">
    <i class="logo-ikigai" aria-hidden="true"></i>
    <p>Forma parte del <strong>${e(SITIO.nombre)}</strong>, una iniciativa de la comunidad
    <a href="${SITIO.webComunidad}">${e(SITIO.comunidad)}</a>.</p>
    ${conClub ? `<a class="pie-club" href="/ikigai">${ICONOS.correo}<span>Únete a la Comunidad IKIGAI: descuentos y sorteos</span></a>` : ''}
    <p class="pie-privacidad">Medimos las visitas de forma anónima, sin cookies.</p>
  </div>
</footer>`;
}

function logoTile(f, { clase = 'logo-tile', carga = 'eager' } = {}) {
  if (f.logo) {
    return `<div class="${clase}"><img src="${f.logo.src}" srcset="${f.logo.src} 1x, ${f.logo.src2x} 2x" alt="Logo de ${e(f.nombre)}" width="240" height="${Math.round(240 / f.logo.proporcion)}" loading="${carga}" decoding="async"></div>`;
  }
  return `<div class="${clase} sin-logo" aria-hidden="true"><span>${e(f.iniciales)}</span></div>`;
}

// ---------------------------------------------------------------- ficha

function botonesContacto(f) {
  const c = f.contacto;
  const botones = [];
  if (c.whatsapp) {
    const msj = encodeURIComponent(`Hola, te escribo desde el ${SITIO.nombre}.`);
    botones.push(`<a class="accion" data-contacto="whatsapp" href="https://wa.me/${c.whatsapp.numero}?text=${msj}" rel="noopener">
      ${ICONOS.whatsapp}<span class="accion-txt"><span class="accion-et">WhatsApp</span><span class="accion-sub">${e(c.whatsapp.visible)}</span></span></a>`);
  }
  if (c.instagram) {
    botones.push(`<a class="accion" data-contacto="instagram" href="https://www.instagram.com/${e(c.instagram)}/" rel="noopener">
      ${ICONOS.instagram}<span class="accion-txt"><span class="accion-et">Instagram</span><span class="accion-sub">@${e(c.instagram)}</span></span></a>`);
  }
  if (c.web) {
    botones.push(`<a class="accion" data-contacto="web" href="${e(c.web)}" rel="noopener">
      ${ICONOS.web}<span class="accion-txt"><span class="accion-et">Sitio web</span><span class="accion-sub">${e(c.webVisible)}</span></span></a>`);
  }
  if (!botones.length) return '';
  return `<nav class="acciones n${botones.length}" aria-label="Contacto">
    ${botones.join('\n    ')}
  </nav>`;
}

function tarjetaTransferencia(f) {
  const t = f.transferencia;
  if (!t) return '';
  const fila = (et, valor, copiar, campo) => `<div class="dato">
        <dt>${et}</dt>
        <dd><span class="dato-v">${e(valor)}</span>${
          copiar
            ? `<button type="button" class="mini" data-copiar="${e(copiar)}" data-campo="${campo}" data-aviso="${e(et)} copiado" aria-label="Copiar ${e(et.toLowerCase())}">${ICONOS.copiar}</button>`
            : ''
        }</dd>
      </div>`;
  return `<section class="transfer" id="transferencia" aria-labelledby="t-titulo">
    <header class="transfer-cab">
      <h2 id="t-titulo">Datos de transferencia</h2>
      <p>Cópialos y pégalos en la app de tu banco.</p>
    </header>
    <dl class="datos">
      ${fila('Nombre', t.titular)}
      ${fila('RUT', t.rut, t.rut, 'rut')}
      ${fila('Banco', t.banco)}
      ${fila('Tipo de cuenta', t.tipo)}
      ${fila('Número de cuenta', t.numero, t.numero, 'numero')}
      ${t.correo ? fila('Correo', t.correo, t.correo, 'correo') : ''}
    </dl>
    <button type="button" class="copiar" data-copiar="${e(f.textoCopiar)}" data-aviso="¡Copiado!">
      <span class="copiar-ico">${ICONOS.copiar}</span><span class="copiar-txt">Copiar datos</span>
    </button>
  </section>`;
}

/** Corta en el último espacio antes del límite y agrega puntos suspensivos. */
function recortar(texto, max) {
  if (texto.length <= max) return texto;
  const corte = texto.slice(0, max - 1);
  return corte.slice(0, corte.lastIndexOf(' ') > 60 ? corte.lastIndexOf(' ') : corte.length).replace(/[,.;:\s]+$/, '') + '…';
}

/**
 * Ficha de un emprendimiento. La de IKIGAI (/ikigai) usa la misma plantilla y
 * agrega su tarjeta de la comunidad en `extra`, entre el contacto y la transferencia.
 */
export function paginaFicha(f, ctx, { extra = '', scripts = [], og, conClub = true, medir = { pagina: 'ficha', codigo: f.codigo } } = {}) {
  const url = `${ctx.sitio}${f.ruta || `/e/${f.codigo}`}`;
  const desc = f.mision
    ? recortar(f.mision.replace(/\s+/g, ' '), 155)
    : `${f.nombre}${f.rubro ? ` · ${f.rubro}` : ''}. Contacto y datos de transferencia en el ${SITIO.nombre}.`;
  const cuerpo = `${barra()}
<main class="ficha-main">
  <section class="cabecera">
    ${logoTile(f)}
    <h1>${e(f.nombre)}</h1>
    ${f.rubro ? `<p class="rubro u">${e(f.rubro)}</p>` : ''}
    ${f.mision ? `<p class="mision">${e(f.mision)}</p>` : ''}
  </section>
  ${botonesContacto(f)}
  ${extra}
  ${tarjetaTransferencia(f)}
</main>
${pie({ conClub })}
<div class="aviso" role="status" aria-live="polite"></div>`;
  return pagina({
    titulo: `${f.nombre} · ${SITIO.nombre}`,
    descripcion: desc,
    cuerpo,
    ctx,
    acento: f.acentos,
    // Las fichas tienen datos bancarios: que no salgan en Google.
    noindex: true,
    og: og || (f.logo ? ctx.sitio + f.logo.og : ctx.sitio + '/assets/img/og-mercadito.png'),
    canonica: url,
    clase: 'p-ficha',
    scripts: ['copiar.js', ...scripts],
    medir,
  });
}

// ---------------------------------------------------------------- IKIGAI y su comunidad

/** Texto exacto que acepta quien se inscribe. Se guarda tal cual en la planilla. */
export const CONSENTIMIENTO_CLUB =
  'Acepto recibir correos de IKIGAI con descuentos, novedades y concursos. Puedo darme de baja cuando quiera.';

function tarjetaClub(ctx) {
  const cab = `<header class="club-cab">
      <span class="club-ico">${ICONOS.correo}</span>
      <h2 id="club-titulo">Únete a la Comunidad IKIGAI</h2>
      <p>Recibe descuentos de las emprendedoras, novedades de la comunidad y participa en los concursos y sorteos del ${e(SITIO.nombre)}.</p>
    </header>`;
  if (!ctx.endpoint) {
    // Sin la planilla conectada (vista previa local, datos de ejemplo) no hay
    // dónde guardar los correos: la tarjeta lo dice en vez de fallar.
    return `<section class="club" id="club" aria-labelledby="club-titulo">
    ${cab}
    <div class="club-pronto">
      <p class="u">Muy pronto</p>
      <p>Pronto podrás inscribirte aquí. Mientras tanto, síguenos en Instagram para enterarte de todo.</p>
    </div>
  </section>`;
  }
  return `<section class="club" id="club" aria-labelledby="club-titulo">
    ${cab}
    <form class="club-form" action="${e(ctx.endpoint)}" method="post" data-endpoint="${e(ctx.endpoint)}" novalidate>
      <div class="campo">
        <label for="club-correo">Correo</label>
        <input id="club-correo" name="correo" type="email" required maxlength="254" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="tu@correo.com" aria-describedby="club-correo-error">
        <p class="campo-error" id="club-correo-error" hidden></p>
      </div>
      <div class="campo">
        <label for="club-nombre">Nombre <span class="opcional">(opcional)</span></label>
        <input id="club-nombre" name="nombre" type="text" maxlength="80" autocomplete="given-name" autocapitalize="words" placeholder="¿Cómo te llamas?">
      </div>
      <div class="club-trampa" aria-hidden="true">
        <label for="club-sitio">Deja este campo vacío</label>
        <input id="club-sitio" name="sitio_web" type="text" tabindex="-1" autocomplete="off">
      </div>
      <div class="consentimiento">
        <input id="club-acepto" name="acepto" type="checkbox" required aria-describedby="club-acepto-error">
        <label for="club-acepto">${e(CONSENTIMIENTO_CLUB)}</label>
      </div>
      <p class="campo-error" id="club-acepto-error" hidden></p>
      <button type="submit" class="copiar club-enviar"><span class="club-enviar-txt">Unirme a la comunidad</span></button>
      <div class="club-error" role="alert" hidden>
        <p>No pudimos guardar tu correo. Revisa tu conexión y vuelve a intentarlo.</p>
        <button type="button" class="boton sec club-reintentar">Volver a intentar</button>
      </div>
      <p class="club-letra">Solo IKIGAI usará tus datos, para enviarte estos correos, y no los compartimos con nadie. Para darte de baja o pedir que los borremos, responde cualquiera de nuestros correos o escríbenos por Instagram.</p>
      <p class="vh" role="status" aria-live="polite" data-estado></p>
    </form>
    <div class="club-listo" tabindex="-1" hidden>
      <span class="club-listo-ico">${ICONOS.listo}</span>
      <p class="club-listo-titulo">¡Listo! Ya eres parte de la Comunidad IKIGAI</p>
      <p class="club-listo-txt">Te escribiremos con descuentos, novedades y sorteos del ${e(SITIO.nombre)}.</p>
    </div>
  </section>`;
}

export function paginaIkigai(f, ctx) {
  return paginaFicha(f, ctx, {
    extra: tarjetaClub(ctx),
    scripts: ctx.endpoint ? ['club.js'] : [],
    og: ctx.sitio + '/assets/img/og-mercadito.png',
    conClub: false,
    medir: { pagina: 'ikigai', codigo: 'ikigai' },
  });
}

// ---------------------------------------------------------------- índice

export function paginaIndice(fichas, ctx) {
  const buscador = fichas.length > 12;
  const tarjetas = fichas
    .map(
      (f) => `<li style="--a-claro:${f.acentos.claro};--a-oscuro:${f.acentos.oscuro}" data-buscar="${e(
        `${f.nombre} ${f.rubro}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''),
      )}">
      <a class="tarjeta" href="/e/${f.codigo}">
        ${logoTile(f, { clase: 'tarjeta-logo', carga: 'lazy' })}
        <span class="tarjeta-nombre">${e(f.nombre)}</span>
        ${f.rubro ? `<span class="tarjeta-rubro">${e(f.rubro)}</span>` : ''}
      </a>
    </li>`,
    )
    .join('\n    ');

  const destacado = `<a class="destacado" href="/ikigai">
    <span class="destacado-marca"><i class="marca" aria-hidden="true"></i></span>
    <span class="destacado-txt">
      <span class="u">Comunidad IKIGAI</span>
      <span class="destacado-titulo">Descuentos, novedades y sorteos del mercadito</span>
      <span class="destacado-sub">Conoce IKIGAI y únete con tu correo</span>
    </span>
    ${ICONOS.flecha}
  </a>`;

  const contenido = fichas.length
    ? `${
        buscador
          ? `<div class="buscador">
    <label class="vh" for="buscar">Buscar emprendimiento</label>
    ${ICONOS.buscar}
    <input id="buscar" type="search" placeholder="Busca por nombre o rubro" autocomplete="off" enterkeyhint="search">
  </div>`
          : ''
      }
  <ul class="grilla" role="list">
    ${tarjetas}
  </ul>
  <p class="sin-resultados" hidden>No hay emprendimientos con ese nombre. Prueba con otra palabra.</p>`
    : `<div class="vacio">
    <p class="d">Muy pronto</p>
    <p>Estamos preparando el directorio de emprendedoras del mercadito. Vuelve en unos días.</p>
    <a class="enlace" href="${SITIO.webComunidad}">Conoce IKIGAI Women ${ICONOS.flecha}</a>
  </div>`;

  const cuerpo = `<header class="indice-cab">
  <a class="indice-logo" href="${SITIO.webComunidad}" aria-label="${e(SITIO.comunidad)}"><i class="logo-ikigai" aria-hidden="true"></i></a>
  <p class="u">Comunidad ${e(SITIO.comunidad)}</p>
  <h1 class="d">mercadito ikigai</h1>
  <p class="lede">Emprendimientos de nuestra comunidad. Toca uno para ver su contacto y sus datos de transferencia.</p>
  ${fichas.length ? `<p class="cuenta u">${fichas.length} ${fichas.length === 1 ? 'emprendimiento' : 'emprendimientos'}</p>` : ''}
</header>
<main class="indice-main">
  ${destacado}
  ${contenido}
</main>
${pie({ conVolver: false })}`;
  return pagina({
    titulo: `${SITIO.nombre} · Emprendimientos de la comunidad ${SITIO.comunidad}`,
    descripcion: 'Emprendimientos de la comunidad IKIGAI Women: contacto, redes y datos de transferencia de cada una.',
    cuerpo,
    ctx,
    og: ctx.sitio + '/assets/img/og-mercadito.png',
    canonica: ctx.sitio + '/',
    clase: 'p-indice',
    scripts: buscador ? ['buscar.js'] : [],
    medir: { pagina: 'indice' },
  });
}

// ---------------------------------------------------------------- avisos

function paginaAviso({ titulo, texto, ctx, codigo, tipo }) {
  const cuerpo = `${barra()}
<main class="aviso-main">
  <i class="marca grande" aria-hidden="true"></i>
  <h1 class="d">${e(titulo)}</h1>
  <p>${texto}</p>
  <a class="boton" href="/">Ver todos los emprendimientos ${ICONOS.flecha}</a>
</main>
${pie({ conVolver: false })}`;
  return pagina({
    titulo: `${titulo} · ${SITIO.nombre}`,
    descripcion: titulo,
    cuerpo,
    ctx,
    noindex: true,
    canonica: codigo ? `${ctx.sitio}/e/${codigo}` : null,
    clase: 'p-aviso',
    medir: { pagina: tipo, codigo: codigo || '' },
  });
}

export function paginaNoDisponible(codigo, ctx) {
  return paginaAviso({
    titulo: 'Este emprendimiento no está disponible',
    texto: 'Puede que esté actualizando sus datos o que ya no participe del mercadito. Mientras tanto, puedes conocer a las demás emprendedoras.',
    ctx,
    codigo,
    tipo: 'no_disponible',
  });
}

export function pagina404(ctx) {
  return paginaAviso({
    titulo: 'No encontramos esta página',
    texto: 'Revisa que la dirección esté bien escrita o escanea de nuevo el código QR.',
    ctx,
    tipo: '404',
  });
}

// ---------------------------------------------------------------- tarjetas QR

function tarjetaQR(f, svgQR, ctx) {
  const corta = `${ctx.sitio.replace(/^https?:\/\//, '')}${f.ruta}`;
  const llamado = f.esIkigai
    ? 'Escanea y únete a la Comunidad IKIGAI:<br>descuentos, novedades y sorteos'
    : 'Escanea para ver mis datos<br>de transferencia y contacto';
  return `<article class="qr-tarjeta" style="--a-claro:${f.acentos.claro};--a-oscuro:${f.acentos.claro}">
    <header class="qr-cab"><i class="marca" aria-hidden="true"></i><span class="u">${e(SITIO.nombre)}</span></header>
    <div class="qr-id">
      ${logoTile(f, { clase: 'qr-logo' })}
      <h2>${e(f.nombre)}</h2>
    </div>
    <div class="qr-codigo">${svgQR}</div>
    <p class="qr-llamado">${llamado}</p>
    <p class="qr-url">${e(corta)}</p>
  </article>`;
}

/** De a 4 por hoja A4: cada grupo es una página al imprimir. */
function grupos(lista, n) {
  const r = [];
  for (let i = 0; i < lista.length; i += n) r.push(lista.slice(i, i + n));
  return r;
}

export function paginaTarjetas(items, ctx, { titulo, sola = false }) {
  const cuerpo = `<div class="qr-barra no-imprimir">
  <div>
    <p class="u">${e(SITIO.nombre)} · tarjetas QR</p>
    <h1>${e(titulo)}</h1>
    <p>Imprime en tamaño real. Cada tarjeta mide 9 × 13 cm. El QR no cambia aunque cambien los datos del emprendimiento.</p>
  </div>
  <div class="qr-botones">
    <button type="button" class="boton" onclick="print()">${ICONOS.imprimir} Imprimir</button>
    ${sola ? `<a class="boton sec" href="/qr/${items[0].f.archivoQR}.png" download="qr-${items[0].f.archivoQR}.png">Descargar solo el QR (PNG)</a>` : ''}
  </div>
</div>
<main class="qr-hoja${sola ? ' sola' : ''}">
  ${grupos(items, 4)
    .map((g) => `<section class="qr-pagina">\n    ${g.map(({ f, svg }) => tarjetaQR(f, svg, ctx)).join('\n    ')}\n  </section>`)
    .join('\n  ')}
</main>`;
  return pagina({
    titulo: `${titulo} · tarjetas QR`,
    descripcion: 'Tarjetas QR para imprimir.',
    cuerpo,
    ctx,
    noindex: true,
    clase: 'p-qr',
  });
}
