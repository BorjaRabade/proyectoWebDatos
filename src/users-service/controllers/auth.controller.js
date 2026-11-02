const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'secreto_super_seguro_cambiar';

const register = async (req, res) => {
    const { email, password, country, currency, monthly_budget } = req.body;
    try {
        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(password, salt);

        const query = `
            INSERT INTO users (email, password_hash, country, currency, monthly_budget) 
            VALUES ($1, $2, $3, $4, $5) 
            RETURNING id, email, country, currency, monthly_budget
        `;
        const values = [email, password_hash, country || 'ES', currency || 'EUR', monthly_budget || 0.00];
        const { rows } = await pool.query(query, values);

        res.status(201).json({ message: 'Usuario registrado con éxito', user: rows[0] });
    } catch (error) {
        console.error(error);
        if (error.code === '23505') {
            return res.status(400).json({ error: 'El correo electrónico ya está registrado' });
        }
        res.status(500).json({ error: 'Error en el servidor al registrar' });
    }
};

const login = async (req, res) => {
    const { email, password } = req.body;
    try {
        const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (rows.length === 0) {
            return res.status(400).json({ error: 'Credenciales inválidas' });
        }

        const user = rows[0];
        const isMatch = await bcrypt.compare(password, user.password_hash || '');
        if (!isMatch) {
            return res.status(400).json({ error: 'Credenciales inválidas' });
        }

        // Generar Token JWT válido por 24 horas
        const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '24h' });

        res.status(200).json({
            message: 'Login exitoso',
            token,
            user: { id: user.id, email: user.email, country: user.country, currency: user.currency, monthly_budget: user.monthly_budget }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error en el servidor al hacer login' });
    }
};

module.exports = { register, login };