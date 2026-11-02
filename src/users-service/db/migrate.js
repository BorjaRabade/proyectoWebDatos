const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const MAX_ATTEMPTS = 10;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForDatabase = async () => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            await pool.query('SELECT 1');
            return;
        } catch (error) {
            console.warn(`PostgreSQL no disponible (intento ${attempt}/${MAX_ATTEMPTS}): ${error.message}`);
            await wait(2000);
        }
    }
    throw new Error('No se pudo conectar a PostgreSQL');
};

/**
 * Aplica, en orden, los ficheros .sql de db/migrations que aún no se hayan ejecutado.
 * Cada migración corre en su propia transacción y queda registrada en schema_migrations.
 */
const runMigrations = async () => {
    await waitForDatabase();
    await pool.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            name VARCHAR(255) PRIMARY KEY,
            applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    const { rows } = await pool.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.name));
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
        if (applied.has(file)) continue;
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(sql);
            await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
            await client.query('COMMIT');
            console.log(`✅ Migración aplicada: ${file}`);
        } catch (error) {
            await client.query('ROLLBACK');
            throw new Error(`Error aplicando la migración ${file}: ${error.message}`);
        } finally {
            client.release();
        }
    }
};

module.exports = runMigrations;
