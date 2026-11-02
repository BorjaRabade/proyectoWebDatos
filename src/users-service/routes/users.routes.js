const express = require('express');
const router = express.Router();
const { register, login } = require('../controllers/auth.controller');
const { getPreferences, updatePreferences } = require('../controllers/users.controller');
const { getWishlist, addGame, removeGame } = require('../controllers/wishlist.controller');
const { createAlert, deleteAlert, getAlerts } = require('../controllers/alerts.controller');
const verifyToken = require('../middleware/auth.middleware');

// Rutas Públicas
router.post('/auth/register', register);
router.post('/auth/login', login);

// Rutas Protegidas (Requieren Token Bearer)
router.get('/me/preferences', verifyToken, getPreferences);
router.put('/me/preferences', verifyToken, updatePreferences);
router.get('/me/wishlist', verifyToken, getWishlist);
router.post('/me/wishlist', verifyToken, addGame);
router.delete('/me/wishlist/:gameId', verifyToken, removeGame);
router.post('/me/alerts', verifyToken, createAlert);
router.delete('/me/alerts/:alertId', verifyToken, deleteAlert);
router.get('/me/alerts', verifyToken, getAlerts);

module.exports = router;