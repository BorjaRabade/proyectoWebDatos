const requireEnv = (name) => {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Falta la variable de entorno obligatoria ${name}`);
    }
    return value;
};

module.exports = {
    port: Number(process.env.PORT) || 3001,
    jwtSecret: requireEnv('JWT_SECRET'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
    internalApiKey: requireEnv('INTERNAL_API_KEY'),
    coreServiceUrl: process.env.CORE_SERVICE_URL || 'http://localhost:3002',
    // URL pública (navegador) usada para el flujo de login con Steam
    publicUrl: (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, ''),
};
