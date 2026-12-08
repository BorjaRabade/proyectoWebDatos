import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usersApi } from '../api';
import { useAuth } from '../context/AuthContext';

const NOTIFICATIONS_POLL_MS = 60000;

const NAV_ITEMS = [
  { route: 'home', path: '#/', icon: '⌂', label: 'nav.home' },
  { route: 'wishlist', path: '#/wishlist', icon: '♡', label: 'nav.wishlist' },
  { route: 'assistant', path: '#/assistant', icon: '✦', label: 'nav.assistant' },
  { route: 'alerts', path: '#/alerts', icon: '🔔', label: 'nav.alerts' },
  { route: 'upcoming', path: '#/upcoming', icon: '📅', label: 'nav.upcoming' },
  { route: 'settings', path: '#/settings', icon: '⚙', label: 'nav.settings' },
];

const Layout = ({ route, children }) => {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => usersApi.getNotifications()
      .then((result) => active && setUnread(result.unread))
      .catch(() => {});
    load();
    const timer = setInterval(load, NOTIFICATIONS_POLL_MS);
    return () => { active = false; clearInterval(timer); };
  }, [route]);

  return (
    <div className="layout">
      <aside className="sidebar">
        <a href="#/" className="brand">
          <span className="brand-logo" aria-hidden="true">🎮</span>
          <span>TuScrap</span>
        </a>
        <nav aria-label={t('nav.main')}>
          {NAV_ITEMS.map((item) => (
            <a key={item.route} href={item.path}
               className={`nav-link ${route.name === item.route ? 'active' : ''}`}
               aria-current={route.name === item.route ? 'page' : undefined}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{t(item.label)}</span>
              {item.route === 'alerts' && unread > 0 && (
                <span className="badge" aria-label={t('alerts.unread', { count: unread })}>{unread}</span>
              )}
            </a>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="user-name" title={user?.email || user?.display_name}>{user?.email || user?.display_name}</span>
          <button className="btn btn-ghost" onClick={logout}>{t('nav.logout')}</button>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
};

export default Layout;
