import React, { useState } from 'react';
import axios from 'axios';
import GameDetails from './GameDetails';
import { useTranslation } from 'react-i18next';

const SearchBar = () => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedGame, setSelectedGame] = useState(null);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query) return;
    
    setLoading(true);
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';
      const response = await axios.get(`${apiUrl}/api/v1/games/search?q=${query}`);
      setResults(response.data);
      setSelectedGame(null); // Limpiar selección si se hace una nueva búsqueda
    } catch (error) {
      console.error("Error en la búsqueda:", error);
    } finally {
      setLoading(false);
    }
  };

  // Si hay un juego seleccionado, renderizamos su ficha
  if (selectedGame) {
    return <GameDetails game={selectedGame} onBack={() => setSelectedGame(null)} />;
  }

  // Si no, renderizamos el buscador
  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', padding: '1rem' }}>
      <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.5rem' }}>
        <input 
          type="text" 
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('search.placeholder')} 
          style={{ flex: 1, padding: '0.5rem', fontSize: '1rem', borderRadius: '4px', border: '1px solid #ccc' }}
        />
        <button type="submit" disabled={loading} style={{ padding: '0.5rem 1rem', fontSize: '1rem', cursor: 'pointer' }}>
          {loading ? t('search.btn_searching') : t('search.btn_search')}
        </button>
      </form>

      <ul style={{ listStyle: 'none', padding: 0, marginTop: '1rem' }}>
        {results.map((game) => (
          <li 
            key={game.game_id} 
            onClick={() => setSelectedGame(game)}
            style={{ 
              border: '1px solid #eee', 
              padding: '1rem', 
              marginBottom: '0.5rem', 
              borderRadius: '4px', 
              cursor: 'pointer',
              backgroundColor: '#fff',
              transition: 'background-color 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f9f9f9'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#fff'}
          >
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#2c3e50' }}>{game.title}</h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#7f8c8d' }}>
              {t('search.id')} {game.game_id} | {t('search.genres')} {game.genres?.join(', ')}
            </p>
          </li>
        ))}
      </ul>
      
      {results.length === 0 && !loading && query && (
        <p style={{ color: '#666', textAlign: 'center', marginTop: '2rem' }}>{t('search.no_results')}</p>
      )}
    </div>
  );
};

export default SearchBar;