"""Référentiels ATNM — périmètre pilote Tanger-Tétouan-Al Hoceïma.

Contenu de ce module :
  * les 8 provinces/préfectures de la région, avec leur libellé exact dans les
    fichiers du HCP et dans le fond cartographique geoBoundaries ;
  * les secteurs cibles du projet ;
  * un référentiel de métiers/compétences (nomenclature de travail, non
    quantifiée : aucune donnée d'offres ou de formation n'est disponible en
    open data) ;
  * les organismes de formation implantés dans la région.

Aucune valeur statistique n'est stockée ici : les indicateurs proviennent
exclusivement des fichiers officiels décrits dans `pipeline/fetch_sources.py`.
"""

from __future__ import annotations

REGION_CODE = "TTA"
REGION_NOM = "Tanger-Tétouan-Al Hoceïma"

# ---------------------------------------------------------------------------
# Territoires
# `hcp` : libellé utilisé par le HCP dans les fichiers de taux
# `rgph` : motif recherché dans le fichier de population légale
# `geo`  : libellé `shapeName` du fond geoBoundaries (ADM2)
# ---------------------------------------------------------------------------
PROVINCES = [
    {
        "code": "TNG",
        "nom": "Tanger-Assilah",
        "type": "Préfecture",
        "hcp": "Tanger-Assilah",
        "rgph": r"préfecture de tanger",
        "geo": "Prefecture of Tangier - Assilah",
        "pole": "Tanger Med · Tanger Automotive City · zones franches",
    },
    {
        "code": "FAH",
        "nom": "Fahs-Anjra",
        "type": "Province",
        "hcp": "Fahs-Anjra",
        "rgph": r"province de fahs",
        "geo": "Fahs-Anjra Province",
        "pole": "Plateforme portuaire et logistique Tanger Med",
    },
    {
        "code": "MDF",
        "nom": "M'diq-Fnideq",
        "type": "Préfecture",
        "hcp": "M'Diq-Fnideq",
        "rgph": r"préfecture de m'diq",
        "geo": "Préfecture de M'diq-Fnideq عمالة المضيق الفنيدق",
        "pole": "Tourisme, restauration, services",
    },
    {
        "code": "TET",
        "nom": "Tétouan",
        "type": "Province",
        "hcp": "Tétouan",
        "rgph": r"province de tétouan",
        "geo": "Tetouan Province",
        "pole": "Textile, agroalimentaire, enseignement supérieur",
    },
    {
        "code": "CHE",
        "nom": "Chefchaouen",
        "type": "Province",
        "hcp": "Chefchaouen",
        "rgph": r"province de chefchaouen",
        "geo": "Chefchaouen Province",
        "pole": "Agroalimentaire, tourisme rural, artisanat",
    },
    {
        "code": "LAR",
        "nom": "Larache",
        "type": "Province",
        "hcp": "Larache",
        "rgph": r"province de larache",
        "geo": "Larache Province",
        "pole": "Agroalimentaire, agriculture, pêche",
    },
    {
        "code": "HOC",
        "nom": "Al Hoceïma",
        "type": "Province",
        "hcp": "Al Hoceima",
        "rgph": r"province d'al hoceima",
        "geo": "Al Hoceima Province",
        "pole": "Pêche, agroalimentaire, énergies marines",
    },
    {
        "code": "OUZ",
        "nom": "Ouezzane",
        "type": "Province",
        "hcp": "Ouezzane",
        "rgph": r"province d'ouezzane",
        "geo": "Province d'Ouezzane إقليم وزان",
        "pole": "Olivier, agroalimentaire, artisanat",
    },
]

# ---------------------------------------------------------------------------
# Secteurs cibles du pilote (référentiel, non quantifié)
# ---------------------------------------------------------------------------
SECTEURS = [
    {"code": "LOG", "nom": "Logistique & portuaire", "couleur": "#0E7C86",
     "description": "Exploitation portuaire, transport multimodal, entreposage et chaînes d'approvisionnement autour de Tanger Med."},
    {"code": "AUT", "nom": "Automobile & équipementiers", "couleur": "#1E6FD9",
     "description": "Câblage, mécatronique, robotique, qualité et ingénierie des procédés (Tanger Automotive City, équipementiers)."},
    {"code": "AERO", "nom": "Aéronautique & sous-traitance", "couleur": "#5B4BC4",
     "description": "Assemblage, composites, usinage CNC et qualité aéronautique dans les réseaux de fournisseurs."},
    {"code": "TEX", "nom": "Textile & cuir", "couleur": "#B4467A",
     "description": "Confection, modélisme, qualité textile et gestion de production."},
    {"code": "AGRO", "nom": "Agroalimentaire", "couleur": "#3F8F4F",
     "description": "Transformation, qualité HACCP, chaîne du froid et conduite de ligne."},
    {"code": "TOUR", "nom": "Tourisme & services", "couleur": "#C4622D",
     "description": "Hôtellerie, restauration, animation et développement touristique."},
    {"code": "NUM", "nom": "Numérique & données", "couleur": "#0F8FA8",
     "description": "Développement logiciel, données, cybersécurité, infrastructure et expérience utilisateur."},
    {"code": "ENR", "nom": "Énergies renouvelables", "couleur": "#A8862B",
     "description": "Solaire, éolien, efficacité énergétique et maintenance des installations."},
]

# ---------------------------------------------------------------------------
# Métiers (référentiel de travail) et compétences associées
# niveau : CAP | Technicien | Bac+3 | Bac+5
# ---------------------------------------------------------------------------
METIERS = [
    ("Agent d'exploitation portuaire", "LOG", "Exploitation", "Technicien",
     ["Manutention portuaire", "Procédures douanières", "Sécurité portuaire", "Systèmes d'information portuaire", "Anglais professionnel"],
     "Coordonne les opérations de chargement, de déchargement et de passage portuaire."),
    ("Technicien transport multimodal", "LOG", "Transport", "Technicien",
     ["Transport maritime", "Transport ferroviaire", "Gestion des flux", "Réglementation transport", "Planification logistique"],
     "Organise l'acheminement des marchandises entre mer, rail et route."),
    ("Gestionnaire d'entrepôt", "LOG", "Entreposage", "Technicien",
     ["Gestion des stocks", "WMS", "Préparation de commandes", "Optimisation d'entrepôt", "Excel avancé"],
     "Pilote les flux physiques et informatisés d'un entrepôt."),
    ("Technicien maintenance équipements logistiques", "LOG", "Maintenance", "Technicien",
     ["Maintenance préventive", "Électricité industrielle", "Hydraulique", "Diagnostic de pannes", "GMAO"],
     "Assure la disponibilité des portiques, chariots et convoyeurs."),
    ("Analyste supply chain & données", "LOG", "Données", "Bac+5",
     ["SQL", "Python", "Tableaux de bord", "Prévision de la demande", "Optimisation des coûts logistiques"],
     "Analyse les flux et construit les indicateurs de performance logistique."),
    ("Déclarant en douane", "LOG", "Commerce international", "Technicien",
     ["Code des douanes", "Nomenclature tarifaire", "Documents d'import-export", "Anglais professionnel", "Dédouanement"],
     "Prépare et dépose les déclarations douanières des marchandises."),
    ("Opérateur câblage automobile", "AUT", "Production", "CAP",
     ["Lecture de schémas", "Assemblage de faisceaux", "Contrôle visuel", "Respect des standards qualité", "Sécurité au poste"],
     "Réalise l'assemblage de faisceaux électriques selon les gammes."),
    ("Technicien mécatronique", "AUT", "Maintenance", "Technicien",
     ["Électromécanique", "Automatisme industriel", "Diagnostic de pannes", "Maintenance préventive", "Lecture de plans"],
     "Intervient sur les équipements électromécaniques et automatisés."),
    ("Technicien robotique industrielle", "AUT", "Automatisation", "Bac+3",
     ["Programmation robot", "Automatisme industriel", "Vision industrielle", "Sécurité machine", "Maintenance préventive"],
     "Programme et maintient les cellules robotisées de production."),
    ("Contrôleur qualité automobile", "AUT", "Qualité", "Technicien",
     ["Contrôle dimensionnel", "Métrologie", "AMDEC", "Normes IATF 16949", "Analyse des causes racines"],
     "Contrôle la conformité des pièces et anime les plans d'action qualité."),
    ("Ingénieur procédés industriels", "AUT", "Ingénierie", "Bac+5",
     ["Lean manufacturing", "Étude de temps et mouvements", "Amélioration continue", "Gestion de projet industriel", "Analyse de données"],
     "Optimise les procédés de production et les implantations d'atelier."),
    ("Technicien maintenance industrielle", "AUT", "Maintenance", "Technicien",
     ["Maintenance préventive", "Pneumatique", "GMAO", "Diagnostic de pannes", "Habilitation électrique"],
     "Garantit la disponibilité des lignes de production."),
    ("Opérateur assemblage aéronautique", "AERO", "Production", "Technicien",
     ["Assemblage structural", "Lecture de plans", "Perçage et rivetage", "Standards qualité aéronautique", "Anglais technique"],
     "Assemble des sous-ensembles de structure selon les gammes clients."),
    ("Technicien matériaux composites", "AERO", "Production", "Technicien",
     ["Mise en œuvre composite", "Drapage", "Cuisson autoclave", "Contrôle non destructif", "Lecture de plans"],
     "Fabrique et contrôle des pièces composites aéronautiques."),
    ("Contrôleur qualité aéronautique", "AERO", "Qualité", "Bac+3",
     ["Normes EN 9100", "Contrôle dimensionnel", "Métrologie", "Traçabilité", "Analyse des causes racines"],
     "Vérifie la conformité des pièces aux exigences clients et normatives."),
    ("Technicien usinage CNC", "AERO", "Usinage", "Technicien",
     ["Programmation CNC", "Lecture de plans", "Métrologie", "Outillage", "Sécurité machine"],
     "Usine des pièces de précision sur centres à commande numérique."),
    ("Ingénieur méthodes aéronautique", "AERO", "Ingénierie", "Bac+5",
     ["Industrialisation", "Gestion de projet industriel", "Lean manufacturing", "Normes EN 9100", "Anglais technique"],
     "Prépare les dossiers de fabrication et industrialise les pièces."),
    ("Opérateur confection textile", "TEX", "Production", "CAP",
     ["Couture industrielle", "Lecture de fiches techniques", "Contrôle visuel", "Cadence de production", "Sécurité au poste"],
     "Réalise les opérations de confection sur machines industrielles."),
    ("Modéliste textile", "TEX", "Conception", "Bac+3",
     ["Patronage", "Tissus et matières", "Logiciels de modélisme", "Lecture de fiches techniques", "Tendance et produit"],
     "Conçoit les patrons et accompagne la mise au point produit."),
    ("Technicien qualité textile", "TEX", "Qualité", "Technicien",
     ["Contrôle qualité textile", "Métrologie", "Analyse des causes racines", "Normes ISO 9001", "Fiches techniques"],
     "Contrôle la conformité des articles et suit les réclamations clients."),
    ("Responsable de production textile", "TEX", "Management", "Bac+5",
     ["Gestion de production", "Lean manufacturing", "Management d'équipe", "Planification des ordres", "Indicateurs de performance"],
     "Pilote les ateliers, les délais et la productivité."),
    ("Technicien qualité agroalimentaire", "AGRO", "Qualité", "Technicien",
     ["HACCP", "Normes ISO 22000", "Analyses microbiologiques", "Traçabilité", "Métrologie"],
     "Met en œuvre le plan de maîtrise sanitaire et les contrôles qualité."),
    ("Conducteur de ligne agroalimentaire", "AGRO", "Production", "CAP",
     ["Conduite de ligne", "Maintenance de premier niveau", "Contrôle visuel", "Traçabilité", "Sécurité au poste"],
     "Conduit et surveille une ligne de transformation ou de conditionnement."),
    ("Technicien froid industriel", "AGRO", "Maintenance", "Technicien",
     ["Froid industriel", "Maintenance préventive", "Habilitation fluides frigorigènes", "Diagnostic de pannes", "GMAO"],
     "Maintient les installations frigorifiques et la chaîne du froid."),
    ("Responsable HACCP", "AGRO", "Qualité", "Bac+5",
     ["HACCP", "Audit qualité", "Normes ISO 22000", "Management d'équipe", "Gestion des risques"],
     "Pilote le système de management de la sécurité des aliments."),
    ("Réceptionniste d'hôtel", "TOUR", "Hébergement", "Technicien",
     ["Accueil client", "Logiciel de gestion hôtelière", "Français et anglais", "Espagnol", "Gestion des réservations"],
     "Assure l'accueil, les réservations et la relation client."),
    ("Chef de partie", "TOUR", "Restauration", "Technicien",
     ["Techniques culinaires", "HACCP", "Management d'équipe", "Coût matière", "Hygiène alimentaire"],
     "Dirige un poste de cuisine et garantit la qualité des assiettes."),
    ("Gouvernante d'hôtel", "TOUR", "Hébergement", "Technicien",
     ["Management d'équipe", "Standards d'entretien", "Gestion des stocks", "Hygiène et sécurité", "Accueil client"],
     "Supervise l'entretien et la qualité des chambres."),
    ("Chargé de développement touristique", "TOUR", "Développement", "Bac+5",
     ["Ingénierie touristique", "Marketing territorial", "Gestion de projet", "Français et anglais", "Analyse de données"],
     "Conçoit et anime les produits touristiques d'un territoire."),
    ("Développeur web full-stack", "NUM", "Développement", "Bac+3",
     ["JavaScript", "React", "API REST", "SQL", "Git"],
     "Développe des applications web et leurs interfaces de programmation."),
    ("Data analyst", "NUM", "Données", "Bac+3",
     ["SQL", "Python", "Tableaux de bord", "Statistiques", "Data visualisation"],
     "Explore les données et produit des tableaux de bord d'aide à la décision."),
    ("Technicien cybersécurité", "NUM", "Sécurité", "Bac+3",
     ["Sécurité des réseaux", "Gestion des identités", "Analyse de vulnérabilités", "Normes ISO 27001", "Anglais technique"],
     "Surveille, détecte et traite les incidents de sécurité."),
    ("Administrateur systèmes et réseaux", "NUM", "Infrastructure", "Technicien",
     ["Administration Linux", "Réseaux TCP/IP", "Virtualisation", "Sauvegarde et supervision", "Scripting"],
     "Exploite et sécurise l'infrastructure informatique."),
    ("UX designer", "NUM", "Conception", "Bac+3",
     ["Recherche utilisateur", "Prototypage", "Design system", "Accessibilité", "Tests utilisateurs"],
     "Conçoit des interfaces compréhensibles et accessibles."),
    ("Technicien installation solaire", "ENR", "Installation", "Technicien",
     ["Photovoltaïque", "Dimensionnement d'installations", "Habilitation électrique", "Lecture de plans", "Maintenance préventive"],
     "Installe et met en service les centrales solaires photovoltaïques."),
    ("Technicien maintenance éolien", "ENR", "Maintenance", "Bac+3",
     ["Maintenance éolienne", "Habilitation électrique", "Travail en hauteur", "Diagnostic de pannes", "GMAO"],
     "Maintient les aérogénérateurs et leurs équipements électriques."),
    ("Chargé d'études énergétiques", "ENR", "Ingénierie", "Bac+5",
     ["Efficacité énergétique", "Audit énergétique", "Modélisation", "Gestion de projet", "Réglementation énergétique"],
     "Réalise les études de faisabilité et d'efficacité énergétique."),
]

# ---------------------------------------------------------------------------
# Organismes de formation implantés dans la région (capacités non quantifiées).
# ---------------------------------------------------------------------------
ORGANISMES = [
    ("Université Abdelmalek Essaâdi — FST Tanger", "Université", "TNG"),
    ("Université Abdelmalek Essaâdi — ENSA Tanger", "Université", "TNG"),
    ("Université Abdelmalek Essaâdi — ENCG Tanger", "Université", "TNG"),
    ("Université Abdelmalek Essaâdi — FLSH Tétouan", "Université", "TET"),
    ("Université Abdelmalek Essaâdi — ENSA Al Hoceïma", "Université", "HOC"),
    ("Institut de Technologie Appliquée — Tanger Med", "Privé/partenarial", "FAH"),
    ("Centre de formation Tanger Automotive City", "Privé/partenarial", "TNG"),
]
