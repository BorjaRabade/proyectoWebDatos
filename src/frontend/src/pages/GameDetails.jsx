import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gamesApi, usersApi } from '../api';
import { errorMessage } from '../api/client';

// Recharts es la dependencia más pesada: se carga solo al abrir la ficha de un juego
const PriceChart = lazy(() => import('../components/PriceChart'));
import { useAuth } from '../context/AuthContext';
import { formatDate, formatPrice, translateGenre } from '../utils/format';

const GameDetails = ({ gameId }) => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [game, setGame] = useState(null);
  const [prices, setPrices] = useState(null);
  const [history, setHistory] = useState([]);
  const [format, setFormat] = useState('');
  const [status, setStatus] = useState('loading'); // loading | ready | not_found | error
  const [pricesLoading, setPricesLoading] = useState(true);
  const [targetPrice, setTargetPrice] = useState('');
  const [feedback, setFeedback] = useState(null); // { type, text }

  useEffect(() => {
    let active = true;
    setStatus('loading');
    gamesApi.get(gameId, i18n.language)
      .then((result) => { if (active) { setGame(result); setStatus('ready'); } })
      .catch((error) => active && setStatus(error.response?.status === 404 ? 'not_found' : 'error'));
    return () => { active = false; };
  }, [gameId, i18n.language]);

  const loadPrices = useCallback(async (refresh = false) => {
    setPricesLoading(true);
    try {
      const [pricesResult, historyResult] = await Promise.all([
        gamesApi.prices(gameId, { country: user.country, currency: user.currency, format, refresh }),
        gamesApi.history(gameId, user.country, user.currency),
      ]);
      setPrices(pricesResult);
      setHistory(historyResult);
    } catch {
      setPrices({ offers: [] });
    } finally {
      setPricesLoading(false);
    }
  }, [gameId, user.country, user.currency, format]);

  useEffect(() => { loadPrices(); }, [loadPrices]);

  const addToWishlist = async () => {
    try {
      await usersApi.addToWishlist(gameId);
      setFeedback({ type: 'success', text: t('game.wishlist_ok') });
    } catch (error) {
      setFeedback({ type: 'error', text: errorMessage(error, t('game.wishlist_err')) });
    }
  };

  const createAlert = async (event) => {
    event.preventDefault();
    const value = Number(targetPrice);
    if (!(value > 0)) return;
    try {
      await usersApi.createAlert(gameId, value);
      setFeedback({ type: 'success', text: t('game.alert_ok', { price: formatPrice(value, user.currency, i18n.language) }) });
      setTargetPrice('');
    } catch (error) {
      setFeedback({ type: 'error', text: errorMessage(error, t('game.alert_err')) });
    }
  };

  if (status === 'loading') return <p className="page muted">{t('common.loading')}</p>;
  if (status !== 'ready') {
    return (
      <div className="page">
        <a href="#/" className="back-link">← {t('game.back')}</a>
        <p className="error">{status === 'not_found' ? t('game.not_found') : t('common.error')}</p>
      </div>
    );
  }

  const money = (value, currency = user.currency) => formatPrice(value, currency, i18n.language);
  const offers = prices?.offers || [];

  return (
    <div className="page">
      <a href="#/" onClick={(e) => { if (window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
         className="back-link">← {t('game.back')}</a>

      <section className="game-header card">
        {game.cover_image_url && <img className="game-cover" src={game.cover_image_url} alt="" />}
        <div className="game-info">
          <h1>{game.title}</h1>
          <p className="muted">{t('game.release')}: {formatDate(game.release_date, i18n.language)}
            {game.rating ? ` · ★ ${game.rating} / 5` : ''}</p>
          <div className="chips">
            {(game.genres || []).map((g) => <span key={g} className="chip">{translateGenre(t, g)}</span>)}
          </div>
          {game.platforms?.length > 0 && <p className="muted small">{game.platforms.join(' · ')}</p>}
          <button className="btn btn-primary" onClick={addToWishlist}>♡ {t('game.add_wishlist')}</button>
          {feedback && <p className={feedback.type} role="status">{feedback.text}</p>}
        </div>
      </section>

      {game.description && (
        <section className="card">
          <h2>{t('game.synopsis')}</h2>
          <p className="synopsis">{game.description}</p>
        </section>
      )}

      <div className="two-columns">
        <section className="card">
          <div className="section-header">
            <h2>{t('game.offers_title')}</h2>
            <div className="inline-controls">
              <select value={format} onChange={(e) => setFormat(e.target.value)} aria-label={t('game.th_format')}>
                <option value="">{t('game.format_all')}</option>
                <option value="Digital">{t('game.digital')}</option>
                <option value="Physical">{t('game.physical')}</option>
              </select>
              <button className="btn btn-ghost" onClick={() => loadPrices(true)} disabled={pricesLoading}>
                ⟳ {t('game.refresh')}
              </button>
            </div>
          </div>
          {pricesLoading ? <p className="muted">{t('game.loading_prices')}</p> : offers.length === 0 ? (
            <p className="muted">{t('game.no_offers')}</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>{t('game.th_shop')}</th>
                    <th>{t('game.th_edition')}</th>
                    <th>{t('game.th_format')}</th>
                    <th className="num">{t('game.th_price')}</th>
                    <th><span className="sr-only">{t('game.go_store')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {offers.map((offer, index) => (
                    <tr key={`${offer.shop}-${offer.edition}-${offer.format}-${offer.region}`} className={index === 0 ? 'best-row' : ''}>
                      <td><strong>{offer.shop}</strong>{offer.region !== 'GLOBAL' && <span className="muted small"> ({offer.region})</span>}</td>
                      <td>{offer.edition === 'Standard' ? t('game.standard') : offer.edition}</td>
                      <td>{offer.format === 'Physical' ? t('game.physical') : t('game.digital')}</td>
                      <td className="num">
                        <strong>{money(offer.converted_price)}</strong>
                        {offer.discount_percent > 0 && <span className="discount"> -{offer.discount_percent}%</span>}
                        {offer.currency !== user.currency && (
                          <div className="muted small" title={t('game.original_price')}>{money(offer.price, offer.currency)}</div>
                        )}
                      </td>
                      <td>{offer.url && <a className="btn btn-small" href={offer.url} target="_blank" rel="noopener noreferrer">{t('game.go_store')}</a>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {prices?.updated_at && <p className="muted small">{t('game.updated', { date: formatDate(prices.updated_at, i18n.language, { dateStyle: 'short', timeStyle: 'short' }) })}</p>}
        </section>

        <aside className="card">
          <h2>{t('game.alert_title')}</h2>
          <p className="muted">{t('game.alert_help')}</p>
          <form className="alert-form" onSubmit={createAlert}>
            <label className="sr-only" htmlFor="target-price">{t('game.alert_title')}</label>
            <input id="target-price" type="number" min="0.01" step="0.01" value={targetPrice}
                   onChange={(e) => setTargetPrice(e.target.value)} placeholder={t('game.alert_ph')} />
            <span className="muted">{user.currency}</span>
            <button className="btn btn-primary" type="submit">{t('game.btn_alert')}</button>
          </form>
          {prices?.best_offer && (
            <p className="small">{t('game.best_now')}: <strong>{money(prices.best_offer.converted_price)}</strong> ({prices.best_offer.shop})</p>
          )}
        </aside>
      </div>

      <section className="card">
        <h2>{t('game.history_title')}</h2>
        <Suspense fallback={<p className="muted">{t('common.loading')}</p>}>
          <PriceChart history={history} currency={user.currency} />
        </Suspense>
      </section>
    </div>
  );
};

export default GameDetails;
