const pool = require('../config/db');
const { fetchGameSummaries } = require('../services/coreClient');
const { isValidGameId, isValidUuid, isPositiveNumber, badRequest } = require('../utils/validation');

const createAlert = async (req, res) => {
    const { game_id, target_price } = req.body;
    const errors = [];
    if (!isValidGameId(game_id)) errors.push('game_id no válido');
    if (!isPositiveNumber(target_price)) errors.push('target_price debe ser un número > 0');
    if (errors.length) return badRequest(res, errors);

    try {
        // El umbral se guarda en la moneda preferida del usuario en ese momento
        const query = `
            INSERT INTO alerts (user_id, game_id, target_price, currency)
            SELECT $1, $2, $3, COALESCE(currency, 'EUR') FROM users WHERE id = $1
            RETURNING id, game_id, target_price, currency, created_at, triggered_at
        `;
        const { rows } = await pool.query(query, [req.user.userId, game_id, target_price]);
        if (rows.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.status(201).json({ ...rows[0], target_price: Number(rows[0].target_price) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al crear la alerta' });
    }
};

const deleteAlert = async (req, res) => {
    const { alertId } = req.params;
    if (!isValidUuid(alertId)) return res.status(404).json({ error: 'Alerta no encontrada' });
    try {
        const query = 'DELETE FROM alerts WHERE id = $1 AND user_id = $2 RETURNING id';
        const { rows } = await pool.query(query, [alertId, req.user.userId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Alerta no encontrada' });
        res.status(200).json({ message: 'Alerta eliminada correctamente' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al eliminar la alerta' });
    }
};

const getAlerts = async (req, res) => {
    try {
        const query = `
            SELECT id, game_id, target_price, currency, created_at, triggered_at
            FROM alerts WHERE user_id = $1 ORDER BY created_at DESC
        `;
        const { rows } = await pool.query(query, [req.user.userId]);
        const summaries = await fetchGameSummaries([...new Set(rows.map((row) => row.game_id))], { country: 'ES', currency: 'EUR' });
        res.status(200).json(rows.map((row) => ({
            ...row,
            target_price: Number(row.target_price),
            title: summaries[row.game_id]?.title || row.game_id,
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener las alertas' });
    }
};

module.exports = { createAlert, deleteAlert, getAlerts };
