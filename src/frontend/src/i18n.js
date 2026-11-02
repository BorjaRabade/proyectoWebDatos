import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import es from './locales/es.json';
import en from './locales/en.json';
import fr from './locales/fr.json';
import de from './locales/de.json';

const resources = {
  es: { translation: es },
  en: { translation: en },
  fr: { translation: fr },
  de: { translation: de }
};

// Obtenemos el idioma preferido del localStorage si existe, o 'es' por defecto
const savedLanguage = localStorage.getItem('app_lang') || 'es';

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: savedLanguage,
    fallbackLng: 'es',
    interpolation: {
      escapeValue: false // React ya hace escape para prevenir XSS
    }
  });

export default i18n;
