const pool = require('../config/db');
const { isValidUuid } = require('../utils/validation');

const toNotification = (row) => ({ ...row, price: Number(row.price) });

const getNotifications = async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT id, alert_id, game_id, game_title, price, currency, shop, url, created_at, read_at
             FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
            [req.user.userId]
        );
        res.status(200).json({
            unread: rows.filter((row) => !row.read_at).length,
            items: rows.map(toNotification),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener las notificaciones' });
    }
};

const markAsRead = async (req, res) => {
    const { notificationId } = req.params;
    if (!isValidUuid(notificationId)) return res.status(404).json({ error: 'Notificación no encontrada' });
    try {
        const { rows } = await pool.query(
            `UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
             WHERE id = $1 AND user_id = $2 RETURNING id`,
            [notificationId, req.user.userId]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Notificación no encontrada' });
        res.status(200).json({ message: 'Notificación marcada como leída' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar la notificación' });
    }
};

const markAllAsRead = async (req, res) => {
    try {
        await pool.query(
            'UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND read_at IS NULL',
            [req.user.userId]
        );
        res.status(200).json({ message: 'Notificaciones marcadas como leídas' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar las notificaciones' });
    }
};

module.exports = { getNotifications, markAsRead, markAllAsRead };
