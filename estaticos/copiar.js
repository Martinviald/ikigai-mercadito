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
  // (Safari antiguo, algunos navegadores dentro de apps).
  function copiarViejo(texto) {
    var ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, texto.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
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
