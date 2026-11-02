const express = require('express');
const router = express.Router();
const { register, login, me, steamLogin, steamCallback } = require('../controllers/auth.controller');
const verifyToken = require('../middleware/auth.middleware');
const rateLimit = require('../middleware/rateLimit.middleware');

const credentialsLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: Number(process.env.AUTH_RATE_LIMIT) || 20 });

// Rutas Públicas
router.post('/register', credentialsLimiter, register);
router.post('/login', credentialsLimiter, login);
router.get('/steam', steamLogin);
router.get('/steam/callback', steamCallback);

// Rutas Protegidas
router.get('/me', verifyToken, me);

module.exports = router;
