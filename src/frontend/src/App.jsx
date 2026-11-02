import React, { useState, useEffect } from 'react';
import axios from 'axios';
import SearchBar from './components/SearchBar';
import UserProfile from './components/UserProfile';
import Auth from './components/Auth';
import { useTranslation } from 'react-i18next';

function App() {
  const { t } = useTranslation();
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('search');

  // Configurar interceptor de Axios para inyectar el token JWT automáticamente
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      setUser({ logged: true });
    }

    const interceptor = axios.interceptors.request.use(config => {
      const currentToken = localStorage.getItem('token');
      if (currentToken) {
        config.headers.Authorization = `Bearer ${currentToken}`;
      }
      return config;
    });

    return () => axios.interceptors.request.eject(interceptor);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  if (!user) {
    return <Auth onLoginSuccess={(userData) => setUser(userData)} />;
  }

  return (
    <div style={{ padding: '2rem', fontFamily: 'sans-serif', maxWidth: '900px', margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '2px solid #eee', paddingBottom: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, color: '#2c3e50' }}>{t('app.title')}</h1>
          <p style={{ margin: 0, color: '#7f8c8d' }}>{t('app.subtitle')}</p>
        </div>
        <nav style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <button 
            onClick={() => setActiveTab('search')}
            style={{ 
              padding: '0.5rem 1rem', cursor: 'pointer', borderRadius: '4px', border: 'none',
              backgroundColor: activeTab === 'search' ? '#2c3e50' : '#ecf0f1',
              color: activeTab === 'search' ? '#fff' : '#2c3e50', fontWeight: 'bold'
            }}
          >
            {t('app.tab_search')}
          </button>
          <button 
            onClick={() => setActiveTab('profile')}
            style={{ 
              padding: '0.5rem 1rem', cursor: 'pointer', borderRadius: '4px', border: 'none',
              backgroundColor: activeTab === 'profile' ? '#2c3e50' : '#ecf0f1',
              color: activeTab === 'profile' ? '#fff' : '#2c3e50', fontWeight: 'bold'
            }}
          >
            {t('app.tab_profile')}
          </button>
          <button 
            onClick={handleLogout}
            style={{ padding: '0.5rem 1rem', cursor: 'pointer', borderRadius: '4px', border: 'none', backgroundColor: '#e74c3c', color: '#fff', fontWeight: 'bold' }}
          >
            {t('app.logout')}
          </button>
        </nav>
      </header>
      
      <main>
        {activeTab === 'search' ? <SearchBar /> : <UserProfile />}
      </main>
    </div>
  );
}

export default App;