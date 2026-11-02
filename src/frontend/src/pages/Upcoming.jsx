import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gamesApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatPrice } from '../utils/format';

const Upcoming = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [games, setGames] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setGames(null);
    gamesApi.upcoming(user.country, user.currency)
      .then(setGames)
      .catch(() => { setGames([]); setError(t('common.error')); });
  }, [user.country, user.currency, t]);

  const money = (value) => formatPrice(value, user.currency, i18n.language);

  return (
    <div className="page">
      <h1>{t('upcoming.title')}</h1>
      <p className="muted">{t('upcoming.subtitle')}</p>
      {error && <p className="error">{error}</p>}
      {games === null ? <p className="muted">{t('upcoming.loading')}</p> : (
        <div className="upcoming-list">
          {games.map((game) => (
            <article key={game.game_id} className="card upcoming-item">
              {game.cover_image_url
                ? <img src={game.cover_image_url} alt="" className="thumb-large" loading="lazy" />
                : <div className="thumb-large cover-placeholder" aria-hidden="true">🎮</div>}
              <div className="upcoming-info">
                <h2><a href={`#/game/${encodeURIComponent(game.game_id)}`}>{game.title}</a></h2>
                <p className="muted small">{t('upcoming.release')}: {formatDate(game.release_date, i18n.language)}</p>
                {game.offers.length === 0 ? <p className="muted">{t('upcoming.no_offers')}</p> : (
                  <ul className="plain-list compact">
                    {game.offers.slice(0, 5).map((offer) => (
                      <li key={`${offer.shop}-${offer.edition}-${offer.region}`}>
                        <span>{offer.shop} · <span className="muted">{offer.edition === 'Standard' ? t('game.standard') : offer.edition}</span></span>
                        <a href={offer.url} target="_blank" rel="noopener noreferrer"><strong>{money(offer.converted_price)}</strong></a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {game.best_offer && (
                <div className="upcoming-best">
                  <span className="muted small">{t('upcoming.preorder_from')}</span>
                  <strong className="price big">{money(game.best_offer.converted_price)}</strong>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default Upcoming;
