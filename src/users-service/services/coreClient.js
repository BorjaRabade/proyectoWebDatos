const { coreServiceUrl } = require('../config');

/**
 * Pide al Core Service el resumen (título, portada, mejor oferta) de varios juegos.
 * Si el Core no responde se devuelve un objeto vacío para que la wishlist siga funcionando.
 */
const fetchGameSummaries = async (gameIds, { currency, country }) => {
    if (gameIds.length === 0) return {};
    const params = new URLSearchParams({ ids: gameIds.join(','), currency, country });
    try {
        const response = await fetch(`${coreServiceUrl}/api/v1/games/summary?${params}`, {
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (error) {
        console.warn(`No se pudieron obtener los precios del Core Service: ${error.message}`);
        return {};
    }
};

module.exports = { fetchGameSummaries };
