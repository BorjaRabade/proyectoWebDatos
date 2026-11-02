const pool = require('../config/db');
const { fetchGameSummaries } = require('../services/coreClient');
const { isValidGameId, badRequest } = require('../utils/validation');

// Devuelve la wishlist ordenada por prioridad, enriquecida con título, portada y mejor precio actual
const getWishlist = async (req, res) => {
    try {
        const [{ rows: items }, { rows: users }] = await Promise.all([
            pool.query(
                'SELECT game_id, priority, added_at FROM wishlists WHERE user_id = $1 ORDER BY priority ASC, added_at ASC',
                [req.user.userId]
            ),
            pool.query('SELECT country, currency FROM users WHERE id = $1', [req.user.userId]),
        ]);
        const { country = 'ES', currency = 'EUR' } = users[0] || {};
        const summaries = await fetchGameSummaries(items.map((item) => item.game_id), { country, currency });

        res.status(200).json(items.map((item) => ({
            ...item,
            title: summaries[item.game_id]?.title || item.game_id,
            cover_image_url: summaries[item.game_id]?.cover_image_url || null,
            best_offer: summaries[item.game_id]?.best_offer || null,
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener la lista de deseados' });
    }
};

const addGame = async (req, res) => {
    const { game_id, priority } = req.body;
    if (!isValidGameId(game_id)) return badRequest(res, ['game_id no válido']);
    if (priority !== undefined && (!Number.isInteger(priority) || priority < 1)) {
        return badRequest(res, ['priority debe ser un entero >= 1']);
    }
    try {
        // Sin prioridad explícita el juego se añade al final de la lista
        const query = `
            INSERT INTO wishlists (user_id, game_id, priority)
            VALUES ($1, $2, COALESCE($3, (SELECT COALESCE(MAX(priority), 0) + 1 FROM wishlists WHERE user_id = $1)))
            ON CONFLICT (user_id, game_id) DO UPDATE SET priority = COALESCE($3, wishlists.priority)
            RETURNING game_id, priority, added_at
        `;
        const { rows } = await pool.query(query, [req.user.userId, game_id, priority ?? null]);
        res.status(201).json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al añadir el juego a la lista' });
    }
};

// PATCH /me/wishlist/reorder  body: { game_ids: [...] } en el nuevo orden de preferencia
const reorder = async (req, res) => {
    const { game_ids } = req.body;
    if (!Array.isArray(game_ids) || game_ids.length === 0 || !game_ids.every(isValidGameId)) {
        return badRequest(res, ['game_ids debe ser un array no vacío de identificadores']);
    }
    if (new Set(game_ids).size !== game_ids.length) return badRequest(res, ['game_ids contiene duplicados']);

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT game_id FROM wishlists WHERE user_id = $1', [req.user.userId]);
        const current = new Set(rows.map((row) => row.game_id));
        if (current.size !== game_ids.length || !game_ids.every((id) => current.has(id))) {
            await client.query('ROLLBACK');
            return badRequest(res, ['game_ids debe contener exactamente los juegos de la lista']);
        }
        await client.query(
            `UPDATE wishlists w SET priority = o.position
             FROM unnest($2::varchar[]) WITH ORDINALITY AS o(game_id, position)
             WHERE w.user_id = $1 AND w.game_id = o.game_id`,
            [req.user.userId, game_ids]
        );
        await client.query('COMMIT');
        res.status(200).json({ message: 'Lista reordenada', game_ids });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error(error);
        res.status(500).json({ error: 'Error al reordenar la lista' });
    } finally {
        client.release();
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
        console.error(error);
        res.status(500).json({ error: 'Error al eliminar el juego' });
    }
};

module.exports = { getWishlist, addGame, reorder, removeGame };
