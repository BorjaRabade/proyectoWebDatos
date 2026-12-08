import client from './client';

const data = (promise) => promise.then((response) => response.data);

export const authApi = {
  login: (email, password) => data(client.post('/api/v1/auth/login', { email, password })),
  register: (email, password) => data(client.post('/api/v1/auth/register', { email, password })),
  me: () => data(client.get('/api/v1/auth/me')),
  steamLoginUrl: () => `${import.meta.env.VITE_API_URL || ''}/api/v1/auth/steam`,
};

export const usersApi = {
  getPreferences: () => data(client.get('/api/v1/users/me/preferences')),
  updatePreferences: (preferences) => data(client.put('/api/v1/users/me/preferences', preferences)),
  getWishlist: () => data(client.get('/api/v1/users/me/wishlist')),
  addToWishlist: (gameId) => data(client.post('/api/v1/users/me/wishlist', { game_id: gameId })),
  reorderWishlist: (gameIds) => data(client.patch('/api/v1/users/me/wishlist/reorder', { game_ids: gameIds })),
  removeFromWishlist: (gameId) => data(client.delete(`/api/v1/users/me/wishlist/${encodeURIComponent(gameId)}`)),
  getAlerts: () => data(client.get('/api/v1/users/me/alerts')),
  createAlert: (gameId, targetPrice) => data(client.post('/api/v1/users/me/alerts', { game_id: gameId, target_price: targetPrice })),
  deleteAlert: (alertId) => data(client.delete(`/api/v1/users/me/alerts/${alertId}`)),
  getNotifications: () => data(client.get('/api/v1/users/me/notifications')),
  markNotificationRead: (id) => data(client.patch(`/api/v1/users/me/notifications/${id}/read`)),
  markAllNotificationsRead: () => data(client.post('/api/v1/users/me/notifications/read-all')),
};

export const gamesApi = {
  search: (q, genre) => data(client.get('/api/v1/games/search', { params: { q, genre: genre || undefined } })),
  genres: () => data(client.get('/api/v1/games/genres')),
  trending: (country, currency) => data(client.get('/api/v1/games/trending', { params: { country, currency } })),
  upcoming: (country, currency) => data(client.get('/api/v1/games/upcoming/compare', { params: { country, currency } })),
  get: (gameId, lang) => data(client.get(`/api/v1/games/${encodeURIComponent(gameId)}`, { params: { lang } })),
  prices: (gameId, { country, currency, format, refresh }) =>
    data(client.get(`/api/v1/games/${encodeURIComponent(gameId)}/prices`, {
      params: { country, currency, format: format || undefined, refresh: refresh || undefined },
    })),
  history: (gameId, country, currency) =>
    data(client.get(`/api/v1/games/${encodeURIComponent(gameId)}/history`, { params: { country, currency } })),
};

export const aiApi = {
  optimizeBudget: (body) => data(client.post('/api/v1/ai/budget-optimizer', body)),
  assistant: (messages) => data(client.post('/api/v1/ai/assistant', { messages })),
};
