const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8080;
const usersServiceUrl = process.env.USERS_SERVICE_URL || 'http://localhost:3001';
const coreServiceUrl = process.env.CORE_SERVICE_URL || 'http://localhost:3002';
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(',').map((o) => o.trim());

// CORS solo para los orígenes del frontend (en producción nginx sirve todo desde el mismo origen)
app.use(cors({ origin: allowedOrigins }));

// --- DOCUMENTACIÓN OPENAPI 3.0 ---
const swaggerDocument = YAML.load(path.join(__dirname, 'openapi.yaml'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// --- RUTAS PROXY HACIA LOS MICROSERVICIOS ---
const proxyTo = (target) => createProxyMiddleware({
    target,
    changeOrigin: true,
    xfwd: true, // añade X-Forwarded-For para que los servicios conozcan la IP del cliente
    onError: (err, req, res) => {
        console.error(`Error en el proxy hacia ${target}${req.originalUrl}: ${err.message}`);
        if (!res.headersSent) res.status(502).json({ error: 'Servicio no disponible temporalmente' });
    },
});

// 1. Usuarios, Auth, Wishlist, Alertas y Notificaciones -> Microservicio 1 (Node.js)
const usersProxy = proxyTo(usersServiceUrl);
app.use('/api/v1/auth', usersProxy);
app.use('/api/v1/users', usersProxy);

// 2. Juegos, Búsquedas, Precios, Scraper y Motor IA -> Microservicio 2 (Python)
// Las rutas /internal de los servicios NO se exponen.
const coreProxy = proxyTo(coreServiceUrl);
app.use('/api/v1/games', coreProxy);
app.use('/api/v1/prices', coreProxy);
app.use('/api/v1/scraper', coreProxy);
app.use('/api/v1/ai', coreProxy);

// Health check: estado del gateway y de los microservicios
const checkService = async (url) => {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
        return response.ok ? 'OK' : `HTTP ${response.status}`;
    } catch (error) {
        return 'DOWN';
    }
};

app.get('/health', async (req, res) => {
    const [users, core] = await Promise.all([
        checkService(`${usersServiceUrl}/api/v1/users/health`),
        checkService(`${coreServiceUrl}/api/v1/games/health`),
    ]);
    const healthy = users === 'OK' && core === 'OK';
    res.status(healthy ? 200 : 503).json({ gateway: 'OK', users_service: users, core_service: core });
});

app.get('/', (req, res) => {
    res.status(200).json({ message: 'API Gateway Operativo.', docs: '/api-docs', health: '/health' });
});

app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
});

app.listen(PORT, () => {
    console.log(`🚀 API Gateway corriendo en el puerto ${PORT}`);
    console.log(`📚 Documentación Swagger en http://localhost:${PORT}/api-docs`);
});
