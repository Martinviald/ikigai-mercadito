import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, prepararTodo, ErrorDatos } from '../src/datos.mjs';

const base = {
  codigo: 'k7m2qx', nombre: 'Luna', rubro: 'Cerámica', mision: 'Hola', whatsapp: '+56 9 1234 5678',
  instagram: '@luna', web: 'luna.cl', titular: 'Ana', rut: '16.543.210-K', banco: 'BancoEstado',
  tipo_cuenta: 'Cuenta RUT', numero_cuenta: '16543210', correo_transferencia: 'Ana@Luna.cl',
};

test('una ficha completa no tiene errores', () => {
  const { ficha, errores } = normalizar(base);
  assert.deepEqual(errores, []);
  assert.equal(ficha.transferencia.correo, 'ana@luna.cl');
  assert.match(ficha.textoCopiar, /^Nombre: Ana\nRUT: 16\.543\.210-K/);
});

test('datos de transferencia a medias son un error', () => {
  const { errores } = normalizar({ ...base, banco: '', numero_cuenta: '' });
  assert.equal(errores.length, 1);
  assert.match(errores[0], /falta: banco, número de cuenta/);
});

test('sin datos de transferencia: la tarjeta no aparece, pero no es error', () => {
  const { ficha, errores } = normalizar({ ...base, titular: '', rut: '', banco: '', tipo_cuenta: '', numero_cuenta: '', correo_transferencia: '' });
  assert.deepEqual(errores, []);
  assert.equal(ficha.transferencia, null);
});

test('un dato de contacto mal escrito es error, no se omite en silencio', () => {
  assert.equal(normalizar({ ...base, whatsapp: '123' }).errores.length, 1);
  assert.equal(normalizar({ ...base, codigo: 'ABC' }).errores.length, 1);
});

test('prepararTodo junta todos los errores y detecta códigos repetidos', () => {
  assert.throws(
    () => prepararTodo({ emprendimientos: [base, { ...base, nombre: 'Otra', rut: '1-1' }] }),
    (e) => e instanceof ErrorDatos && /repetido/.test(e.message) && /RUT/.test(e.message),
  );
});

test('no_disponibles ignora los códigos que están publicados', () => {
  const r = prepararTodo({ emprendimientos: [base], no_disponibles: ['k7m2qx', 'q9zz4a', 'malo'] });
  assert.deepEqual(r.noDisponibles, ['q9zz4a']);
});
