import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const UserProfile = () => {
  const { t, i18n } = useTranslation();
  const [preferences, setPreferences] = useState({ country: '', currency: '', monthly_budget: '' });
  const [wishlist, setWishlist] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      setLoading(true);
      // Peticiones simultáneas al Microservicio de Usuarios para traer todo el perfil
      const [prefRes, wishRes, alertsRes] = await Promise.all([
        axios.get(`${apiUrl}/api/v1/users/me/preferences`),
        axios.get(`${apiUrl}/api/v1/users/me/wishlist`),
        axios.get(`${apiUrl}/api/v1/users/me/alerts`)
      ]);
      setPreferences(prefRes.data);
      localStorage.setItem('app_lang', prefRes.data.language || 'es');
      setWishlist(wishRes.data);
      setAlerts(alertsRes.data);
    } catch (error) {
      console.error("Error cargando perfil:", error);
    } finally {
      setLoading(false);
    }
  };

  const handlePreferencesChange = (e) => {
    const { name, value } = e.target;
    setPreferences(prev => ({ ...prev, [name]: value }));
  };

  const savePreferences = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await axios.put(`${apiUrl}/api/v1/users/me/preferences`, preferences);
      localStorage.setItem('app_lang', preferences.language || 'es');
      i18n.changeLanguage(preferences.language || 'es');
      setMessage(t('profile.msg_success'));
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      setMessage(t('profile.msg_error'));
    } finally {
      setSaving(false);
    }
  };

  const removeWishlistItem = async (gameId) => {
    try {
      await axios.delete(`${apiUrl}/api/v1/users/me/wishlist/${gameId}`);
      setWishlist(wishlist.filter(item => item.game_id !== gameId));
    } catch (error) {
      console.error("Error eliminando juego de la wishlist:", error);
    }
  };

  const removeAlert = async (alertId) => {
    try {
      await axios.delete(`${apiUrl}/api/v1/users/me/alerts/${alertId}`);
      setAlerts(alerts.filter(a => a.id !== alertId));
    } catch (error) {
      console.error("Error eliminando alerta:", error);
    }
  };

  if (loading) return <p style={{ textAlign: 'center' }}>{t('profile.loading')}</p>;

  return (
    <div>
      <h2 style={{ color: '#2c3e50' }}>{t('profile.title')}</h2>
      
      {/* PANEL DE CONFIGURACIÓN */}
      <div style={{ backgroundColor: '#f9f9f9', padding: '1.5rem', borderRadius: '8px', marginBottom: '2rem', border: '1px solid #eee' }}>
        <h3>{t('profile.config_title')}</h3>
        <form onSubmit={savePreferences} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '400px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('profile.country')}</label>
            <input 
              type="text" 
              name="country" 
              value={preferences.country || ''} 
              onChange={handlePreferencesChange} 
              placeholder={t('profile.country_ph')}
              maxLength="2"
              style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }} 
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('profile.currency')}</label>
            <input 
              type="text" 
              name="currency" 
              value={preferences.currency || ''} 
              onChange={handlePreferencesChange} 
              placeholder={t('profile.currency_ph')}
              style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }} 
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('profile.budget')}</label>
            <input 
              type="number" 
              step="0.01" 
              name="monthly_budget" 
              value={preferences.monthly_budget || ''} 
              onChange={handlePreferencesChange} 
              style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }} 
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('profile.language')}</label>
            <select 
              name="language" 
              value={preferences.language || 'es'} 
              onChange={handlePreferencesChange}
              style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }}
            >
              <option value="es">{t('profile.lang_es')}</option>
              <option value="en">{t('profile.lang_en')}</option>
              <option value="fr">{t('profile.lang_fr')}</option>
              <option value="de">{t('profile.lang_de')}</option>
            </select>
          </div>
          <button type="submit" disabled={saving} style={{ padding: '0.75rem', cursor: 'pointer', backgroundColor: '#3498db', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 'bold' }}>
            {saving ? t('profile.btn_saving') : t('profile.btn_save')}
          </button>
          {message && <p style={{ margin: '0.5rem 0 0 0', color: message.includes('✅') ? '#27ae60' : '#e74c3c' }}>{message}</p>}
        </form>
      </div>

      {/* PANEL DE WISHLIST */}
      <div style={{ backgroundColor: '#fff', border: '1px solid #ddd', padding: '1.5rem', borderRadius: '8px', marginBottom: '2rem' }}>
        <h3>{t('profile.wishlist_title')}</h3>
        {wishlist.length === 0 ? (
          <p style={{ color: '#666' }}>{t('profile.wishlist_empty')}</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {wishlist.map(item => (
              <li key={item.game_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderBottom: '1px solid #eee' }}>
                <div>
                  <strong style={{ fontSize: '1.1rem', color: '#2c3e50' }}>{item.game_id}</strong>
                  <p style={{ margin: '0.2rem 0', fontSize: '0.85rem', color: '#888' }}>
                    {t('profile.wishlist_added')} {new Date(item.added_at).toLocaleDateString()}
                  </p>
                </div>
                <button 
                  onClick={() => removeWishlistItem(item.game_id)} 
                  style={{ padding: '0.5rem 1rem', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                >
                  {t('profile.btn_delete')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* PANEL DE ALERTAS */}
      <div style={{ backgroundColor: '#fff', border: '1px solid #ddd', padding: '1.5rem', borderRadius: '8px' }}>
        <h3>{t('profile.alerts_title')}</h3>
        {alerts.length === 0 ? (
          <p style={{ color: '#666' }}>{t('profile.alerts_empty')}</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {alerts.map(alert => (
              <li key={alert.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderBottom: '1px solid #eee' }}>
                <div>
                  <strong style={{ fontSize: '1.1rem', color: '#2c3e50' }}>{alert.game_id}</strong>
                  <p style={{ margin: '0.2rem 0', color: '#e67e22', fontWeight: 'bold' }}>
                    {t('profile.target_price')} {alert.target_price}
                  </p>
                </div>
                <button 
                  onClick={() => removeAlert(alert.id)} 
                  style={{ padding: '0.5rem 1rem', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                >
                  {t('profile.btn_remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      
    </div>
  );
};

export default UserProfile;