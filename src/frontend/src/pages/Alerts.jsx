import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usersApi } from '../api';
import { errorMessage } from '../api/client';
import { formatDate, formatPrice } from '../utils/format';

const Alerts = () => {
  const { t, i18n } = useTranslation();
  const [alerts, setAlerts] = useState(null);
  const [notifications, setNotifications] = useState({ unread: 0, items: [] });
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([usersApi.getAlerts(), usersApi.getNotifications()])
      .then(([alertsResult, notificationsResult]) => {
        setAlerts(alertsResult);
        setNotifications(notificationsResult);
      })
      .catch(() => { setAlerts([]); setError(t('common.error')); });
  }, [t]);

  const removeAlert = async (alertId) => {
    try {
      await usersApi.deleteAlert(alertId);
      setAlerts((current) => current.filter((a) => a.id !== alertId));
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };

  const markAllRead = async () => {
    await usersApi.markAllNotificationsRead();
    setNotifications((current) => ({
      unread: 0,
      items: current.items.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })),
    }));
  };

  const markRead = async (notification) => {
    if (notification.read_at) return;
    await usersApi.markNotificationRead(notification.id);
    setNotifications((current) => ({
      unread: Math.max(0, current.unread - 1),
      items: current.items.map((n) => (n.id === notification.id ? { ...n, read_at: new Date().toISOString() } : n)),
    }));
  };

  if (alerts === null) return <p className="page muted">{t('common.loading')}</p>;

  return (
    <div className="page">
      <h1>{t('alerts.title')}</h1>
      {error && <p className="error">{error}</p>}

      <section className="card">
        <div className="section-header">
          <h2>{t('alerts.notifications_title')}</h2>
          {notifications.unread > 0 && <button className="btn btn-ghost" onClick={markAllRead}>{t('alerts.mark_all_read')}</button>}
        </div>
        {notifications.items.length === 0 ? <p className="muted">{t('alerts.notifications_empty')}</p> : (
          <ul className="plain-list">
            {notifications.items.map((n) => (
              <li key={n.id} className={n.read_at ? '' : 'unread'}>
                <span>
                  {!n.read_at && <span className="dot" aria-label={t('alerts.new')} />}
                  {t('alerts.notification_text', {
                    title: n.game_title || n.game_id,
                    price: formatPrice(n.price, n.currency, i18n.language),
                    shop: n.shop,
                  })}
                  <span className="muted small"> · {formatDate(n.created_at, i18n.language, { dateStyle: 'short', timeStyle: 'short' })}</span>
                </span>
                {n.url && <a className="btn btn-small" href={n.url} target="_blank" rel="noopener noreferrer"
                             onClick={() => markRead(n)}>{t('alerts.view_offer')}</a>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>{t('alerts.my_alerts')}</h2>
        {alerts.length === 0 ? <p className="muted">{t('alerts.empty')}</p> : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>{t('alerts.game')}</th>
                  <th className="num">{t('alerts.target')}</th>
                  <th>{t('alerts.status')}</th>
                  <th><span className="sr-only">{t('alerts.remove')}</span></th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.id}>
                    <td><a href={`#/game/${encodeURIComponent(alert.game_id)}`}>{alert.title || alert.game_id}</a></td>
                    <td className="num">{formatPrice(alert.target_price, alert.currency, i18n.language)}</td>
                    <td>
                      {alert.triggered_at
                        ? <span className="status status-good">✓ {t('alerts.triggered')}</span>
                        : <span className="status">● {t('alerts.active')}</span>}
                    </td>
                    <td><button className="btn btn-small danger" onClick={() => removeAlert(alert.id)}>{t('alerts.remove')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default Alerts;
