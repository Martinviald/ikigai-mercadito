// Inscripción a la Comunidad IKIGAI (página /ikigai).
//
// Manda el correo al Apps Script de la planilla (doPost, accion "suscribir").
// El cuerpo va como texto plano con JSON adentro: así el navegador no hace la
// consulta previa de CORS (preflight), que Apps Script no sabe responder.
//
// Apps Script contesta con una redirección a script.googleusercontent.com, que
// permite leer la respuesta desde otro dominio. Si algún navegador no la deja
// leer, se reenvía en modo "no-cors": el correo llega igual, pero no se puede
// saber la respuesta, así que se muestra un "listo" sin más detalle. Reenviar
// no duplica nada: el script ignora un correo que ya está inscrito.
(function () {
  'use strict';
  var form = document.querySelector('.club-form');
  if (!form) return;
  var endpoint = form.getAttribute('data-endpoint');
  var correo = form.querySelector('#club-correo');
  var nombre = form.querySelector('#club-nombre');
  var trampa = form.querySelector('#club-sitio');
  var acepto = form.querySelector('#club-acepto');
  var errCorreo = form.querySelector('#club-correo-error');
  var errAcepto = form.querySelector('#club-acepto-error');
  var boton = form.querySelector('.club-enviar');
  var botonTxt = form.querySelector('.club-enviar-txt');
  var cajaError = form.querySelector('.club-error');
  var reintentar = form.querySelector('.club-reintentar');
  var estado = form.querySelector('[data-estado]');
  var listo = document.querySelector('.club-listo');
  var listoTitulo = listo.querySelector('.club-listo-titulo');
  var listoTxt = listo.querySelector('.club-listo-txt');
  var consentimiento = form.querySelector('label[for="club-acepto"]').textContent.trim();
  var enviando = false;

  // Lo mismo que valida el script (correoClubValido_ en Codigo.gs).
  var RE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function marcar(input, caja, mensaje) {
    if (mensaje) {
      caja.textContent = mensaje;
      caja.hidden = false;
      input.setAttribute('aria-invalid', 'true');
    } else {
      caja.hidden = true;
      input.removeAttribute('aria-invalid');
    }
  }

  function validar() {
    var c = correo.value.trim();
    var errC = !c ? 'Escribe tu correo.' : c.length > 254 || !RE_CORREO.test(c) ? 'Revisa tu correo: parece que falta algo (por ejemplo, tu@correo.com).' : '';
    var errA = acepto.checked ? '' : 'Para unirte, marca la casilla de aceptación.';
    marcar(correo, errCorreo, errC);
    marcar(acepto, errAcepto, errA);
    if (errC) correo.focus();
    else if (errA) acepto.focus();
    return !errC && !errA;
  }

  function ponerEnviando(si) {
    enviando = si;
    boton.disabled = si;
    boton.setAttribute('aria-busy', si ? 'true' : 'false');
    form.classList.toggle('enviando', si);
    botonTxt.textContent = si ? 'Enviando…' : 'Unirme a la comunidad';
    if (si) estado.textContent = 'Enviando tu inscripción…';
  }

  function mostrarListo(r) {
    if (r && r.ya) {
      listoTitulo.textContent = '¡Listo! Ya eres parte de la Comunidad IKIGAI';
      listoTxt.textContent = 'Este correo ya estaba inscrito. Te seguiremos escribiendo con descuentos, novedades y sorteos.';
    }
    try {
      if (window.mercaditoMedir) window.mercaditoMedir('comunidad', { detalle: r && r.ya ? 'ya_inscrita' : 'inscripcion' });
    } catch (e) { /* las métricas nunca frenan la inscripción */ }
    form.hidden = true;
    listo.hidden = false;
    estado.textContent = '';
    listo.focus();
  }

  function mostrarError() {
    ponerEnviando(false);
    cajaError.hidden = false;
    estado.textContent = '';
    reintentar.focus();
  }

  function conLimite(promesa, ms) {
    return new Promise(function (ok, mal) {
      var t = setTimeout(function () { mal(new Error('tiempo')); }, ms);
      promesa.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); mal(e); });
    });
  }

  function enviar() {
    if (enviando) return;
    cajaError.hidden = true;
    if (!validar()) return;
    ponerEnviando(true);
    var cuerpo = JSON.stringify({
      accion: 'suscribir',
      correo: correo.value.trim(),
      nombre: nombre.value.trim(),
      consentimiento: consentimiento,
      origen: 'sitio /ikigai',
      sitio_web: trampa.value,
    });
    var opciones = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: cuerpo, redirect: 'follow' };

    conLimite(fetch(endpoint, opciones), 25000)
      .then(
        function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json().then(function (r) {
            if (r && r.ok) return mostrarListo(r);
            if (r && r.error === 'correo') {
              ponerEnviando(false);
              marcar(correo, errCorreo, 'Revisa tu correo: parece que falta algo (por ejemplo, tu@correo.com).');
              correo.focus();
              return;
            }
            if (r && r.error === 'consentimiento') {
              ponerEnviando(false);
              marcar(acepto, errAcepto, 'Para unirte, marca la casilla de aceptación.');
              acepto.focus();
              return;
            }
            throw new Error((r && r.error) || 'respuesta inesperada');
          });
        },
        function (err) {
          // TypeError = el navegador no dejó leer la respuesta (CORS) o no hubo
          // red. Se intenta a ciegas; si tampoco hay red, esto también falla.
          if (!(err instanceof TypeError)) throw err;
          opciones.mode = 'no-cors';
          return conLimite(fetch(endpoint, opciones), 25000).then(function () { mostrarListo(null); });
        }
      )
      .catch(mostrarError);
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    enviar();
  });
  reintentar.addEventListener('click', enviar);
  correo.addEventListener('input', function () { if (!errCorreo.hidden) marcar(correo, errCorreo, ''); });
  acepto.addEventListener('change', function () { if (acepto.checked) marcar(acepto, errAcepto, ''); });
})();
