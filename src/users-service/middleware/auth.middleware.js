const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config');

const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
        return res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });
    }

    const [scheme, token] = authHeader.split(' '); // Formato: "Bearer TOKEN"
    if (scheme !== 'Bearer' || !token) {
        return res.status(401).json({ error: 'Formato de token inválido.' });
    }

    try {
        req.user = jwt.verify(token, jwtSecret); // { userId, email, iat, exp }
        next();
    } catch (error) {
        res.status(401).json({ error: 'Token inválido o expirado.' });
    }
};

module.exports = verifyToken;
