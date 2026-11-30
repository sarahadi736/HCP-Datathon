-- ATNM — schéma de la plateforme de mise en relation
-- Snapshot autonome Cloudflare D1 (SQLite), aligné sur les rôles actuels.
-- Pour la base de l'application, utiliser worker/migrations/ depuis la racine du dépôt.
-- Aucune donnée personnelle n'est dupliquée hors de ces tables ; le CV vit dans R2.

CREATE TABLE utilisateurs (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('candidat', 'recruteur', 'admin')),
  mot_de_passe TEXT NOT NULL,
  photo_cle TEXT,
  photo_nom TEXT,
  photo_type TEXT,
  photo_taille INTEGER,
  cree_le TEXT NOT NULL,
  derniere_connexion TEXT,
  actif INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE sessions (
  jeton TEXT PRIMARY KEY,              -- SHA-256 du jeton remis au navigateur
  utilisateur_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  cree_le TEXT NOT NULL,
  expire_le TEXT NOT NULL,
  agent TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_sessions_utilisateur ON sessions(utilisateur_id);
CREATE INDEX idx_sessions_expiration ON sessions(expire_le);

-- Profil candidat : une ligne par compte candidat.
CREATE TABLE candidats (
  id TEXT PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
  prenom TEXT NOT NULL DEFAULT '',
  nom TEXT NOT NULL DEFAULT '',
  telephone TEXT NOT NULL DEFAULT '',
  ville TEXT NOT NULL DEFAULT '',
  province TEXT NOT NULL DEFAULT '',
  situation_professionnelle TEXT NOT NULL DEFAULT '',
  categorie TEXT NOT NULL DEFAULT '',
  niveau_etudes TEXT NOT NULL DEFAULT '',
  diplome TEXT NOT NULL DEFAULT '',
  specialite TEXT NOT NULL DEFAULT '',
  annees_experience INTEGER NOT NULL DEFAULT 0,
  experiences TEXT NOT NULL DEFAULT '[]',   -- JSON [{poste, organisation, debut, fin, description}]
  competences TEXT NOT NULL DEFAULT '[]',   -- JSON [libellé, ...]
  langues TEXT NOT NULL DEFAULT '[]',       -- JSON [{langue, niveau}]
  types_emploi TEXT NOT NULL DEFAULT '[]',  -- JSON [CDI, CDD, stage, alternance, freelance]
  secteurs TEXT NOT NULL DEFAULT '[]',      -- JSON [code secteur, ...]
  preferences_professionnelles TEXT NOT NULL DEFAULT '',
  disponibilite TEXT NOT NULL DEFAULT '',
  cv_cle TEXT,                              -- clé R2, jamais exposée au client
  cv_nom TEXT,
  cv_type TEXT,
  cv_taille INTEGER,
  photo_cle TEXT,
  photo_nom TEXT,
  photo_type TEXT,
  photo_taille INTEGER,
  partage_profil INTEGER NOT NULL DEFAULT 0,     -- CVthèque : opt-in explicite, jamais par défaut
  partage_email INTEGER NOT NULL DEFAULT 0,
  partage_telephone INTEGER NOT NULL DEFAULT 0,
  partage_photo INTEGER NOT NULL DEFAULT 0,
  consentement_le TEXT,
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);
CREATE INDEX idx_candidats_province ON candidats(province);
CREATE INDEX idx_candidats_categorie ON candidats(categorie);
CREATE INDEX idx_candidats_partage ON candidats(partage_profil);

CREATE TABLE entreprises (
  id TEXT PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
  nom TEXT NOT NULL,
  secteur TEXT NOT NULL DEFAULT '',
  ville TEXT NOT NULL DEFAULT '',
  adresse TEXT NOT NULL DEFAULT '',
  identifiant_legal TEXT NOT NULL DEFAULT '',
  representant TEXT NOT NULL DEFAULT '',
  telephone TEXT NOT NULL DEFAULT '',
  email_pro TEXT NOT NULL DEFAULT '',
  site_web TEXT NOT NULL DEFAULT '',
  taille TEXT NOT NULL DEFAULT '',
  statut TEXT NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente', 'verifiee', 'refusee')),
  motif TEXT NOT NULL DEFAULT '',
  verifie_le TEXT,
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);

CREATE TABLE offres (
  id TEXT PRIMARY KEY,
  entreprise_id TEXT NOT NULL REFERENCES entreprises(id) ON DELETE CASCADE,
  titre TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  type_contrat TEXT NOT NULL DEFAULT 'CDI',
  secteur TEXT NOT NULL DEFAULT '',
  metier_code TEXT NOT NULL DEFAULT '',
  ville TEXT NOT NULL DEFAULT '',
  province TEXT NOT NULL DEFAULT '',
  niveau_requis TEXT NOT NULL DEFAULT '',
  experience_min INTEGER NOT NULL DEFAULT 0,
  competences TEXT NOT NULL DEFAULT '[]',
  salaire TEXT NOT NULL DEFAULT '',
  places INTEGER NOT NULL DEFAULT 1,
  statut TEXT NOT NULL DEFAULT 'publiee' CHECK (statut IN ('brouillon', 'publiee', 'cloturee')),
  cree_le TEXT NOT NULL,
  expire_le TEXT
);
CREATE INDEX idx_offres_statut ON offres(statut);
CREATE INDEX idx_offres_entreprise ON offres(entreprise_id);

CREATE TABLE candidatures (
  id TEXT PRIMARY KEY,
  offre_id TEXT NOT NULL REFERENCES offres(id) ON DELETE CASCADE,
  candidat_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '',
  statut TEXT NOT NULL DEFAULT 'recue'
    CHECK (statut IN ('recue', 'etudiee', 'entretien', 'acceptee', 'refusee')),
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL,
  UNIQUE (offre_id, candidat_id)
);
CREATE INDEX idx_candidatures_candidat ON candidatures(candidat_id);
CREATE INDEX idx_candidatures_offre ON candidatures(offre_id);

CREATE TABLE contacts (
  id TEXT PRIMARY KEY,
  entreprise_id TEXT NOT NULL REFERENCES entreprises(id) ON DELETE CASCADE,
  candidat_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'envoyee' CHECK (statut IN ('envoyee', 'lue', 'acceptee', 'refusee')),
  cree_le TEXT NOT NULL
);

-- Journal d'audit sans données personnelles : acteur pseudonymisé, action, cible technique.
CREATE TABLE journal (
  id TEXT PRIMARY KEY,
  acteur_id TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  cible TEXT NOT NULL DEFAULT '',
  meta TEXT NOT NULL DEFAULT '{}',
  cree_le TEXT NOT NULL
);
CREATE INDEX idx_journal_cree ON journal(cree_le);
