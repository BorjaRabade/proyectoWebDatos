const pool = require('../config/db');
const { isValidGameId, badRequest } = require('../utils/validation');

/**
 * POST /internal/price-updates (llamado por el Core Service tras capturar precios nuevos)
 * body: { game_id, title, best_offers: { EUR: { price, shop, url }, USD: {...}, ... } }
 *
 * Dispara las alertas pendientes cuyo umbral (en su moneda) sea >= al mejor precio actual
 * y crea una notificación para cada usuario afectado.
 */
const processPriceUpdate = async (req, res) => {
    const { game_id, title, best_offers } = req.body;
    if (!isValidGameId(game_id) || typeof best_offers !== 'object' || best_offers === null) {
        return badRequest(res, ['game_id y best_offers son obligatorios']);
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows: alerts } = await client.query(
            `SELECT id, user_id, target_price, currency FROM alerts
             WHERE game_id = $1 AND triggered_at IS NULL FOR UPDATE`,
            [game_id]
        );

        let triggered = 0;
        for (const alert of alerts) {
            const offer = best_offers[alert.currency];
            if (!offer || typeof offer.price !== 'number' || offer.price > Number(alert.target_price)) continue;

            await client.query('UPDATE alerts SET triggered_at = CURRENT_TIMESTAMP WHERE id = $1', [alert.id]);
            await client.query(
                `INSERT INTO notifications (user_id, alert_id, game_id, game_title, price, currency, shop, url)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [alert.user_id, alert.id, game_id, title || null, offer.price, alert.currency, offer.shop || null, offer.url || null]
            );
            triggered += 1;
        }
        await client.query('COMMIT');
        res.status(200).json({ checked: alerts.length, triggered });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error(error);
        res.status(500).json({ error: 'Error al procesar la actualización de precios' });
    } finally {
        client.release();
    }
};

module.exports = { processPriceUpdate };
