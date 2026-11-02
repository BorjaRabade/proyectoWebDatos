require('./setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const app = require('../app');

let server;
let baseUrl;
const token = jwt.sign({ userId: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', email: 'a@b.com' }, process.env.JWT_SECRET);
const authHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

test.before(async () => {
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    server.close();
    await pool.end();
});

const request = (path, options = {}) => fetch(`${baseUrl}${path}`, options);

test('las rutas /me exigen token', async () => {
    assert.equal((await request('/api/v1/users/me/wishlist')).status, 401);
    const res = await request('/api/v1/users/me/wishlist', { headers: { Authorization: 'Bearer token-falso' } });
    assert.equal(res.status, 401);
});

test('register valida la entrada antes de tocar la base de datos', async () => {
    const res = await request('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sin-arroba', password: '1' }),
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).details.length, 2);
});

test('JSON mal formado devuelve 400', async () => {
    const res = await request('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
    assert.equal(res.status, 400);
});

test('preferencias inválidas devuelven 400', async () => {
    const res = await request('/api/v1/users/me/preferences', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ country: 'Spain', currency: 'JPY', monthly_budget: -5 }),
    });
    assert.equal(res.status, 400);
});

test('alerta con precio no positivo devuelve 400', async () => {
    const res = await request('/api/v1/users/me/alerts', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ game_id: 'elden-ring', target_price: 0 }),
    });
    assert.equal(res.status, 400);
});

test('borrar una alerta con id que no es UUID devuelve 404', async () => {
    const res = await request('/api/v1/users/me/alerts/no-es-uuid', { method: 'DELETE', headers: authHeaders });
    assert.equal(res.status, 404);
});

test('las rutas internas exigen la clave interna', async () => {
    const res = await request('/internal/price-updates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(res.status, 401);
});

test('price-updates dispara solo las alertas cuyo umbral se alcanza en su moneda', async (t) => {
    const executed = [];
    const fakeClient = {
        query: async (sql, params) => {
            executed.push({ sql: sql.trim().split(/\s+/).slice(0, 2).join(' '), params });
            if (sql.includes('FROM alerts')) {
                return {
                    rows: [
                        { id: 'a1', user_id: 'u1', target_price: '30.00', currency: 'EUR' }, // 29.99 <= 30 -> dispara
                        { id: 'a2', user_id: 'u2', target_price: '20.00', currency: 'EUR' }, // no llega
                        { id: 'a3', user_id: 'u3', target_price: '40.00', currency: 'GBP' }, // sin oferta en GBP
                    ],
                };
            }
            return { rows: [] };
        },
        release: () => {},
    };
    t.mock.method(pool, 'connect', async () => fakeClient);

    const res = await request('/internal/price-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_API_KEY },
        body: JSON.stringify({
            game_id: 'elden-ring',
            title: 'Elden Ring',
            best_offers: { EUR: { price: 29.99, shop: 'Steam', url: 'https://store.steampowered.com' } },
        }),
    });

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { checked: 3, triggered: 1 });
    const inserts = executed.filter((q) => q.sql === 'INSERT INTO');
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0].params[1], 'a1');
    assert.equal(executed.at(-1).sql, 'COMMIT');
});
