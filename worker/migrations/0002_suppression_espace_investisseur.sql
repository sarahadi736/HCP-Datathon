-- Suppression de l'espace investisseur.
-- Le Worker n'accepte plus le rôle « investisseur » (ni à l'inscription, ni dans les
-- changements de rôle). Les comptes existants sont convertis en candidats pour rester
-- utilisables ; aucun profil candidat n'est créé si la ligne existe déjà, et aucun
-- consentement n'est accordé implicitement (consentement_le reste NULL).

UPDATE utilisateurs SET role = 'candidat' WHERE role = 'investisseur';

INSERT INTO candidats (id, cree_le, maj_le)
SELECT u.id, u.cree_le, u.cree_le
  FROM utilisateurs u
 WHERE u.role = 'candidat'
   AND NOT EXISTS (SELECT 1 FROM candidats c WHERE c.id = u.id);
