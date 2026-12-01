CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  utilisateur_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  titre TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  section TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  cle_unique TEXT NOT NULL,
  cree_le TEXT NOT NULL,
  lue_le TEXT,
  UNIQUE (utilisateur_id, cle_unique)
);

CREATE INDEX idx_notifications_utilisateur_date
  ON notifications(utilisateur_id, cree_le DESC);
CREATE INDEX idx_notifications_non_lues
  ON notifications(utilisateur_id, lue_le);

CREATE TABLE notification_config (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);

INSERT INTO notification_config (cle, valeur)
VALUES ('activees_le', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
