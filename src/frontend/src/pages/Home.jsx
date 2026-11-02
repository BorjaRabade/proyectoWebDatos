import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gamesApi } from '../api';
import GameCard from '../components/GameCard';
import { useAuth } from '../context/AuthContext';
import { translateGenre } from '../utils/format';

const Home = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [genres, setGenres] = useState([]);
  const [results, setResults] = useState(null); // null = aún no se ha buscado
  const [trending, setTrending] = useState([]);
  const [topRated, setTopRated] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    gamesApi.genres().then(setGenres).catch(() => {});
    gamesApi.trending(user.country, user.currency).then(setTrending).catch(() => {});
    gamesApi.search('', '').then(setTopRated).catch(() => {});
  }, [user.country, user.currency]);

  const runSearch = async (q, g) => {
    setLoading(true);
    setError('');
    try {
      setResults(await gamesApi.search(q, g));
    } catch {
      setError(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (query.trim() || genre) runSearch(query.trim(), genre);
  };

  const handleGenreChange = (event) => {
    setGenre(event.target.value);
    if (results !== null || event.target.value) runSearch(query.trim(), event.target.value);
  };

  return (
    <div className="page">
      <section className="hero">
        <h1>{t('home.search_title')}</h1>
        <form className="search-form" onSubmit={handleSubmit} role="search">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                 placeholder={t('home.placeholder')} aria-label={t('home.placeholder')} />
          <select value={genre} onChange={handleGenreChange} aria-label={t('home.genre')}>
            <option value="">{t('home.all_genres')}</option>
            {genres.map((g) => <option key={g} value={g}>{translateGenre(t, g)}</option>)}
          </select>
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? t('home.searching') : t('home.btn_search')}
          </button>
        </form>
      </section>

      {error && <p className="error">{error}</p>}

      {results !== null ? (
        <section>
          <div className="section-header">
            <h2>{t('home.results')}</h2>
            <button className="btn btn-ghost" onClick={() => { setResults(null); setQuery(''); setGenre(''); }}>
              {t('common.clear')}
            </button>
          </div>
          {results.length === 0
            ? <p className="muted">{t('home.no_results')}</p>
            : <div className="grid">{results.map((game) => <GameCard key={game.game_id} game={game} />)}</div>}
        </section>
      ) : (
        <>
          <section>
            <h2>{t('home.trending')}</h2>
            {trending.length === 0
              ? <p className="muted">{t('home.trending_empty')}</p>
              : <div className="grid">{trending.map((game) => <GameCard key={game.game_id} game={game} />)}</div>}
          </section>
          <section>
            <h2>{t('home.top_rated')}</h2>
            <div className="grid">{topRated.map((game) => <GameCard key={game.game_id} game={game} />)}</div>
          </section>
        </>
      )}
    </div>
  );
};

export default Home;
