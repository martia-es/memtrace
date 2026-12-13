-- Foto de perfil: la subida a mano manda sobre la del proveedor de identidad. `users.image` sigue siendo la foto
-- efectiva que leen las pantallas; aquí se guarda la subida y la del proveedor para poder volver a ella.
CREATE TABLE IF NOT EXISTS user_avatars (
    user_id        UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    provider_image TEXT,
    upload         BYTEA,
    upload_mime    TEXT,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
