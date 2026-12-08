import React from 'react';
import { useTranslation } from 'react-i18next';
import Layout from './components/Layout';
import { useAuth } from './context/AuthContext';
import { useHashRoute } from './hooks/useHashRoute';
import Alerts from './pages/Alerts';
import Assistant from './pages/Assistant';
import Auth from './pages/Auth';
import GameDetails from './pages/GameDetails';
import Home from './pages/Home';
import Settings from './pages/Settings';
import Upcoming from './pages/Upcoming';
import Wishlist from './pages/Wishlist';

const renderPage = (route) => {
  switch (route.name) {
    case 'game': return <GameDetails key={route.params[0]} gameId={route.params[0]} />;
    case 'wishlist': return <Wishlist />;
    case 'assistant': return <Assistant />;
    case 'alerts': return <Alerts />;
    case 'upcoming': return <Upcoming />;
    case 'settings': return <Settings />;
    default: return <Home />;
  }
};

function App() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const route = useHashRoute();

  if (loading) return <p className="page muted">{t('common.loading')}</p>;
  if (!user) return <Auth />;

  return <Layout route={route}>{renderPage(route)}</Layout>;
}

export default App;
