require('./setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../utils/validation');

test('validateCredentials acepta email y contraseña válidos', () => {
    assert.deepEqual(v.validateCredentials({ email: 'a@b.com', password: '123456' }), []);
});

test('validateCredentials rechaza email inválido y contraseña corta', () => {
    assert.equal(v.validateCredentials({ email: 'no-email', password: '123' }).length, 2);
    assert.equal(v.validateCredentials({}).length, 2);
});

test('validatePreferences valida país, moneda, presupuesto e idioma', () => {
    assert.deepEqual(v.validatePreferences({ country: 'ES', currency: 'EUR', monthly_budget: 50, language: 'en' }), []);
    const errors = v.validatePreferences({ country: 'spain', currency: 'JPY', monthly_budget: -1, language: 'it' });
    assert.equal(errors.length, 4);
});

test('isValidGameId acepta slugs y rechaza rutas o vacíos', () => {
    assert.ok(v.isValidGameId('the-witcher-3-wild-hunt'));
    assert.ok(v.isValidGameId('cyberpunk_2077'));
    assert.ok(!v.isValidGameId(''));
    assert.ok(!v.isValidGameId('../etc/passwd'));
    assert.ok(!v.isValidGameId(42));
});

test('isValidUuid', () => {
    assert.ok(v.isValidUuid('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'));
    assert.ok(!v.isValidUuid('123'));
});
