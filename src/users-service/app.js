const express = require('express');
const authRoutes = require('./routes/auth.routes');
const usersRoutes = require('./routes/users.routes');
const internalRoutes = require('./routes/internal.routes');

const app = express();
// Confiar en los proxies de la red interna (API Gateway / nginx) para obtener la IP real del cliente
app.set('trust proxy', 'loopback, uniquelocal');
app.use(express.json({ limit: '100kb' }));

// Health Check
app.get('/api/v1/users/health', (req, res) => {
    res.status(200).json({ status: 'OK', message: 'Users Service operativo' });
});

// Rutas
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/internal', internalRoutes);

app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
});

// Errores no controlados (p. ej. JSON mal formado)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'JSON mal formado' });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
});

module.exports = app;
