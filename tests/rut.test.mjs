import test from 'node:test';
import assert from 'node:assert/strict';
import { rutValido, digitoVerificadorValido } from '../src/rut.ts';

test('Registro acepta formatos habituales y verificadores K y 0', () => {
  for (const rut of ['12.345.678-5', '12345678-5', '123456785', '1.000.005-K', ' 1000005k ', '10.000.004-0']) {
    assert.equal(rutValido(rut), true, rut);
  }
});

test('H-01 rechaza cuerpos de solo ceros aun cuando coincida el verificador', () => {
  for (const rut of ['00.000.000-0', '0.000.000-0', '00000000-0', '000000000', '00000000']) {
    assert.equal(rutValido(rut), false, rut);
  }
});

test('Registro rechaza separadores incorrectos, caracteres extra y verificadores erróneos', () => {
  for (const rut of ['', '12..345.678-5', '12.345.6785', '12345678--5', '12 345678-5',
    'abc123456785', '12.345.678-9', '1.000.005-0', '12345678-K', '12345678-', '1234567', '0000000000']) {
    assert.equal(rutValido(rut), false, rut);
  }
});

test('Consulta conserva la comprobación de órdenes de la versión 7', () => {
  assert.equal(digitoVerificadorValido('00.000.000-0'), true);
  assert.equal(digitoVerificadorValido('12.345.678-9'), false);
});
