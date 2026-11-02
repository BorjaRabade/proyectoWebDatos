/**
 * Limitador de peticiones en memoria (ventana fija por IP).
 * Suficiente para una única instancia; con varias réplicas habría que usar un almacén compartido (Redis).
 */
const rateLimit = ({ windowMs, max }) => {
    const hits = new Map();

    return (req, res, next) => {
        const now = Date.now();
        const key = req.ip;
        const entry = hits.get(key);

        if (!entry || now > entry.resetAt) {
            hits.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }

        entry.count += 1;
        if (entry.count > max) {
            res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
            return res.status(429).json({ error: 'Demasiados intentos. Inténtalo de nuevo más tarde.' });
        }
        next();
    };
};

module.exports = rateLimit;
