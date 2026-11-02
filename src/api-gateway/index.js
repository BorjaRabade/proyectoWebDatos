const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8080;

// Habilitar CORS para que el Frontend (React) pueda hacer peticiones
app.use(cors());

// --- DOCUMENTACIÓN OPENAPI 3.0 ---
// Cargamos el archivo de especificaciones (lo crearemos más adelante)
try {
    const swaggerDocument = YAML.load(path.join(__dirname, 'openapi.yaml'));
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
} catch (e) {
    console.log("Aviso: Archivo openapi.yaml no encontrado aún. Se requiere para Swagger.");
}

// --- RUTAS PROXY HACIA LOS MICROSERVICIOS ---

// 1. Redirigir peticiones de Usuarios, Auth, Wishlist y Alertas al Microservicio 1 (Node.js)
const usersServiceUrl = process.env.USERS_SERVICE_URL || 'http://localhost:3001';
app.use('/api/v1/auth', createProxyMiddleware({ target: usersServiceUrl, changeOrigin: true }));
app.use('/api/v1/users', createProxyMiddleware({ target: usersServiceUrl, changeOrigin: true }));

// 2. Redirigir peticiones de Juegos, Búsquedas y Precios al Microservicio 2 (Python)
const coreServiceUrl = process.env.CORE_SERVICE_URL || 'http://localhost:3002';
app.use('/api/v1/games', createProxyMiddleware({ target: coreServiceUrl, changeOrigin: true }));
app.use('/api/v1/prices', createProxyMiddleware({ target: coreServiceUrl, changeOrigin: true }));
app.use('/api/v1/scraper', createProxyMiddleware({ target: coreServiceUrl, changeOrigin: true }));
app.use('/api/v1/metadata', createProxyMiddleware({ target: coreServiceUrl, changeOrigin: true }));

// Ruta base de comprobación (Health Check)
app.get('/', (req, res) => {
    res.status(200).json({ 
        message: 'API Gateway Operativo.',
        docs: '/api-docs' 
    });
});

app.listen(PORT, () => {
    console.log(`🚀 API Gateway corriendo en el puerto ${PORT}`);
    console.log(`📚 Documentación Swagger en http://localhost:${PORT}/api-docs`);
});