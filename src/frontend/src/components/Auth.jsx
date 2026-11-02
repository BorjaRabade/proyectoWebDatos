import React, { useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const Auth = ({ onLoginSuccess }) => {
  const { t } = useTranslation();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';
    const endpoint = isLogin ? '/api/v1/users/auth/login' : '/api/v1/users/auth/register';

    try {
      const response = await axios.post(`${apiUrl}${endpoint}`, { email, password });
      if (isLogin) {
        localStorage.setItem('token', response.data.token);
        onLoginSuccess(response.data.user);
      } else {
        setSuccess(t('auth.register_success'));
        setIsLogin(true);
      }
    } catch (err) {
      setError(err.response?.data?.error || t('auth.error_unexpected'));
    }
  };

  return (
    <div style={{ maxWidth: '400px', margin: '4rem auto', padding: '2rem', background: '#fff', borderRadius: '8px', border: '1px solid #ddd' }}>
      <h2 style={{ textAlign: 'center', color: '#2c3e50' }}>{isLogin ? t('auth.login_title') : t('auth.register_title')}</h2>
      
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('auth.email')}</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }} />
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('auth.password')}</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }} />
        </div>
        
        {error && <p style={{ color: '#e74c3c', margin: 0 }}>{error}</p>}
        {success && <p style={{ color: '#27ae60', margin: 0 }}>{success}</p>}

        <button type="submit" style={{ padding: '0.75rem', background: '#2c3e50', color: '#fff', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
          {isLogin ? t('auth.btn_login') : t('auth.btn_register')}
        </button>
      </form>

      <p style={{ textAlign: 'center', marginTop: '1rem' }}>
        {isLogin ? t('auth.no_account') : t('auth.has_account')} {' '}
        <span onClick={() => setIsLogin(!isLogin)} style={{ color: '#3498db', cursor: 'pointer', fontWeight: 'bold' }}>
          {isLogin ? t('auth.link_register') : t('auth.link_login')}
        </span>
      </p>
    </div>
  );
};

export default Auth;