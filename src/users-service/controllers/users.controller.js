const pool = require('../config/db');
const { validatePreferences, badRequest } = require('../utils/validation');

const getPreferences = async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT country, currency, monthly_budget, language FROM users WHERE id = $1',
            [req.user.userId]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.status(200).json({ ...rows[0], monthly_budget: Number(rows[0].monthly_budget) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener preferencias' });
    }
};

const updatePreferences = async (req, res) => {
    const preferences = { ...req.body };
    if (typeof preferences.country === 'string') preferences.country = preferences.country.toUpperCase();
    if (typeof preferences.monthly_budget === 'string') preferences.monthly_budget = Number(preferences.monthly_budget);

    const errors = validatePreferences(preferences);
    if (errors.length) return badRequest(res, errors);

    const { country, currency, monthly_budget, language } = preferences;
    try {
        const { rows } = await pool.query(
            `UPDATE users SET country = $1, currency = $2, monthly_budget = $3, language = COALESCE($4, language)
             WHERE id = $5
             RETURNING country, currency, monthly_budget, language`,
            [country, currency, monthly_budget, language ?? null, req.user.userId]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.status(200).json({
            message: 'Preferencias actualizadas',
            preferences: { ...rows[0], monthly_budget: Number(rows[0].monthly_budget) },
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar preferencias' });
    }
};

module.exports = {
    getPreferences,
    updatePreferences
};
