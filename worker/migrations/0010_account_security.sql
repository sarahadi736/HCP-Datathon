ALTER TABLE utilisateurs ADD COLUMN email_verifie_le TEXT;
ALTER TABLE utilisateurs ADD COLUMN mfa_secret TEXT;
ALTER TABLE utilisateurs ADD COLUMN mfa_secret_attente TEXT;
ALTER TABLE utilisateurs ADD COLUMN mfa_active INTEGER NOT NULL DEFAULT 0;
ALTER TABLE utilisateurs ADD COLUMN mfa_dernier_compteur INTEGER NOT NULL DEFAULT 0;

UPDATE utilisateurs SET email_verifie_le = cree_le WHERE role = 'admin';

ALTER TABLE sessions ADD COLUMN id TEXT;
UPDATE sessions SET id = lower(hex(randomblob(16))) WHERE id IS NULL;
CREATE UNIQUE INDEX idx_sessions_id ON sessions(id);
DELETE FROM sessions;

CREATE TABLE jetons_auth (
  empreinte TEXT PRIMARY KEY,
  utilisateur_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('verification_email', 'reinitialisation', 'mfa_connexion', 'mfa_activation')),
  cree_le TEXT NOT NULL,
  expire_le TEXT NOT NULL,
  utilise_le TEXT
);
CREATE INDEX idx_jetons_auth_user_type ON jetons_auth(utilisateur_id, type);

CREATE TABLE codes_recuperation_mfa (
  utilisateur_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  empreinte TEXT NOT NULL,
  utilise_le TEXT,
  PRIMARY KEY (utilisateur_id, empreinte)
);
