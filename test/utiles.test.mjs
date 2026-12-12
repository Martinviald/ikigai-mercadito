import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as u from '../src/utiles.mjs';

test('RUT: dígito verificador, formato y K minúscula', () => {
  assert.equal(u.rutDV('16543210'), 'K');
  assert.equal(u.rutDV('17890123'), '0');
  assert.ok(u.rutValido('16.543.210-K'));
  assert.ok(u.rutValido('16543210k'));
  assert.ok(u.rutValido('0016543210K'));
  assert.ok(!u.rutValido('16.543.210-5'));
  assert.ok(!u.rutValido('123'));
  assert.equal(u.rutFormato('16543210k'), '16.543.210-K');
  assert.equal(u.rutFormato('8765432K'), '8.765.432-K');
});

test('WhatsApp: formatos chilenos y extranjeros', () => {
  assert.deepEqual(u.whatsapp('+56 9 1234 5678'), { numero: '56912345678', visible: '+56 9 1234 5678' });
  assert.equal(u.whatsapp('912345678').numero, '56912345678');
  assert.equal(u.whatsapp('9 1234 5678').numero, '56912345678');
  assert.equal(u.whatsapp('56912345678').numero, '56912345678');
  assert.equal(u.whatsapp('+54 9 11 2345 6789').numero, '5491123456789');
  assert.equal(u.whatsapp('22345678'), null, 'un fijo no es WhatsApp');
  assert.equal(u.whatsapp('+56 2 2123 4567'), null, 'un fijo con código de país tampoco');
  assert.equal(u.whatsapp(''), null);
});

test('Instagram y web', () => {
  assert.equal(u.instagram('@luna.ceramica'), 'luna.ceramica');
  assert.equal(u.instagram('https://www.instagram.com/luna_ceramica/?hl=es'), 'luna_ceramica');
  assert.equal(u.instagram('luna ceramica'), null);
  assert.equal(u.instagram('https://www.instagram.com/p/Cx12abc/'), null, 'enlace a una publicación');
  assert.equal(u.instagram('instagram.com/stories/luna/123'), null, 'enlace a una historia');
  assert.equal(u.instagram('luna..cer.'), null);
  assert.equal(u.web('lunaceramica.cl'), 'https://lunaceramica.cl/');
  assert.equal(u.web('http://x'), null);
  assert.equal(u.web('luna.cl"onmouseover=x'), null);
  assert.equal(u.web('javascript:alert(1)'), null);
  assert.equal(u.webVisible(u.web('cerámica.cl/tienda')), 'cerámica.cl/tienda');
  assert.equal(u.webVisible('https://www.luna.cl/tienda/'), 'luna.cl/tienda');
});

test('Colores: el acento siempre tiene contraste suficiente', () => {
  for (const c of ['#f2c230', '#b9e3f5', '#ffffff', '#111111', '#ff7aa8', '#546038', '#e9d8a6']) {
    const a = u.acentos(c);
    assert.ok(u.contraste(a.claro, u.FONDO_CLARO) >= 4.5, `${c} claro`);
    assert.ok(u.contraste(a.claro, '#ffffff') >= 4.5, `${c} texto blanco sobre el botón`);
    assert.ok(u.contraste(a.oscuro, u.FONDO_OSCURO) >= 4.5, `${c} oscuro`);
  }
  assert.equal(u.acentos('').base, u.ACENTO_IKIGAI);
  assert.equal(u.hex('#ABC'), '#aabbcc');
});

test('Tipo de cuenta y número', () => {
  assert.equal(u.tipoCuenta('cta cte'), 'Cuenta corriente');
  assert.equal(u.tipoCuenta('CuentaRUT'), 'Cuenta RUT');
  assert.equal(u.tipoCuenta('Cuenta Vista'), 'Cuenta vista');
  assert.equal(u.tipoCuenta('bitcoin'), null);
  assert.equal(u.numeroCuenta('00-123-45678-09'), '001234567809');
  assert.equal(u.numeroCuenta('12'), null);
});

test('Texto para copiar: una etiqueta por línea, sin líneas vacías', () => {
  const t = u.textoTransferencia({ titular: 'Ana Pérez', rut: '16.543.210-K', banco: 'BancoEstado', tipo: 'Cuenta RUT', numero: '16543210', correo: null });
  assert.equal(t, 'Nombre: Ana Pérez\nRUT: 16.543.210-K\nBanco: BancoEstado\nTipo de cuenta: Cuenta RUT\nNúmero de cuenta: 16543210');
});

test('Iniciales y escape', () => {
  assert.equal(u.iniciales('Sabores de la Abuela Rosa'), 'SA');
  assert.equal(u.iniciales('brote'), 'B');
  assert.equal(u.escapar('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});
