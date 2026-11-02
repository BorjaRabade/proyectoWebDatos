import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { aiApi, usersApi } from '../api';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatPrice } from '../utils/format';

const BudgetOptimizer = ({ wishlist }) => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [budget, setBudget] = useState(user.monthly_budget || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const money = (value) => formatPrice(value, user.currency, i18n.language);

  const optimize = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      setResult(await aiApi.optimizeBudget({
        budget: Number(budget),
        currency: user.currency,
        country: user.country,
        items: wishlist.map((item) => ({ game_id: item.game_id, priority: item.priority })),
      }));
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    } finally {
      setLoading(false);
    }
  };

  const spentPercent = result ? Math.min(100, (result.total / result.budget) * 100) : 0;

  return (
    <section className="card">
      <h2>{t('wishlist.optimizer_title')}</h2>
      <p className="muted">{t('wishlist.optimizer_help')}</p>
      <form className="inline-form" onSubmit={optimize}>
        <label htmlFor="budget">{t('wishlist.budget')}</label>
        <input id="budget" type="number" min="1" step="0.01" required value={budget}
               onChange={(e) => setBudget(e.target.value)} />
        <span className="muted">{user.currency}</span>
        <button className="btn btn-primary" disabled={loading || wishlist.length === 0}>
          {loading ? t('wishlist.optimizing') : t('wishlist.btn_optimize')}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      {result && (
        <div className="optimizer-result">
          <div className="stat-row">
            <div className="stat"><span className="muted small">{t('wishlist.total')}</span><strong>{money(result.total)}</strong></div>
            <div className="stat"><span className="muted small">{t('wishlist.remaining')}</span><strong>{money(result.remaining)}</strong></div>
          </div>
          <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(spentPercent)}
               aria-label={t('wishlist.total')}>
            <div className="meter-fill" style={{ width: `${spentPercent}%` }} />
          </div>
          <h3>{t('wishlist.selected')}</h3>
          {result.selected.length === 0 ? <p className="muted">{t('wishlist.nothing_fits')}</p> : (
            <ul className="plain-list">
              {result.selected.map((item) => (
                <li key={item.game_id}>
                  <a href={`#/game/${encodeURIComponent(item.game_id)}`}>{item.title}</a>
                  <span>{money(item.offer.converted_price)} · <span className="muted">{item.offer.shop}</span></span>
                </li>
              ))}
            </ul>
          )}
          {result.not_selected.length > 0 && (
            <p className="muted small">{t('wishlist.not_selected')}: {result.not_selected.map((i) => i.title).join(', ')}</p>
          )}
          {result.without_price.length > 0 && (
            <p className="muted small">{t('wishlist.without_price')}: {result.without_price.join(', ')}</p>
          )}
        </div>
      )}
    </section>
  );
};

const Wishlist = () => {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    usersApi.getWishlist().then(setItems).catch(() => { setItems([]); setError(t('common.error')); });
  }, [t]);

  const move = async (index, delta) => {
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(index + delta, 0, moved);
    const withPriorities = reordered.map((item, i) => ({ ...item, priority: i + 1 }));
    const previous = items;
    setItems(withPriorities); // actualización optimista
    try {
      await usersApi.reorderWishlist(withPriorities.map((item) => item.game_id));
    } catch (err) {
      setItems(previous);
      setError(errorMessage(err, t('common.error')));
    }
  };

  const remove = async (gameId) => {
    try {
      await usersApi.removeFromWishlist(gameId);
      setItems((current) => current.filter((item) => item.game_id !== gameId));
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };

  if (items === null) return <p className="page muted">{t('common.loading')}</p>;

  return (
    <div className="page">
      <h1>{t('wishlist.title')}</h1>
      {error && <p className="error">{error}</p>}
      <div className="two-columns wide-left">
        <section className="card">
          {items.length === 0 ? <p className="muted">{t('wishlist.empty')}</p> : (
            <ol className="wishlist">
              {items.map((item, index) => (
                <li key={item.game_id} className="wishlist-item">
                  <span className="rank">{index + 1}</span>
                  {item.cover_image_url
                    ? <img src={item.cover_image_url} alt="" className="thumb" loading="lazy" />
                    : <div className="thumb cover-placeholder" aria-hidden="true">🎮</div>}
                  <div className="wishlist-info">
                    <a href={`#/game/${encodeURIComponent(item.game_id)}`}><strong>{item.title}</strong></a>
                    <span className="muted small">{t('wishlist.added')} {formatDate(item.added_at, i18n.language)}</span>
                  </div>
                  <div className="wishlist-price">
                    {item.best_offer
                      ? <><strong className="price">{formatPrice(item.best_offer.converted_price, item.best_offer.converted_currency, i18n.language)}</strong>
                          <span className="muted small">{item.best_offer.shop}</span></>
                      : <span className="muted small">{t('wishlist.no_price')}</span>}
                  </div>
                  <div className="wishlist-actions">
                    <button className="btn btn-icon" onClick={() => move(index, -1)} disabled={index === 0}
                            aria-label={t('wishlist.move_up')} title={t('wishlist.move_up')}>↑</button>
                    <button className="btn btn-icon" onClick={() => move(index, 1)} disabled={index === items.length - 1}
                            aria-label={t('wishlist.move_down')} title={t('wishlist.move_down')}>↓</button>
                    <button className="btn btn-icon danger" onClick={() => remove(item.game_id)}
                            aria-label={t('wishlist.remove')} title={t('wishlist.remove')}>🗑</button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <BudgetOptimizer wishlist={items} />
      </div>
    </div>
  );
};

export default Wishlist;
