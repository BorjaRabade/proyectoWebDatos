const express = require('express');
const router = express.Router();
const { processPriceUpdate } = require('../controllers/internal.controller');
const verifyInternalKey = require('../middleware/internal.middleware');

// Rutas de comunicación entre microservicios: el API Gateway NO las expone
router.use(verifyInternalKey);
router.post('/price-updates', processPriceUpdate);

module.exports = router;
