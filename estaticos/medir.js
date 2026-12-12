// Métricas anónimas del mercadito: cuántas visitas, de dónde llegan y qué
// botones se usan. Se guardan en la hoja "Métricas" de la planilla, por el
// mismo Apps Script de siempre (doPost, accion "medir").
//
// Qué NO se manda nunca: cookies, la dirección completa de donde vino la
// visita (solo una categoría: directo, interno, instagram…), lo que se escribe
// en el buscador, correos, ni el navegador o el aparato (solo "movil" o
// "escritorio", según el ancho de la pantalla).
//
// La sesión es un número al azar guardado en sessionStorage: dura lo que dura
// la pestaña y no se comparte con nadie.
//
// Nada de esto puede romper la página: todo va en try/catch y, sin endpoint
// (vista previa local, datos de ejemplo), no hace nada.
(function () {
  'use strict';
  try {
    var script = document.currentScript;
    var endpoint = script && script.getAttribute('data-endpoint');
    if (!endpoint) return;
    var pagina = script.getAttribute('data-pagina') || '';
    var codigo = script.getAttribute('data-codigo') || '';
    var MAX_LOTE = 20;
    var cola = [];
    var timer = null;

    var sesion = (function () {
      var id = '';
      try {
        id = sessionStorage.getItem('mercadito-sesion') || '';
      } catch (e) { /* sin sessionStorage (modo privado antiguo): sesión solo de esta página */ }
      if (!/^[a-z0-9]{8,32}$/.test(id)) {
        var bytes = new Uint8Array(12);
        if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
        else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        id = '';
        for (var j = 0; j < bytes.length; j++) id += (bytes[j] % 36).toString(36);
        try { sessionStorage.setItem('mercadito-sesion', id); } catch (e) { /* idem */ }
      }
      return id;
    })();

    function dispositivo() {
      return (window.innerWidth || document.documentElement.clientWidth || 0) < 768 ? 'movil' : 'escritorio';
    }

    /** Solo la categoría, nunca la dirección. */
    function origen() {
      var r = document.referrer || '';
      if (!r) return 'directo';
      var host = '';
      try { host = new URL(r).hostname.toLowerCase(); } catch (e) { return 'otro'; }
      if (host === location.hostname) return 'interno';
      // Las apps de Android llegan como android-app://com.instagram.android
      if (/(^|\.)instagram\.com$|^com\.instagram\./.test(host)) return 'instagram';
      if (/(^|\.)whatsapp\.(com|net)$|(^|\.)wa\.me$|^com\.whatsapp/.test(host)) return 'whatsapp';
      if (/(^|\.)google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox/.test(host)) return 'google';
      return 'otro';
    }

    function enviar(lote) {
      var cuerpo = JSON.stringify({ accion: 'medir', eventos: lote });
      // Primero fetch con keepalive y credentials "omit": sobrevive a que la
      // página se cierre (igual que sendBeacon) y, a diferencia de sendBeacon,
      // no manda las cookies de Google del navegador a script.google.com.
      // sendBeacon queda para navegadores sin keepalive.
      try {
        if (window.fetch && window.Request && 'keepalive' in Request.prototype) {
          fetch(endpoint, {
            method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true,
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: cuerpo,
          }).catch(function () { /* sin red: se pierde y da lo mismo */ });
          return;
        }
      } catch (e) { /* sigue con sendBeacon */ }
      try {
        if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([cuerpo], { type: 'text/plain;charset=utf-8' }))) return;
      } catch (e) { /* nada */ }
      try {
        if (window.fetch) fetch(endpoint, { method: 'POST', mode: 'no-cors', credentials: 'omit', body: cuerpo }).catch(function () {});
      } catch (e) { /* nada */ }
    }

    function vaciar() {
      clearTimeout(timer);
      timer = null;
      while (cola.length) enviar(cola.splice(0, MAX_LOTE));
    }

    /** ya: true para lo que se manda justo antes de salir de la página. */
    function medir(evento, datos, ya) {
      try {
        datos = datos || {};
        cola.push({
          evento: evento,
          pagina: pagina,
          codigo: datos.codigo !== undefined ? datos.codigo : codigo,
          detalle: datos.detalle !== undefined ? String(datos.detalle) : '',
          origen: datos.origen || '',
          sesion: sesion,
          dispositivo: dispositivo(),
          t: Date.now(),
        });
        if (ya || cola.length >= MAX_LOTE) vaciar();
        else if (!timer) timer = setTimeout(vaciar, 1000);
      } catch (e) { /* nada */ }
    }
    // Para club.js (inscripción lista).
    window.mercaditoMedir = medir;

    // Una recarga o volver atrás no es una visita nueva.
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (!nav || (nav.type !== 'reload' && nav.type !== 'back_forward')) medir('vista', { origen: origen() });

    document.addEventListener('click', function (ev) {
      try {
        var t = ev.target;
        if (!t || !t.closest) return;
        var a = t.closest('[data-contacto]');
        if (a) return medir('contacto', { detalle: a.getAttribute('data-contacto') }, true);
        var c = t.closest('[data-copiar]');
        if (c) return medir('copiar', { detalle: c.getAttribute('data-campo') || 'todo' });
        var tarjeta = t.closest('a.tarjeta');
        if (tarjeta) {
          var m = (tarjeta.getAttribute('href') || '').match(/^\/e\/([a-z0-9]{6})$/);
          if (m) medir('ficha_desde_indice', { codigo: m[1] }, true);
        }
      } catch (e) { /* nada */ }
    }, true);

    // Buscador: solo que hubo una búsqueda y cuántos resultados dio. El texto
    // escrito nunca sale del navegador.
    var buscar = document.getElementById('buscar');
    if (buscar) {
      var espera;
      buscar.addEventListener('input', function () {
        clearTimeout(espera);
        espera = setTimeout(function () {
          try {
            if (!buscar.value.trim()) return;
            medir('buscar', { detalle: document.querySelectorAll('.grilla li:not([hidden])').length });
          } catch (e) { /* nada */ }
        }, 1200);
      });
    }

    // Tarjeta de la Comunidad IKIGAI: se cuenta una vez, cuando se ve.
    var club = document.querySelector('.club-form');
    if (club && window.IntersectionObserver) {
      var obs = new IntersectionObserver(function (entradas) {
        if (entradas.some(function (x) { return x.isIntersecting; })) {
          obs.disconnect();
          medir('comunidad', { detalle: 'tarjeta' });
        }
      }, { threshold: 0.4 });
      obs.observe(club);
    }

    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') vaciar(); });
    window.addEventListener('pagehide', vaciar);
  } catch (e) {
    // Las métricas nunca deben molestar a quien visita.
  }
})();
