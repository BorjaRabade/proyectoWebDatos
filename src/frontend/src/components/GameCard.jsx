import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatPrice, translateGenre } from '../utils/format';

const GameCard = ({ game }) => {
  const { t, i18n } = useTranslation();
  const offer = game.best_offer;

  return (
    <a className="game-card" href={`#/game/${encodeURIComponent(game.game_id)}`}>
      <div className="game-card-cover">
        {game.cover_image_url
          ? <img src={game.cover_image_url} alt="" loading="lazy" />
          : <div className="cover-placeholder" aria-hidden="true">🎮</div>}
        {offer?.discount_percent > 0 && <span className="discount-tag">-{offer.discount_percent}%</span>}
      </div>
      <div className="game-card-body">
        <h3>{game.title}</h3>
        {offer ? (
          <p className="price-line">
            {offer.converted_regular_price > offer.converted_price && (
              <s className="muted">{formatPrice(offer.converted_regular_price, offer.converted_currency, i18n.language)}</s>
            )}
            <strong className="price">{formatPrice(offer.converted_price, offer.converted_currency, i18n.language)}</strong>
            <span className="muted small">{offer.shop}</span>
          </p>
        ) : (
          <p className="muted small">{(game.genres || []).slice(0, 3).map((g) => translateGenre(t, g)).join(' · ')}</p>
        )}
      </div>
    </a>
  );
};

export default GameCard;
