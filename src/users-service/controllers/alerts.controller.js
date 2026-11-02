const pool = require('../config/db');

const createAlert = async (req, res) => {
    const { game_id, target_price } = req.body;
    try {
        const query = `
            INSERT INTO alerts (user_id, game_id, target_price) 
            VALUES ($1, $2, $3) RETURNING id, game_id, target_price
        `;
        const { rows } = await pool.query(query, [req.user.userId, game_id, target_price]);
        res.status(201).json(rows[0]);
    } catch (error) {
        res.status(500).json({ error: 'Error al crear la alerta' });
    }
};

const deleteAlert = async (req, res) => {
    const { alertId } = req.params;
    try {
        const query = 'DELETE FROM alerts WHERE id = $1 AND user_id = $2 RETURNING id';
        const { rows } = await pool.query(query, [alertId, req.user.userId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Alerta no encontrada' });
        res.status(200).json({ message: 'Alerta eliminada correctamente' });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar la alerta' });
    }
};

const getAlerts = async (req, res) => {
    try {
        const query = 'SELECT id, game_id, target_price, created_at FROM alerts WHERE user_id = $1 ORDER BY created_at DESC';
        const { rows } = await pool.query(query, [req.user.userId]);
        res.status(200).json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener las alertas' });
    }
};

module.exports = { createAlert, deleteAlert, getAlerts };