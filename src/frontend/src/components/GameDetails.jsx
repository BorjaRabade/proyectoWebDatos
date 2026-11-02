import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from 'react-i18next';

const GameDetails = ({ game, onBack }) => {
  const { t, i18n } = useTranslation();
  const [metadata, setMetadata] = useState(null);
  const [prices, setPrices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [targetPrice, setTargetPrice] = useState('');

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';
        
        // Obtener el idioma del estado global i18n
        const userLang = i18n.language || 'es';

        // Ejecutar las llamadas a Python de forma concurrente
        const [metaRes, pricesRes] = await Promise.all([
          axios.get(`${apiUrl}/api/v1/metadata/${game.title}?lang=${userLang}`),
          axios.get(`${apiUrl}/api/v1/prices/${game.game_id}`)
        ]);
        
        setMetadata(metaRes.data.data);
        
        // Formatear las fechas para que queden limpias en la gráfica
        const formattedPrices = pricesRes.data.map(p => ({
          ...p,
          date: new Date(p.capture_date).toLocaleDateString(),
          price_val: parseFloat(p.actual_price)
        }));
        setPrices(formattedPrices);
        
      } catch (error) {
        console.error("Error cargando detalles:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [game, i18n.language]);

  const addToWishlist = async () => {
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';
      await axios.post(`${apiUrl}/api/v1/users/me/wishlist`, {
        game_id: game.game_id,
        priority: 1
      });
      alert(t('game_details.msg_wishlist_ok'));
    } catch (error) {
      console.error("Error al añadir a la lista:", error);
      alert(t('game_details.msg_wishlist_err'));
    }
  };

  const createAlert = async (e) => {
    e.preventDefault();
    if (!targetPrice) return;
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';
      await axios.post(`${apiUrl}/api/v1/users/me/alerts`, {
        game_id: game.game_id,
        target_price: parseFloat(targetPrice)
      });
      alert(t('game_details.msg_alert_ok', { price: targetPrice }));
      setTargetPrice('');
    } catch (error) {
      console.error("Error al crear la alerta:", error);
      alert(t('game_details.msg_alert_err'));
    }
  };

  if (loading) return <p style={{ textAlign: 'center' }}>{t('game_details.loading', { title: game.title })}</p>;

  return (
    <div style={{ marginTop: '1rem', border: '1px solid #ddd', padding: '2rem', borderRadius: '8px', backgroundColor: '#fff' }}>
      <button onClick={onBack} style={{ marginBottom: '1rem', padding: '0.5rem 1rem', cursor: 'pointer' }}>
        {t('game_details.btn_back')}
      </button>
      
      {/* CABECERA Y BOTONES DE ACCIÓN */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '2rem' }}>
        <h2 style={{ margin: 0 }}>{game.title}</h2>
        
        <button onClick={addToWishlist} style={{ backgroundColor: '#f1c40f', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
          {t('game_details.btn_wishlist')}
        </button>
        
        <form onSubmit={createAlert} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginLeft: 'auto' }}>
          <label style={{ fontWeight: 'bold' }}>{t('game_details.alert_label')}</label>
          <input 
            type="number" 
            step="0.01" 
            value={targetPrice} 
            onChange={(e) => setTargetPrice(e.target.value)} 
            placeholder={t('game_details.alert_ph')}
            style={{ padding: '0.4rem', width: '90px', borderRadius: '4px', border: '1px solid #ccc' }}
          />
          <button type="submit" style={{ backgroundColor: '#e67e22', color: 'white', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
            {t('game_details.btn_alert')}
          </button>
        </form>
      </div>

      {/* SECCIÓN 1: METADATOS */}
      <div style={{ display: 'flex', gap: '2rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
        {metadata?.cover_url && (
          <img src={metadata.cover_url} alt={game.title} style={{ width: '200px', borderRadius: '8px', objectFit: 'cover' }} />
        )}
        <div style={{ flex: 1 }}>
          <p><strong>{t('game_details.release')}</strong> {metadata?.release_date}</p>
          <p>
            <strong>{t('game_details.genres')}</strong>{' '}
            {metadata?.genres && metadata.genres.length > 0
              ? metadata.genres.join(', ')
              : t('game_details.no_genres')}
          </p>
          <p><strong>{t('game_details.rating')}</strong> {metadata?.external_rating} / 5</p>
          <p style={{ lineHeight: '1.5', color: '#444' }}>{metadata?.synopsis}</p>
        </div>
      </div>

      {/* SECCIÓN 2: GRÁFICA DE HISTÓRICO */}
      <h3>{t('game_details.history_title')}</h3>
      {prices.length > 0 ? (
        <div style={{ width: '100%', height: 300, marginBottom: '2rem' }}>
          <ResponsiveContainer>
            <LineChart data={prices} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="price_val" name="Precio" stroke="#8884d8" strokeWidth={3} activeDot={{ r: 8 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p style={{ color: '#666' }}>{t('game_details.history_empty')}</p>
      )}

      {/* SECCIÓN 3: TABLA COMPARATIVA */}
      <h3>{t('game_details.offers_title')}</h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
        <thead>
          <tr style={{ backgroundColor: '#f4f4f9', borderBottom: '2px solid #ddd' }}>
            <th style={{ padding: '0.75rem' }}>{t('game_details.th_shop')}</th>
            <th style={{ padding: '0.75rem' }}>{t('game_details.th_format')}</th>
            <th style={{ padding: '0.75rem' }}>{t('game_details.th_currency')}</th>
            <th style={{ padding: '0.75rem' }}>{t('game_details.th_price')}</th>
          </tr>
        </thead>
        <tbody>
          {prices.map((p, index) => (
            <tr key={index} style={{ borderBottom: '1px solid #eee' }}>
              <td style={{ padding: '0.75rem' }}><strong>{p.shop}</strong></td>
              <td style={{ padding: '0.75rem' }}>{p.format}</td>
              <td style={{ padding: '0.75rem' }}>{p.currency}</td>
              <td style={{ padding: '0.75rem', color: '#2ecc71', fontWeight: 'bold' }}>{p.actual_price}</td>
            </tr>
          ))}
          {prices.length === 0 && (
            <tr><td colSpan="4" style={{ padding: '1rem', textAlign: 'center' }}>{t('game_details.no_offers')}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default GameDetails;