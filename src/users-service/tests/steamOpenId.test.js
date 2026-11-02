require('./setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLoginUrl, verifyAssertion, STEAM_OPENID_URL } = require('../services/steamOpenId');

const RETURN_TO = 'http://localhost:3000/api/v1/auth/steam/callback';
const STEAM_ID = '76561197960287930';

const validQuery = () => ({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OPENID_URL,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    'openid.return_to': RETURN_TO,
    'openid.response_nonce': '2026-11-02T10:00:00Zabc',
    'openid.assoc_handle': '1234567890',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'c2lnbmF0dXJl',
});

const fakeFetch = (body) => async (url, options) => {
    fakeFetch.lastCall = { url, options };
    return { text: async () => body };
};

test('buildLoginUrl incluye return_to y realm', () => {
    const url = new URL(buildLoginUrl(RETURN_TO, 'http://localhost:3000'));
    assert.equal(url.origin + url.pathname, STEAM_OPENID_URL);
    assert.equal(url.searchParams.get('openid.return_to'), RETURN_TO);
    assert.equal(url.searchParams.get('openid.mode'), 'checkid_setup');
});

test('verifyAssertion devuelve el SteamID cuando Steam confirma la firma', async () => {
    const fetchImpl = fakeFetch('ns:http://specs.openid.net/auth/2.0\nis_valid:true\n');
    assert.equal(await verifyAssertion(validQuery(), RETURN_TO, fetchImpl), STEAM_ID);
    assert.match(fakeFetch.lastCall.options.body, /openid\.mode=check_authentication/);
});

test('verifyAssertion rechaza firmas no válidas', async () => {
    assert.equal(await verifyAssertion(validQuery(), RETURN_TO, fakeFetch('is_valid:false\n')), null);
});

test('verifyAssertion rechaza return_to o claimed_id manipulados sin llamar a Steam', async () => {
    let called = false;
    const fetchImpl = async () => { called = true; return { text: async () => 'is_valid:true' }; };

    await assert.doesNotReject(async () => {
        assert.equal(await verifyAssertion({ ...validQuery(), 'openid.return_to': 'http://evil.com/cb' }, RETURN_TO, fetchImpl), null);
        assert.equal(await verifyAssertion({ ...validQuery(), 'openid.claimed_id': 'https://evil.com/openid/id/1' }, RETURN_TO, fetchImpl), null);
        assert.equal(await verifyAssertion({ ...validQuery(), 'openid.mode': 'cancel' }, RETURN_TO, fetchImpl), null);
    });
    assert.equal(called, false);
});
