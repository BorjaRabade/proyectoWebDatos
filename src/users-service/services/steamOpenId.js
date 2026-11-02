/**
 * Login con Steam mediante OpenID 2.0 (Steam no ofrece OAuth2 para terceros).
 * Documentación: https://partner.steamgames.com/doc/features/auth#website
 */
const STEAM_OPENID_URL = 'https://steamcommunity.com/openid/login';
const OPENID_NS = 'http://specs.openid.net/auth/2.0';
const IDENTIFIER_SELECT = 'http://specs.openid.net/auth/2.0/identifier_select';
const CLAIMED_ID_RE = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;

const buildLoginUrl = (returnTo, realm) => {
    const params = new URLSearchParams({
        'openid.ns': OPENID_NS,
        'openid.mode': 'checkid_setup',
        'openid.return_to': returnTo,
        'openid.realm': realm,
        'openid.identity': IDENTIFIER_SELECT,
        'openid.claimed_id': IDENTIFIER_SELECT,
    });
    return `${STEAM_OPENID_URL}?${params.toString()}`;
};

/**
 * Valida la respuesta de Steam y devuelve el SteamID64, o null si no es válida.
 * Se comprueba localmente (return_to, endpoint, formato) y después se pide a Steam
 * que confirme la firma con mode=check_authentication.
 */
const verifyAssertion = async (query, expectedReturnTo, fetchImpl = fetch) => {
    if (query['openid.mode'] !== 'id_res') return null;
    if (query['openid.op_endpoint'] !== STEAM_OPENID_URL) return null;
    if (typeof query['openid.return_to'] !== 'string' || !query['openid.return_to'].startsWith(expectedReturnTo)) return null;

    const match = CLAIMED_ID_RE.exec(query['openid.claimed_id'] || '');
    if (!match) return null;

    const body = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (key.startsWith('openid.') && typeof value === 'string') body.append(key, value);
    }
    body.set('openid.mode', 'check_authentication');

    const response = await fetchImpl(STEAM_OPENID_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(10000),
    });
    const text = await response.text();
    return /^is_valid\s*:\s*true$/m.test(text) ? match[1] : null;
};

module.exports = { buildLoginUrl, verifyAssertion, STEAM_OPENID_URL };
