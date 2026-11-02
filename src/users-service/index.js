const express = require('express');
const cors = require('cors');
const pool = require('./config/db');
const usersRoutes = require('./routes/users.routes');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 3001;

// Comprobar la conexión inicial
pool.query('SELECT NOW()', (err, res) => {
    if (err) {
        console.error('❌ Error conectando a PostgreSQL', err.stack);
    } else {
        console.log('✅ Conectado a PostgreSQL (proyectoWB_usuarios)');
    }
});

// Rutas
app.use('/api/v1/users', usersRoutes);

// Health Check
app.get('/api/v1/users/health', (req, res) => {
    res.status(200).json({ status: 'OK', message: 'Users Service operativo' });
});

app.listen(PORT, () => {
    console.log(`🚀 Users Service corriendo en puerto ${PORT}`);
});