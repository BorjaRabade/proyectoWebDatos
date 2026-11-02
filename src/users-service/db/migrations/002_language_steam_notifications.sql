-- Preferencia de idioma (antes solo existía en algunas bases de datos creadas a mano)
ALTER TABLE users ADD COLUMN IF NOT EXISTS language VARCHAR(5) DEFAULT 'es';

-- Login social con Steam: el email deja de ser obligatorio, pero se exige una identidad
ALTER TABLE users ADD COLUMN IF NOT EXISTS steam_id VARCHAR(32) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name VARCHAR(100);
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_identity_chk CHECK (email IS NOT NULL OR steam_id IS NOT NULL);

UPDATE users SET country = 'ES' WHERE country IS NULL;
UPDATE users SET currency = 'EUR' WHERE currency IS NULL;

-- Las alertas guardan la moneda en la que se fijó el umbral y cuándo se dispararon
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'EUR';
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS triggered_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_alerts_pending_game ON alerts (game_id) WHERE triggered_at IS NULL;

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    alert_id UUID REFERENCES alerts(id) ON DELETE SET NULL,
    game_id VARCHAR(255) NOT NULL,
    game_title VARCHAR(255),
    price NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    shop VARCHAR(100),
    url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, created_at DESC);
