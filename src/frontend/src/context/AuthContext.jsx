import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api';
import { AUTH_EXPIRED_EVENT, TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);

const LANG_KEY = 'app_lang';

// El login con Steam vuelve a la SPA con "#token=..." o "#auth_error=steam"
const consumeHashToken = () => {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const token = params.get('token');
  const error = params.get('auth_error');
  if (token || error) {
    window.history.replaceState(null, '', `${window.location.pathname}#/`);
  }
  if (token) localStorage.setItem(TOKEN_KEY, token);
  return error;
};

export const AuthProvider = ({ children }) => {
  const { i18n } = useTranslation();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const applyLanguage = useCallback((language) => {
    if (language && language !== i18n.language) {
      i18n.changeLanguage(language);
      localStorage.setItem(LANG_KEY, language);
    }
  }, [i18n]);

  const loadUser = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      setUser(me);
      applyLanguage(me.language);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyLanguage]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    window.location.hash = '#/';
  }, []);

  useEffect(() => {
    setAuthError(consumeHashToken());
    loadUser();
    window.addEventListener(AUTH_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, logout);
  }, [loadUser, logout]);

  const login = async (email, password) => {
    const result = await authApi.login(email, password);
    localStorage.setItem(TOKEN_KEY, result.token);
    setUser(result.user);
    applyLanguage(result.user.language);
  };

  // Tras guardar preferencias se actualiza el usuario en memoria (país, moneda, idioma...)
  const updateUser = (changes) => {
    setUser((current) => ({ ...current, ...changes }));
    applyLanguage(changes.language);
  };

  return (
    <AuthContext.Provider value={{ user, loading, authError, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
