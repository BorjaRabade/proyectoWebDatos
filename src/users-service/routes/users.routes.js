const express = require('express');
const router = express.Router();
const { getPreferences, updatePreferences } = require('../controllers/users.controller');
const { getWishlist, addGame, reorder, removeGame } = require('../controllers/wishlist.controller');
const { createAlert, deleteAlert, getAlerts } = require('../controllers/alerts.controller');
const { getNotifications, markAsRead, markAllAsRead } = require('../controllers/notifications.controller');
const verifyToken = require('../middleware/auth.middleware');

// Todas las rutas /me requieren Token Bearer
router.use('/me', verifyToken);

router.get('/me/preferences', getPreferences);
router.put('/me/preferences', updatePreferences);

router.get('/me/wishlist', getWishlist);
router.post('/me/wishlist', addGame);
router.patch('/me/wishlist/reorder', reorder);
router.delete('/me/wishlist/:gameId', removeGame);

router.get('/me/alerts', getAlerts);
router.post('/me/alerts', createAlert);
router.delete('/me/alerts/:alertId', deleteAlert);

router.get('/me/notifications', getNotifications);
router.post('/me/notifications/read-all', markAllAsRead);
router.patch('/me/notifications/:notificationId/read', markAsRead);

module.exports = router;
