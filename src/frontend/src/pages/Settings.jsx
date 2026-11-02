import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usersApi } from '../api';
import { useAuth } from '../context/AuthContext';

const COUNTRIES = ['ES', 'PT', 'FR', 'DE', 'IT', 'GB', 'IE', 'NL', 'BE', 'US', 'CA', 'MX', 'AR', 'BR'];
const CURRENCIES = ['EUR', 'USD', 'GBP'];
const LANGUAGES = ['es', 'en', 'fr', 'de'];

const Settings = () => {
  const { t, i18n } = useTranslation();
  const { updateUser } = useAuth();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  useEffect(() => {
    usersApi.getPreferences().then(setForm).catch(() => setMessage({ type: 'error', text: t('common.error') }));
  }, [t]);

  const countryName = (code) => {
    try {
      return new Intl.DisplayNames([i18n.language], { type: 'region' }).of(code);
    } catch {
      return code;
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const { preferences } = await usersApi.updatePreferences({ ...form, monthly_budget: Number(form.monthly_budget) });
      updateUser(preferences);
      setMessage({ type: 'success', text: t('settings.saved') });
    } catch (error) {
      const details = error.response?.data?.details;
      setMessage({ type: 'error', text: details ? details.join('. ') : t('settings.error') });
    } finally {
      setSaving(false);
    }
  };

  if (!form) return <p className="page muted">{message?.text || t('common.loading')}</p>;

  return (
    <div className="page">
      <h1>{t('settings.title')}</h1>
      <form className="card form-grid" onSubmit={save}>
        <label>
          {t('settings.country')}
          <select name="country" value={form.country || 'ES'} onChange={handleChange}>
            {COUNTRIES.map((code) => <option key={code} value={code}>{countryName(code)} ({code})</option>)}
          </select>
          <span className="muted small">{t('settings.country_help')}</span>
        </label>
        <label>
          {t('settings.currency')}
          <select name="currency" value={form.currency || 'EUR'} onChange={handleChange}>
            {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label>
          {t('settings.budget')}
          <input type="number" name="monthly_budget" min="0" step="0.01" value={form.monthly_budget ?? 0} onChange={handleChange} />
        </label>
        <label>
          {t('settings.language')}
          <select name="language" value={form.language || 'es'} onChange={handleChange}>
            {LANGUAGES.map((code) => <option key={code} value={code}>{t(`settings.lang_${code}`)}</option>)}
          </select>
        </label>
        <div>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? t('settings.saving') : t('settings.btn_save')}
          </button>
          {message && <p className={message.type} role="status">{message.text}</p>}
        </div>
      </form>
    </div>
  );
};

export default Settings;
