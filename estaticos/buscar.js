// Filtro del índice: busca por nombre o rubro, sin tildes ni mayúsculas.
(function () {
  'use strict';
  var input = document.getElementById('buscar');
  if (!input) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.grilla li'));
  var vacio = document.querySelector('.sin-resultados');
  function normalizar(s) {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
  input.addEventListener('input', function () {
    var q = normalizar(input.value);
    var visibles = 0;
    items.forEach(function (li) {
      var ok = !q || li.getAttribute('data-buscar').indexOf(q) !== -1;
      li.hidden = !ok;
      if (ok) visibles++;
    });
    vacio.hidden = visibles !== 0;
  });
})();
