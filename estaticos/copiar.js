// Botones de copiar de la ficha. Cualquier elemento con data-copiar copia ese
// texto y muestra el aviso de data-aviso ("¡Copiado!").
(function () {
  'use strict';
  var aviso = document.querySelector('.aviso');
  var timer;
  var ICONO_LISTO =
    '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l4.8 4.8L19.5 7"/></svg>';

  function mostrar(texto) {
    if (!aviso) return;
    aviso.innerHTML = ICONO_LISTO + '<span></span>';
    aviso.lastChild.textContent = texto;
    aviso.classList.add('visible');
    clearTimeout(timer);
    timer = setTimeout(function () { aviso.classList.remove('visible'); }, 2200);
  }

  // Respaldo para navegadores sin API de portapapeles o sin contexto seguro
  // (Safari antiguo, navegadores dentro de Instagram o Facebook). En iOS un
  // textarea de solo lectura no se deja seleccionar: se usa uno editable y
  // una selección explícita.
  function copiarViejo(texto) {
    var ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
    document.body.appendChild(ta);
    var ok = false;
    try {
      if (/ipad|iphone|ipod/i.test(navigator.userAgent)) {
        ta.contentEditable = 'true';
        ta.readOnly = false;
        var rango = document.createRange();
        rango.selectNodeContents(ta);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(rango);
        ta.setSelectionRange(0, texto.length);
      } else {
        ta.select();
      }
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    if (window.getSelection) window.getSelection().removeAllRanges();
    return ok;
  }

  function copiar(texto) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(texto).then(
        function () { return true; },
        function () { return copiarViejo(texto); }
      );
    }
    return Promise.resolve(copiarViejo(texto));
  }

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-copiar]');
    if (!btn) return;
    var texto = btn.getAttribute('data-copiar');
    copiar(texto).then(function (ok) {
      if (ok) {
        mostrar(btn.getAttribute('data-aviso') || '¡Copiado!');
        btn.classList.remove('hecho');
        void btn.offsetWidth;
        btn.classList.add('hecho');
        if (navigator.vibrate) navigator.vibrate(12);
      } else {
        mostrar('No se pudo copiar. Mantén presionado el dato para copiarlo.');
      }
    });
  });
})();
