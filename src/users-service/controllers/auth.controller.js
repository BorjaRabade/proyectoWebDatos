const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn, publicUrl } = require('../config');
const { validateCredentials, badRequest } = require('../utils/validation');
const steam = require('../services/steamOpenId');

const STEAM_CALLBACK_PATH = '/api/v1/auth/steam/callback';
// Hash de relleno para que el login tarde lo mismo exista o no el usuario
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

const signToken = (user) => jwt.sign({ userId: user.id, email: user.email }, jwtSecret, { expiresIn: jwtExpiresIn });

const toPublicUser = (user) => ({
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    country: user.country,
    currency: user.currency,
    monthly_budget: Number(user.monthly_budget),
    language: user.language,
});

const register = async (req, res) => {
    const errors = validateCredentials(req.body);
    if (errors.length) return badRequest(res, errors);

    const { email, password } = req.body;
    try {
        const password_hash = await bcrypt.hash(password, 10);
        const { rows } = await pool.query(
            `INSERT INTO users (email, password_hash, country, currency, monthly_budget)
             VALUES ($1, $2, 'ES', 'EUR', 0)
             RETURNING *`,
            [email.toLowerCase(), password_hash]
        );
        res.status(201).json({ message: 'Usuario registrado con éxito', user: toPublicUser(rows[0]) });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ error: 'El correo electrónico ya está registrado' });
        }
        console.error(error);
        res.status(500).json({ error: 'Error en el servidor al registrar' });
    }
};

const login = async (req, res) => {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string') {
        return badRequest(res, ['email y password son obligatorios']);
    }
    try {
        const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
        const user = rows[0];
        // Se compara siempre (aunque no exista el usuario) para no revelar qué emails están registrados
        const isMatch = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
        if (!user || !isMatch) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        res.status(200).json({ message: 'Login exitoso', token: signToken(user), user: toPublicUser(user) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error en el servidor al hacer login' });
    }
};

const me = async (req, res) => {
    try {
        const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.userId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.status(200).json(toPublicUser(rows[0]));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener el usuario' });
    }
};

// GET /api/v1/auth/steam -> redirige a la página de login de Steam
const steamLogin = (req, res) => {
    res.redirect(steam.buildLoginUrl(`${publicUrl}${STEAM_CALLBACK_PATH}`, publicUrl));
};

// GET /api/v1/auth/steam/callback -> Steam vuelve aquí; se emite nuestro JWT y se redirige a la SPA
const steamCallback = async (req, res) => {
    try {
        const steamId = await steam.verifyAssertion(req.query, `${publicUrl}${STEAM_CALLBACK_PATH}`);
        if (!steamId) return res.redirect(`${publicUrl}/#auth_error=steam`);

        const { rows } = await pool.query(
            `INSERT INTO users (steam_id, display_name, country, currency, monthly_budget)
             VALUES ($1, $2, 'ES', 'EUR', 0)
             ON CONFLICT (steam_id) DO UPDATE SET steam_id = EXCLUDED.steam_id
             RETURNING *`,
            [steamId, `Steam ${steamId}`]
        );
        // El token va en el fragmento (#) para que no quede registrado en logs de servidores ni proxies
        res.redirect(`${publicUrl}/#token=${signToken(rows[0])}`);
    } catch (error) {
        console.error('Error en el login con Steam:', error);
        res.redirect(`${publicUrl}/#auth_error=steam`);
    }
};

module.exports = { register, login, me, steamLogin, steamCallback, toPublicUser };
