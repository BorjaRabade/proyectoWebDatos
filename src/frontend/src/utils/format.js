export const formatPrice = (value, currency, locale) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(Number(value));
};

export const formatDate = (value, locale, options = { dateStyle: 'medium' }) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale, options).format(date);
};

// Los géneros de RAWG son una lista cerrada: se traducen con i18n y, si falta la clave, se muestra el original
export const translateGenre = (t, genre) => t(`genres.${genre}`, { defaultValue: genre });
