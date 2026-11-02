const crypto = require('crypto');
const { internalApiKey } = require('../config');

// Protege las rutas de comunicación entre microservicios (no expuestas por el API Gateway)
const verifyInternalKey = (req, res, next) => {
    const provided = Buffer.from(req.headers['x-internal-key'] || '');
    const expected = Buffer.from(internalApiKey);
    if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
        return res.status(401).json({ error: 'Clave interna no válida' });
    }
    next();
};

module.exports = verifyInternalKey;
