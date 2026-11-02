const app = require('./app');
const { port } = require('./config');
const runMigrations = require('./db/migrate');

const start = async () => {
    try {
        await runMigrations();
        console.log('✅ Conectado a PostgreSQL y esquema actualizado');
    } catch (error) {
        console.error('❌', error.message);
        process.exit(1);
    }

    app.listen(port, () => {
        console.log(`🚀 Users Service corriendo en puerto ${port}`);
    });
};

start();
