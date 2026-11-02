const pool = require('../config/db');

const getPreferences = async (req, res) => {
    try {
        const { rows } = await pool.query('SELECT country, currency, monthly_budget, language FROM users WHERE id = $1', [req.user.userId]);
        res.status(200).json(rows[0]);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener preferencias' });
    }
};

const updatePreferences = async (req, res) => {
    const { country, currency, monthly_budget, language } = req.body;
    try {
        await pool.query(
            'UPDATE users SET country = $1, currency = $2, monthly_budget = $3, language = $4 WHERE id = $5',
            [country, currency, monthly_budget, language || 'es', req.user.userId]
        );
        res.status(200).json({ message: 'Preferencias actualizadas' });
    } catch (error) {
        res.status(500).json({ error: 'Error al actualizar preferencias' });
    }
};

module.exports = {
    getPreferences,
    updatePreferences
};