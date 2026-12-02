-- Donnees entierement fictives pour les demonstrations locales et le hackathon.
-- Ne pas executer sur une base distante : les profils sont partageables dans la CVtheque.
-- Mot de passe de tous les comptes de demonstration : ATNM-demo-2026!

INSERT OR IGNORE INTO utilisateurs (id, email, role, mot_de_passe, cree_le, actif) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'amina.demo@example.com', 'candidat', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAAAQ==$czep4/eqs/h1I4wQdetBo4rYiAP+ZwP+MK4+fTKcDS4=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('d0000000-0000-4000-8000-000000000002', 'youssef.demo@example.com', 'candidat', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAAAg==$JiucCecaSPOVzfINfx+53vSWk0bG6EQ/9tNLp/vhmPo=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('d0000000-0000-4000-8000-000000000003', 'salma.demo@example.com', 'candidat', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAAAw==$yTYV4b6XejLH2Avag5WfRD5mzeyTYFhtv7SHIK+fXhw=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('d0000000-0000-4000-8000-000000000004', 'omar.demo@example.com', 'candidat', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAABA==$wV7zoVGkwCAydL616e56rYCLO/8raXZZS6zDZMvAgoU=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('d0000000-0000-4000-8000-000000000005', 'nour.demo@example.com', 'candidat', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAABQ==$QuF1B53qgb/qh2lkFGbQfpHnKnvvxKTcO4/KtsaSXuI=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('e0000000-0000-4000-8000-000000000001', 'recruteur.rif.demo@example.com', 'recruteur', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAABg==$PSn2WEazg2++OHObC+dugApbMOspEVzvg7Vrl+l4ePg=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('e0000000-0000-4000-8000-000000000002', 'recruteur.energie.demo@example.com', 'recruteur', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAABw==$Z8m5jgzxIpwjYozs7Z+FluIL38yZGZjqe7tDRVHeFKA=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1),
  ('e0000000-0000-4000-8000-000000000003', 'recruteur.logistique.demo@example.com', 'recruteur', 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAACA==$niaz5bxveiavV+eMB2uhEyeW2qbjA5eKuo7J2SlKyPs=', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1);

UPDATE utilisateurs SET email_verifie_le = cree_le
WHERE id IN (
  'd0000000-0000-4000-8000-000000000001',
  'd0000000-0000-4000-8000-000000000002',
  'd0000000-0000-4000-8000-000000000003',
  'd0000000-0000-4000-8000-000000000004',
  'd0000000-0000-4000-8000-000000000005',
  'e0000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000002',
  'e0000000-0000-4000-8000-000000000003'
);

INSERT OR IGNORE INTO candidats (
  id, prenom, nom, ville, province, categorie, niveau_etudes, diplome, specialite,
  annees_experience, experiences, competences, langues, types_emploi, secteurs,
  disponibilite, partage_profil, partage_email, partage_telephone, consentement_le,
  cree_le, maj_le
) VALUES
  (
    'd0000000-0000-4000-8000-000000000001', 'Amina', 'El Idrissi', 'Tanger', 'Tanger-Assilah',
    'Technicienne', 'Bac+3', 'Licence en développement logiciel', 'Développement web',
    2,
    '[{"poste":"Développeuse web junior","organisation":"Studio numérique (expérience fictive)","debut":"2024-01","fin":"2025-12","description":"Création d’interfaces web et intégration d’API."}]',
    '["JavaScript","React","SQL","Git","Communication"]',
    '[{"langue":"Arabe","niveau":"Natif"},{"langue":"Français","niveau":"Courant"},{"langue":"Anglais","niveau":"Intermédiaire"}]',
    '["CDI","CDD","Stage"]', '["NUM","AUT"]', 'Immédiate', 1, 0, 0,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),
  (
    'd0000000-0000-4000-8000-000000000002', 'Youssef', 'Benali', 'Tétouan', 'Tétouan',
    'Technicien', 'Technicien', 'BTS en systèmes automatisés', 'Maintenance industrielle',
    4,
    '[{"poste":"Technicien de maintenance","organisation":"Atelier industriel (expérience fictive)","debut":"2022-03","fin":"2026-02","description":"Diagnostic préventif et maintenance des équipements."}]',
    '["Automatisme","Maintenance préventive","Électricité industrielle","Sécurité"]',
    '[{"langue":"Arabe","niveau":"Natif"},{"langue":"Français","niveau":"Courant"}]',
    '["CDI","CDD"]', '["AUT"]', 'Sous un mois', 1, 0, 0,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),
  (
    'd0000000-0000-4000-8000-000000000003', 'Salma', 'Alaoui', 'Al Hoceïma', 'Al Hoceïma',
    'Ingénieure', 'Bac+5', 'Diplôme d’ingénieure en génie énergétique', 'Énergies renouvelables',
    3,
    '[{"poste":"Assistante ingénieure énergie","organisation":"Bureau d’études (expérience fictive)","debut":"2023-02","fin":"2026-01","description":"Études de dimensionnement et suivi de projets solaires."}]',
    '["Énergie solaire","AutoCAD","Dimensionnement photovoltaïque","Gestion de projet"]',
    '[{"langue":"Arabe","niveau":"Natif"},{"langue":"Français","niveau":"Courant"},{"langue":"Espagnol","niveau":"Intermédiaire"}]',
    '["CDI","CDD"]', '["ENR"]', 'Immédiate', 1, 0, 0,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),
  (
    'd0000000-0000-4000-8000-000000000004', 'Omar', 'Tazi', 'Tanger', 'Tanger-Assilah',
    'Technicien', 'Bac+3', 'Licence professionnelle en logistique', 'Logistique et supply chain',
    5,
    '[{"poste":"Coordinateur logistique","organisation":"Opérateur de transport (expérience fictive)","debut":"2021-06","fin":"2026-03","description":"Planification des flux et coordination des expéditions."}]',
    '["Gestion des stocks","Excel","Planification","Suivi transport","Organisation"]',
    '[{"langue":"Arabe","niveau":"Natif"},{"langue":"Français","niveau":"Courant"},{"langue":"Anglais","niveau":"Intermédiaire"}]',
    '["CDI","CDD"]', '["LOG"]', 'Sous un mois', 1, 0, 0,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),
  (
    'd0000000-0000-4000-8000-000000000005', 'Nour', 'Bennani', 'Larache', 'Larache',
    'Technicienne', 'Technicien', 'Diplôme de technicien spécialisé en textile', 'Qualité textile',
    2,
    '[{"poste":"Contrôleuse qualité","organisation":"Unité textile (expérience fictive)","debut":"2024-02","fin":"2026-01","description":"Contrôle de conformité et suivi des non-conformités."}]',
    '["Contrôle qualité","Textile","Audit","Précision","Travail en équipe"]',
    '[{"langue":"Arabe","niveau":"Natif"},{"langue":"Français","niveau":"Intermédiaire"}]',
    '["CDI","CDD","Stage"]', '["TEX"]', 'Immédiate', 1, 0, 0,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  );

INSERT OR IGNORE INTO entreprises (
  id, nom, secteur, ville, adresse, identifiant_legal, representant, email_pro,
  taille, statut, verifie_le, cree_le, maj_le
) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'Rif Digital Studio (démo)', 'Numérique & données', 'Tanger', 'Adresse fictive — démonstration', 'DEMO-SANS-VALEUR-LEGALE-001', 'Représentant fictif', 'recruteur.rif.demo@example.com', '11–50', 'verifiee', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('e0000000-0000-4000-8000-000000000002', 'Nord Énergie Renouvelable (démo)', 'Énergies renouvelables', 'Tétouan', 'Adresse fictive — démonstration', 'DEMO-SANS-VALEUR-LEGALE-002', 'Représentante fictive', 'recruteur.energie.demo@example.com', '11–50', 'verifiee', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('e0000000-0000-4000-8000-000000000003', 'Détroit Logistique (démo)', 'Logistique & portuaire', 'Tanger', 'Adresse fictive — démonstration', 'DEMO-SANS-VALEUR-LEGALE-003', 'Représentant fictif', 'recruteur.logistique.demo@example.com', '51–200', 'verifiee', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT OR IGNORE INTO offres (
  id, entreprise_id, titre, description, type_contrat, secteur, ville, province,
  niveau_requis, experience_min, competences, salaire, places, statut, cree_le, expire_le
) VALUES
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001',
   'Développeuse web junior', 'Offre fictive pour illustrer le parcours de recrutement.', 'CDI', 'NUM', 'Tanger', 'Tanger-Assilah',
   'Bac+3', 0, '["JavaScript","React","SQL"]', 'À discuter', 1, 'publiee',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), '2099-12-31T23:59:59.000Z'),
  ('f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002',
   'Technicien maintenance solaire', 'Offre fictive pour illustrer le parcours de recrutement.', 'CDD', 'ENR', 'Tétouan', 'Tétouan',
   'Technicien', 1, '["Énergie solaire","Maintenance","Électricité"]', '7 000–9 000 MAD / mois', 2, 'publiee',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), '2099-12-31T23:59:59.000Z'),
  ('f0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000003',
   'Coordinateur logistique', 'Offre fictive pour illustrer le parcours de recrutement.', 'CDI', 'LOG', 'Tanger', 'Tanger-Assilah',
   'Bac+3', 2, '["Gestion des stocks","Planification","Excel"]', 'À discuter', 1, 'publiee',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), '2099-12-31T23:59:59.000Z'),
  ('f0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001',
   'Contrôle qualité textile', 'Offre fictive pour illustrer le parcours de recrutement.', 'CDD', 'TEX', 'Larache', 'Larache',
   'Technicien', 1, '["Contrôle qualité","Textile","Audit"]', '5 000–6 500 MAD / mois', 1, 'publiee',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), '2099-12-31T23:59:59.000Z');

INSERT OR IGNORE INTO candidatures (id, offre_id, candidat_id, message, statut, cree_le, maj_le) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Candidature fictive pour la démonstration.', 'etudiee', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('c0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003', 'Candidature fictive pour la démonstration.', 'entretien', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('c0000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000004', 'Candidature fictive pour la démonstration.', 'recue', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('c0000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000005', 'Candidature fictive pour la démonstration.', 'recue', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
