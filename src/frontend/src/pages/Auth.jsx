import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';

const Auth = () => {
  const { t } = useTranslation();
  const { login, authError } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(authError ? t('auth.steam_error') : '');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await authApi.register(email, password);
        setSuccess(t('auth.register_success'));
        setIsLogin(true);
      }
    } catch (err) {
      const details = err.response?.data?.details;
      setError(details ? details.join('. ') : errorMessage(err, t('auth.error_unexpected')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="card auth-card">
        <div className="brand brand-large"><span aria-hidden="true">🎮</span> TuScrap</div>
        <p className="muted center">{t('app.tagline')}</p>
        <h1>{isLogin ? t('auth.login_title') : t('auth.register_title')}</h1>

        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            {t('auth.email')}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          <label>
            {t('auth.password')}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
                   autoComplete={isLogin ? 'current-password' : 'new-password'} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          {success && <p className="success" role="status">{success}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {isLogin ? t('auth.btn_login') : t('auth.btn_register')}
          </button>
        </form>

        <div className="divider"><span>{t('auth.or')}</span></div>
        <a className="btn btn-steam" href={authApi.steamLoginUrl()}>{t('auth.steam')}</a>

        <p className="center">
          {isLogin ? t('auth.no_account') : t('auth.has_account')}{' '}
          <button type="button" className="link-button" onClick={() => { setIsLogin(!isLogin); setError(''); }}>
            {isLogin ? t('auth.link_register') : t('auth.link_login')}
          </button>
        </p>
      </div>
    </main>
  );
};

export default Auth;
