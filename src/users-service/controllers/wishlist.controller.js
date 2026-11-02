const pool = require('../config/db');

const getWishlist = async (req, res) => {
    try {
        const query = 'SELECT game_id, priority, added_at FROM wishlists WHERE user_id = $1 ORDER BY priority ASC';
        const { rows } = await pool.query(query, [req.user.userId]);
        res.status(200).json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener la lista de deseados' });
    }
};

const addGame = async (req, res) => {
    const { game_id, priority } = req.body;
    try {
        const query = `
            INSERT INTO wishlists (user_id, game_id, priority) 
            VALUES ($1, $2, $3) 
            ON CONFLICT (user_id, game_id) DO UPDATE SET priority = EXCLUDED.priority
            RETURNING game_id, priority
        `;
        const { rows } = await pool.query(query, [req.user.userId, game_id, priority || 0]);
        res.status(201).json(rows[0]);
    } catch (error) {
        res.status(500).json({ error: 'Error al añadir el juego a la lista' });
    }
};

const removeGame = async (req, res) => {
    const { gameId } = req.params;
    try {
        const query = 'DELETE FROM wishlists WHERE user_id = $1 AND game_id = $2 RETURNING game_id';
        const { rows } = await pool.query(query, [req.user.userId, gameId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Juego no encontrado en la lista' });
        res.status(200).json({ message: 'Juego eliminado correctamente', game_id: rows[0].game_id });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar el juego' });
    }
};

module.exports = { getWishlist, addGame, removeGame };