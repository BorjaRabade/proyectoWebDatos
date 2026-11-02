const SUPPORTED_CURRENCIES = ['EUR', 'USD', 'GBP'];
const SUPPORTED_LANGUAGES = ['es', 'en', 'fr', 'de'];
const COUNTRY_RE = /^[A-Z]{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GAME_ID_RE = /^[a-z0-9][a-z0-9_-]{0,254}$/i;

const isPositiveNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isNonNegativeNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

const validateCredentials = ({ email, password }) => {
    const errors = [];
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) errors.push('email no válido');
    if (typeof password !== 'string' || password.length < 6) errors.push('la contraseña debe tener al menos 6 caracteres');
    return errors;
};

const validatePreferences = ({ country, currency, monthly_budget, language }) => {
    const errors = [];
    if (typeof country !== 'string' || !COUNTRY_RE.test(country)) errors.push('country debe ser un código ISO de 2 letras (ej. ES)');
    if (!SUPPORTED_CURRENCIES.includes(currency)) errors.push(`currency debe ser una de: ${SUPPORTED_CURRENCIES.join(', ')}`);
    if (!isNonNegativeNumber(monthly_budget)) errors.push('monthly_budget debe ser un número >= 0');
    if (language !== undefined && !SUPPORTED_LANGUAGES.includes(language)) {
        errors.push(`language debe ser uno de: ${SUPPORTED_LANGUAGES.join(', ')}`);
    }
    return errors;
};

const isValidGameId = (value) => typeof value === 'string' && GAME_ID_RE.test(value);
const isValidUuid = (value) => typeof value === 'string' && UUID_RE.test(value);

const badRequest = (res, details) => res.status(400).json({ error: 'Datos de entrada no válidos', details });

module.exports = {
    SUPPORTED_CURRENCIES,
    SUPPORTED_LANGUAGES,
    validateCredentials,
    validatePreferences,
    isValidGameId,
    isValidUuid,
    isPositiveNumber,
    badRequest,
};
