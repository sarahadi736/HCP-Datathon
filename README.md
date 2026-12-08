# ATNM — Atlas des Talents du Nord du Maroc

**L’intelligence territoriale au service des talents, des entreprises et de l’entrepreneuriat.**

> Datathon Data-Territoires 2026 — « Innover par la donnée au service des territoires »  
> Équipe **TRYNOVA** · Encadrement : **Pr.Dr. Otman AGHZOUT**

![Accueil ATNM](docs/images/accueil.png)

## 1. Contexte et ambition

ATNM est une plateforme d’intelligence territoriale consacrée au marché du travail de Tanger–Tétouan–Al Hoceïma. Elle rapproche les statistiques publiques, les référentiels de métiers et de compétences, les formations et les annonces d’emploi afin de faciliter l’orientation professionnelle, le recrutement et l’aide à la décision territoriale.

Le projet répond aux objectifs du Datathon Data-Territoires : valorisation des données ouvertes, analyse à une échelle infrarégionale, visualisation exploitable et reproductibilité. Son originalité réside dans l’association d’un observatoire statistique et d’un service opérationnel de mise en relation, complétés par un assistant intelligent.

![Vision générale](docs/images/presentation-atnm.png)

*Illustration conceptuelle : les sources d’annonces effectivement intégrées sont ReKrute et Emploi.ma, sans Jobrapido. Les espaces opérationnels sont candidat, recruteur et administration ; les décideurs utilisent l’observatoire. Les projections portent sur les taux d’emploi et de chômage, non sur des volumes futurs de formations ou de compétences. Les captures et les données décrites ci-dessous font référence pour les fonctionnalités réalisées.*

## 2. Périmètre et chiffres clés

| Indicateur | Valeur |
|---|---:|
| Provinces et préfectures | 8 |
| Population légale RGPH 2024 | 4 030 222 |
| Période historique | 2017–2025 |
| Horizon prospectif | 2026–2028 |
| Chômage régional estimé en 2025 | 9,64 % |
| Activité régionale estimée en 2025 | 46,95 % |
| Emploi régional estimé en 2025 | 42,49 % |
| Complétude des trois séries provinciales principales | 207/216 (95,83 %) |
| Secteurs / métiers / compétences | 8 / 37 / 129 |
| Entrées du référentiel de formation | 7 |
| Séries projetées | 15 |

Les huit territoires sont Tanger-Assilah, M’diq-Fnideq, Tétouan, Fahs-Anjra, Larache, Chefchaouen, Al Hoceïma et Ouezzane. Les taux régionaux sont des agrégats calculés par ATNM, non des taux régionaux directement publiés par le HCP.

## 3. Fonctionnalités

### 3.1 Territoires & Analyses

Carte interactive des provinces, sélection de l’année et de l’indicateur, comparaison territoriale, séries historiques et distinction urbain/rural lorsque les données existent. Les onglets compétences et réseau de formation permettent d’explorer les référentiels sectoriels.

![Cartographie et statistiques](docs/images/territoires-analyses.png)

### 3.2 Observation prospective

Projections 2026–2028 des taux de chômage et d’emploi, avec historique, intervalle de prédiction approximatif et mesures d’erreur du backtest. Les performances négatives face au modèle naïf restent visibles.

![Prospectives](docs/images/prospectives.png)

### 3.3 Marché du travail

Deux flux distincts : annonces publiques collectées avec lien d’origine, et offres publiées par les entreprises vérifiées sur ATNM. Recherche et filtres par ville et source ; les compteurs évoluent avec les collectes et les statuts des annonces.

![Offres d’emploi](docs/images/offres-emploi.png)

*Capture du 3 décembre 2026 : les neuf offres actives visibles ne constituent pas un total permanent.*

### 3.4 Assistant ATLAS

Assistant conversationnel d’orientation : exploration des métiers et formations, recherche d’offres, diagnostic de profil, recommandations et fonctions vocales. L’API du Worker appelle Gemini avec un contexte pertinent issu des données ATNM. Il ne s’agit ni d’un modèle entraîné par l’équipe ni d’un moteur de recherche vectoriel. La confirmation du candidat est requise avant l’enregistrement du diagnostic.

![Assistant ATLAS](docs/images/assistant-atlas.png)

### 3.5 Espaces utilisateurs

| Espace | Fonctions principales |
|---|---|
| Candidat | Profil, CV facultatif, consentements, candidatures, recommandations, notifications |
| Recruteur | Profil entreprise, publication après vérification, CVthèque consentie, contacts, suivi des candidatures et tableau de bord |
| Administration | Validation des entreprises, gestion des comptes et des offres, statistiques, journal d’audit |
| Visiteur / décideur | Consultation des indicateurs, cartes, référentiels et projections sans compte |

L’interface propose le français, l’anglais, l’arabe et l’espagnol ; la couverture des traductions et la disponibilité des fonctions vocales peuvent varier.

## 4. Architecture technique et pipeline

![Pipeline ATNM](docs/images/pipeline-atnm.png)

*Schéma de synthèse. Le flux statistique et le flux des annonces sont indépendants. Cloudflare constitue le backend de l’application ; GitHub Actions automatise la collecte des annonces, sans constituer à lui seul une preuve de déploiement automatique de toute la plateforme.*

```mermaid
flowchart TD
 A[HCP / data.gov.ma / geoBoundaries] --> B[fetch_sources.py]
 B --> C[data_raw : XLSX, GeoJSON, sources.json]
 C --> D[build_dataset.py + taxonomy.py]
 D --> E[dataset.json + provinces.geojson]
 F[ReKrute / Emploi.ma] --> G[collecte_offres.py]
 H[CSV initial] --> I[build_offres.py]
 G --> J[offres_marche.json]
 I --> J
 K[GitHub Actions : collecte planifiée] --> G
 E --> L[React / TypeScript / Vite]
 J --> L
 L <--> M[API Cloudflare Workers]
 M <--> N[D1 : données relationnelles]
 M <--> O[R2 : fichiers et CV]
 M <--> P[Service IA : ATLAS]
 L --> Q[Dashboard et espaces utilisateurs]
```

| Couche | Technologie / rôle |
|---|---|
| Acquisition et analyse | Python, pandas, NumPy, openpyxl |
| Interface | React, TypeScript, Vite, CSS |
| Cartographie | Leaflet, GeoJSON |
| Backend | Cloudflare Workers, API HTTP |
| Base et fichiers | Cloudflare D1 (SQLite), R2 |
| Assistant | Gemini via le Worker |
| Automatisation | Git, GitHub Actions, Wrangler |

## 5. Sources et traçabilité

| Source | Contenu | Période |
|---|---|---|
| HCP — RGPH | Population légale et ménages | 2024 |
| HCP via data.gov.ma | Taux de chômage | 2017–2025 |
| HCP via data.gov.ma | Taux d’activité | 2017–2025 |
| HCP via data.gov.ma | Taux d’emploi | 2017–2025 |
| geoBoundaries | Limites administratives ADM2 | 2023 |
| ReKrute / Emploi.ma | Annonces publiques | Instantanés évolutifs |

Les URL, millésimes, licences déclarées et empreintes SHA-256 des cinq fichiers statistiques et géographiques sont consignés dans `data_raw/sources.json` et dans le paquet de données. Consulter les conditions des producteurs avant redistribution ; les licences déclarées n’ont pas fait l’objet d’une validation juridique indépendante.

Les observations historiques ne sont pas simulées. Les valeurs manquantes restent `null`. Les référentiels métiers et compétences sont construits par l’équipe ; les projections et agrégats sont calculés. Les comptes fictifs de démonstration constituent un jeu séparé, exclusivement local.

## 6. Méthodologie Data Science

1. **Acquisition** : `fetch_sources.py` télécharge les fichiers publics, conserve les sources et calcule leurs empreintes.
2. **Préparation** : lecture des classeurs, normalisation des noms de provinces, conversion numérique, traitement explicite des valeurs manquantes et harmonisation des années.
3. **Agrégation** : moyenne des taux provinciaux pondérée par la population légale 2024, avec renormalisation sur les provinces renseignées. Formule : `R = somme(population_i × taux_i) / somme(population_i)` sur les valeurs disponibles.
4. **Analyse** : évolutions 2017–2025, classements, comparaisons et écarts urbain/rural lorsque disponibles.
5. **Projection** : ajustement linéaire par moindres carrés `y = a + b × année`, sur les observations disponibles (au moins six), puis extrapolation 2026–2028. L’intervalle de prédiction utilise une approximation de Student avec coefficient fixe 2,36 ; sa couverture nominale de 95 % n’est pas garantie.
6. **Validation et restitution** : contrôle de population, complétude, backtest chronologique, génération des JSON et des géométries.

### Évaluation du modèle

Le backtest retire les deux dernières observations disponibles (2024–2025 pour les séries complètes), ajuste le modèle sur les précédentes et compare les prédictions aux observations et à la dernière valeur connue.

| Mesure | Interprétation |
|---|---|
| MAE | Moyenne des erreurs absolues, en points de taux |
| RMSE | Racine de la moyenne des erreurs quadratiques |
| MAPE | Erreur relative absolue moyenne, avec dénominateur plancher à 1 dans le code |
| Gain vs naïf | 100 × (1 − MAE modèle / MAE naïf), lorsque défini |

MAPE moyen observé : **16 %** sur les 15 séries. Ce chiffre n’est pas une garantie de précision future. Le modèle linéaire peut être moins performant que la persistance ; la capture de Tanger-Assilah illustre ce cas. Les étiquettes de fiabilité reposent sur des seuils heuristiques de MAPE.

## 7. Collecte dynamique des annonces

`build_offres.py` construit un instantané depuis le CSV initial ; `collecte_offres.py` collecte, filtre, dédoublonne et fusionne les annonces avec le store historique. Les dates de première et dernière observation permettent de distinguer les nouveautés des annonces déjà connues.

Le workflow `.github/workflows/collecte-offres.yml` prévoit une exécution toutes les six heures et un déclenchement manuel. Il versionne les résultats modifiés lorsque les permissions GitHub le permettent. La disponibilité des sources reste variable : ReKrute est collecté automatiquement ; Emploi.ma a présenté un blocage HTTP 403 et ses imports non vérifiés sont archivés. Les annonces actives doivent être datées de 30 jours au maximum et observées lors de la dernière collecte réussie d’une source accessible. Les annonces anciennes datées sont retirées, celles non vérifiées ou sans date restent en archive. Le statut réel doit toujours être vérifié sur le site d’origine.

## 8. Base de données et sécurité

Les 11 migrations D1 construisent 12 tables applicatives : `utilisateurs`, `sessions`, `candidats`, `entreprises`, `offres`, `candidatures`, `contacts`, `journal`, `notifications`, `notification_config`, `jetons_auth`, `codes_recuperation_mfa`. R2 stocke les fichiers, notamment les CV.

Mesures implémentées : les comptes candidat et recruteur sont activés dès leur création, sans envoi d’e-mail ; mots de passe hachés avec PBKDF2-SHA256 (210 000 itérations et sel), sessions opaques révocables, cookies HttpOnly/SameSite, contrôle d’origine, requêtes SQL paramétrées, autorisations par rôle côté serveur, validation des fichiers PDF/DOCX et MFA TOTP. La CVthèque repose sur le consentement ; l’accès aux CV est contrôlé et journalisé. La validation des entreprises est humaine, sans contrôle automatique de l’ICE contre un registre officiel.

Les secrets sont exclus de Git. L’assistant transmet les messages et le contexte utile à un service IA externe ; ATNM ne conserve pas l’historique conversationnel. Les recommandations doivent être vérifiées. Ces mesures décrivent l’implémentation, non une certification de sécurité.

## 9. Organisation du dépôt

```text
atnm-donnees/    paquet autonome de données et documentation
 data_raw/       fichiers sources, registre, CSV et store d’annonces
 pipeline/       acquisition, préparation, projections, collecte et tests
 public/data/    dataset.json, provinces.geojson, offres_marche.json
 public/images/  ressources visuelles de l’application
 src/            interface React, vues, composants, API et sessions
 shared/         éléments partagés
 worker/         API, migrations D1, seed local et configuration Wrangler
 scripts/        provisionnement administrateur
 .github/        automatisation de collecte
 docs/images/    illustrations et captures de documentation
```

## 10. Installation et lancement local

### Guide d'installation pour l'encadrant, le jury et les nouveaux utilisateurs

Ce guide permet d'installer, de lancer et de tester la plateforme ATNM sur un nouvel ordinateur, sans modifier le code source ni régénérer les données.

Le projet peut être exécuté localement depuis le dépôt GitHub ou depuis une archive ZIP fournie par l'équipe TRYNOVA.

### 10.1. Prérequis logiciels

| Logiciel | Utilité | Installation |
|---|---|---|
| Node.js (22 LTS ou 24 LTS recommandé) | Exécution de l'application | Obligatoire |
| npm | Installation des dépendances | Inclus avec Node.js |
| Git | Récupération du projet depuis GitHub | Obligatoire uniquement pour le clonage |
| Visual Studio Code | Consultation du code et utilisation du terminal | Recommandé |
| Python 3 | Régénération des données et exécution du pipeline | Facultatif |
| Navigateur web | Consultation de la plateforme | Obligatoire |
| Connexion Internet | Installation des dépendances et accès aux services externes | Nécessaire |

Il n'est pas nécessaire d'installer manuellement React, TypeScript, Vite, Wrangler, Leaflet ou SQLite. Les dépendances nécessaires sont installées automatiquement avec npm.

Aucun compte Cloudflare ni serveur de base de données externe n'est nécessaire pour le lancement local prévu.

### 10.2. Installation des logiciels sous Windows

Ouvrir PowerShell et exécuter les commandes suivantes pour installer les logiciels manquants avec Winget.

**Installation de Node.js LTS :**

```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

**Installation de Git :**

```powershell
winget install --id Git.Git -e
```

**Installation de Visual Studio Code (facultatif) :**

```powershell
winget install --id Microsoft.VisualStudioCode -e
```

Si Winget n'est pas disponible, les logiciels peuvent être téléchargés depuis leurs sites officiels :

- Node.js : https://nodejs.org/
- Git : https://git-scm.com/downloads
- Visual Studio Code : https://code.visualstudio.com/
- Python : https://www.python.org/downloads/

Après l'installation, fermer puis rouvrir le terminal.

### 10.3. Vérification des installations

Exécuter les commandes suivantes dans PowerShell :

```powershell
node --version
npm.cmd --version
git --version
```

Chaque commande doit afficher la version du logiciel correspondant.

Git n'est pas nécessaire si le projet est fourni sous forme d'archive ZIP.

Python est facultatif pour l'utilisation de la plateforme avec les données déjà générées. Pour vérifier son installation si nécessaire :

```powershell
python --version
```

### 10.4. Récupération du projet

Deux méthodes sont possibles.

#### Méthode A — Depuis GitHub

Dépôt officiel du projet :

https://github.com/sarahadi736/HCP-Datathon

Ouvrir PowerShell dans le dossier où le projet doit être installé, puis exécuter :

```powershell
git clone https://github.com/sarahadi736/HCP-Datathon.git
cd HCP-Datathon
```

Si le dépôt est privé, un accès autorisé par l'équipe TRYNOVA est nécessaire.

Pour récupérer les modifications ultérieures sur une copie Git existante :

```powershell
git pull --ff-only origin main
```

#### Méthode B — Depuis l'archive ZIP

1. Télécharger l'archive `ATNM-jury.zip` fournie par l'équipe.
2. Extraire entièrement son contenu dans un dossier local.
3. Ouvrir le dossier extrait avec Visual Studio Code ou PowerShell.
4. Se placer à la racine du projet, dans le dossier contenant `package.json`.

Si Visual Studio Code est installé, le dossier courant peut être ouvert avec :

```powershell
code .
```

Vérifier que le terminal se trouve à la racine du projet :

```powershell
Test-Path package.json
```

Résultat attendu :

```text
True
```

### 10.5. Installation des dépendances

Depuis la racine du projet, exécuter :

```powershell
npm.cmd ci
```

Cette commande installe les dépendances JavaScript et TypeScript nécessaires au frontend et au backend, conformément au fichier `package-lock.json`.

Une connexion Internet est nécessaire pendant cette installation.

Le dossier `node_modules` est généré automatiquement.

### 10.6. Configuration de l'assistant intelligent ATLAS

La clé Gemini est facultative pour installer et lancer le prototype. Sans elle, l'interface, le backend, la base D1 locale et les fonctionnalités indépendantes de Gemini restent disponibles. Si un message est envoyé à ATLAS sans clé, l'assistant indique clairement qu'il n'est pas configuré, sans bloquer la plateforme.

Pour activer les réponses d'ATLAS, l'équipe peut transmettre le fichier confidentiel `worker/.dev.vars` séparément et de manière sécurisée. Il n'est jamais inclus dans GitHub ni dans l'archive ZIP. Le jury n'a pas à créer ce fichier ni à générer sa propre clé : en l'absence du fichier, il suffit de continuer l'installation.

Si le fichier confidentiel vous a été remis, placez-le dans `worker/`. La structure devient alors :

```text
worker/
├── .dev.vars          (facultatif, confidentiel)
├── .dev.vars.example  (modèle sans clé)
└── wrangler.jsonc
```

Le fichier `.dev.vars.example` est uniquement un modèle sans secret. S'il n'y a pas de `worker/.dev.vars` ou si `GEMINI_API_KEY` est vide, `npm.cmd run dev:local` démarre normalement et affiche un avertissement non bloquant. Les appels à ATLAS affichent alors le message de configuration ; aucune autre fonctionnalité n'est désactivée.

Avec une clé valide dans le fichier confidentiel, ATLAS conserve son fonctionnement habituel avec le modèle configuré.

Le fichier confidentiel ne doit jamais être publié sur GitHub ou partagé publiquement.

La clé commune est réservée aux personnes autorisées. Les utilisateurs de cette clé partagent le quota associé.

### 10.7. Lancement de la plateforme ATNM

Depuis la racine du projet, exécuter :

```powershell
npm.cmd run dev:local
```

Cette commande automatise :

- La détection facultative de la configuration Gemini, sans bloquer le démarrage.
- L'application des migrations de la base de données D1 locale.
- Le démarrage du backend Cloudflare Workers.
- Le démarrage du frontend React/Vite.

Il n'est pas nécessaire de démarrer séparément le frontend et le backend.

Attendre que les deux serveurs soient opérationnels avant d'accéder à la plateforme.

### 10.8. Accès à la plateforme

Ouvrir un navigateur web et accéder aux adresses suivantes :

| Service | Adresse |
|---|---|
| Plateforme ATNM | http://localhost:3000 |
| Backend API | http://localhost:8787 |
| Vérification de l'API | http://localhost:8787/api/sante |
| Administration | http://localhost:3000/admin/login |

Les serveurs doivent rester actifs dans le terminal pendant toute la durée de l'utilisation.

L'espace administration nécessite un compte administrateur autorisé.

### 10.9. Chargement des données fictives de démonstration (facultatif)

Après l'initialisation de la base locale, ouvrir un deuxième terminal à la racine du projet et exécuter :

```powershell
npm.cmd run db:seed:local
```

Cette commande charge les exemples fictifs prévus pour la démonstration des fonctionnalités de la plateforme.

Cette opération est réservée à une base locale de démonstration. Elle ne doit jamais être exécutée en production.

### 10.10. Tests fonctionnels de la plateforme

Après le lancement, les utilisateurs peuvent tester les fonctionnalités suivantes :

- [ ] Accès à la page d'accueil.
- [ ] Navigation entre les différentes rubriques.
- [ ] Exploration de la carte interactive des huit provinces et préfectures.
- [ ] Consultation des indicateurs territoriaux.
- [ ] Comparaison des territoires.
- [ ] Consultation des séries historiques.
- [ ] Consultation des projections 2026–2028.
- [ ] Recherche et filtrage des offres d'emploi.
- [ ] Consultation des métiers et compétences.
- [ ] Consultation des formations.
- [ ] Utilisation de l'espace candidat.
- [ ] Utilisation de l'espace entreprise.
- [ ] Inscription et connexion.
- [ ] Gestion des profils utilisateurs.
- [ ] Utilisation de l'assistant intelligent ATLAS.
- [ ] Changement de langue.
- [ ] Consultation de l'espace administration avec un compte autorisé.
- [ ] Vérification de la persistance des données locales.

Pour tester ATLAS, les questions suivantes peuvent être utilisées :

- Bonjour, qui es-tu ?
- Quelles sont les offres d'emploi disponibles à Tanger ?
- Quels sont les métiers recherchés dans la région ?
- Quelles formations sont disponibles à Tétouan ?
- Quelles compétences sont nécessaires pour travailler dans le secteur informatique ?

Une connexion Internet est nécessaire pour utiliser les services Gemini et les autres ressources externes.

La MFA nécessite une clé de chiffrement dédiée ; aucune configuration de service d’e-mail n’est nécessaire pour créer ou utiliser un compte.

Pour les essais, utiliser des comptes fictifs et éviter de transmettre des informations personnelles ou des CV réels.

### 10.11. Vérification technique du projet

Pour vérifier la compilation TypeScript et la construction de l'application :

```powershell
npm.cmd run build
```

Pour vérifier la compilation du Worker :

```powershell
npm.cmd run build:worker
```

Pour contrôler les vulnérabilités connues des dépendances :

```powershell
npm.cmd audit
```

Ces commandes constituent des contrôles techniques complémentaires. Elles ne sont pas nécessaires à chaque lancement de la plateforme.

### 10.12. Arrêt et redémarrage de la plateforme

Pour arrêter les serveurs, utiliser :

```text
Ctrl + C
```

Pour relancer ultérieurement la plateforme, ouvrir un terminal à la racine du projet et exécuter :

```powershell
npm.cmd run dev:local
```

Il n'est pas nécessaire de réinstaller les dépendances ou de reconfigurer Gemini à chaque lancement.

### 10.13. Résolution des problèmes fréquents

| Problème | Solution |
|---|---|
| `node` n'est pas reconnu | Installer Node.js et redémarrer le terminal |
| `npm` n'est pas reconnu | Vérifier l'installation de Node.js |
| Exécution de `npm.ps1` bloquée | Utiliser `npm.cmd` sous Windows |
| `git` n'est pas reconnu | Installer Git ou utiliser l'archive ZIP |
| Accès GitHub refusé | Demander l'autorisation à l'équipe TRYNOVA |
| Fichier `package.json` introuvable | Se placer à la racine du projet |
| Dépendances manquantes | Exécuter `npm.cmd ci` |
| Assistant IA non configuré | Vérifier le fichier `worker/.dev.vars` |
| `GEMINI_API_KEY` absent ou vide | Demander le fichier confidentiel correctement configuré à l'équipe |
| Gemini temporairement indisponible | Vérifier Internet, attendre quelques instants et réessayer |
| Quota Gemini dépassé | Contacter l'équipe responsable de la configuration |
| Port 3000 ou 8787 déjà utilisé | Arrêter les anciennes instances de l'application |
| Plateforme inaccessible | Vérifier que les serveurs sont actifs dans le terminal |

### 10.14. Compatibilité macOS et Linux

Sous macOS et Linux, utiliser `npm` à la place de `npm.cmd`.

Installation des dépendances :

```bash
npm ci
```

Lancement de la plateforme :

```bash
npm run dev:local
```

Pour vérifier la présence du fichier de configuration :

```bash
test -f worker/.dev.vars && echo "Fichier present" || echo "Fichier absent"
```

L'accès à la plateforme reste :

http://localhost:3000

La procédure macOS/Linux est fournie à titre indicatif ; la validation sur ces systèmes reste à confirmer.

### 10.15. Résumé du lancement rapide

Pour un utilisateur disposant déjà de Node.js, du projet et du fichier confidentiel `worker/.dev.vars`, seules deux commandes sont nécessaires :

```powershell
npm.cmd ci
npm.cmd run dev:local
```

Puis ouvrir :

http://localhost:3000

### 10.16. Remarques importantes

- Le projet est exécuté localement sur l'ordinateur de l'utilisateur.
- Aucun compte Cloudflare n'est nécessaire pour le lancement local prévu.
- Aucun serveur de base de données externe n'est nécessaire.
- Python n'est pas obligatoire pour consulter la plateforme avec les données fournies.
- Les données statistiques générées sont déjà incluses dans le projet.
- Les secrets sont fournis séparément par l'équipe.
- L'assistant ATLAS dépend de la disponibilité du service externe Gemini.
- Les trois ordinateurs de l'équipe TRYNOVA ont validé le fonctionnement local de la plateforme et de l'assistant ATLAS.
- La validation sur un nouvel ordinateur externe reste une étape de contrôle avant la remise définitive.

---

Prérequis : Node.js 20 ou supérieur, npm et Git ; Python 3 uniquement pour régénérer les données. Les fichiers générés sont fournis.

```powershell
git clone https://github.com/sarahadi736/HCP-Datathon.git
cd HCP-Datathon
npm.cmd ci
```

La clé Gemini commune est un secret local du Worker, jamais une variable `VITE_*` : elle n'est donc pas intégrée au frontend. L'organisateur remet le fichier `worker/.dev.vars` séparément, par un canal chiffré autorisé (et transmet le mot de passe par un canal distinct si nécessaire). Placez ce fichier reçu dans `worker/.dev.vars` ; aucune configuration de service d'e-mail n'est requise.

Ne transmettez jamais ce fichier par GitHub, dans l'archive du projet, ou dans un canal public. Le destinataire d'une clé partagée peut toutefois la lire et la réutiliser : ne la distribuez qu'aux personnes autorisées et appliquez des quotas/limites de dépenses à la clé Gemini. Seule la MFA nécessite une variable facultative (`MFA_ENCRYPTION_KEY`) dans le même fichier ; elle n'est pas nécessaire pour créer ou utiliser un compte.

Lancement complet dans un seul terminal ; les migrations D1 locales sont appliquées automatiquement avant le démarrage de l'API et de l'interface :

```powershell
npm.cmd run dev:local
```

Accès : http://localhost:3000. Contrôle API : http://localhost:8787/api/sante. `Ctrl+C` arrête les deux serveurs. Le lancement s'arrête avec un message explicite si le fichier de configuration ou `GEMINI_API_KEY` manque. Sous macOS/Linux, utiliser `npm` au lieu de `npm.cmd`.

Pour démarrer l'API seule avec `npm.cmd run dev:api`, les migrations locales sont également appliquées automatiquement avant son démarrage.

### Démonstration et administration

`npm.cmd run db:seed:local` charge les exemples fictifs sur une base locale de démonstration uniquement. Ne jamais exécuter ce seed en production. `npm.cmd run build` valide les types et construit le frontend/Worker. Créer l’administrateur via `npm.cmd run admin:create -- admin@exemple.ma` avec un mot de passe robuste fourni par variable d’environnement `ATNM_ADMIN_PASSWORD` ou généré par le script. La connexion administrative se trouve à `/admin/login`.

### Paquet local pour le jury

Après avoir commité les changements à distribuer et vérifié que le dépôt est propre, créer l'archive depuis la révision courante :

```powershell
npm.cmd run package:jury
```

Le script génère `artifacts/ATNM-jury.zip` à partir des fichiers versionnés et un mémo `artifacts/README-secret.txt`. L'archive est ignorée par Git et ne contient pas `worker/.dev.vars`. Remettez l'archive au jury, ainsi que le fichier `worker/.dev.vars`, séparément et de manière chiffrée. Après extraction et installation (`npm.cmd ci`), placer le fichier confidentiel reçu sous `worker/.dev.vars`, puis lancer avec l'unique commande `npm.cmd run dev:local`. Le fichier local reste ignoré par Git.

### Régénérer les données sous Windows

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r pipeline/requirements.txt
.\.venv\Scripts\python.exe pipeline/fetch_sources.py
.\.venv\Scripts\python.exe pipeline/build_dataset.py
```

Utiliser `--force` sur `fetch_sources.py` pour retélécharger les sources mises en cache. Pour les annonces :

```powershell
.\.venv\Scripts\python.exe pipeline/build_offres.py
.\.venv\Scripts\python.exe pipeline/collecte_offres.py
```

La première commande reconstruit l’instantané CSV ; la seconde actualise le flux fusionné. Elles modifient les fichiers générés : utiliser une copie de travail pour les essais. Sous Linux/macOS, utiliser `python3 -m venv .venv` et `.venv/bin/python`.

### Déploiement

Le projet prévoit Cloudflare Workers, D1 et R2. Pour un environnement distant, configurer le véritable identifiant D1, le bucket R2 et les secrets via Wrangler, puis appliquer les migrations distantes après sauvegarde et validation. `npm.cmd run build:worker` est un dry-run, pas un déploiement. Aucun environnement distant n’est attesté par ce document.

## 11. Vérifications réalisées

| Contrôle | Résultat observé lors de la révision |
|---|---|
| Compilation TypeScript et Vite | Réussie ; avertissement de taille du bundle restant |
| Compilation Worker (dry-run) | Réussie |
| Audit npm après correction | 0 vulnérabilité signalée à la date du test |
| Tests Python de collecte | 5 tests réussis |
| Migrations D1 sur base temporaire | 11/11 réussies |
| Clés étrangères D1 | Aucune violation signalée |
| Reproduction des données statistiques | JSON et GeoJSON identiques sémantiquement, hors date de génération du dataset |
| Schéma autonome du paquet | 12 tables vides, structure et intégrité SQLite vérifiées |
| Archive de données finale | Intégrité ZIP et empreintes SHA-256 validées |
| Interface locale | Navigation et principales fonctions vérifiées par l’équipe |

Commandes de contrôle :

```powershell
npm.cmd run build
npm.cmd run build:worker
npm.cmd audit
.\.venv\Scripts\python.exe -m unittest discover -s pipeline -p "test*.py" -v
```

Les résultats ne constituent pas une couverture exhaustive des parcours, des permissions ou de la production. Les anciens fichiers de test d’authentification ont été retirés du suivi Git ; leur présence historique nécessite une vérification des éventuels secrets exposés et une rotation si nécessaire. L’assistant dépend de la disponibilité du fournisseur externe.

## 12. Jeu de données livré

Archive de remise : `ATNM-Jeu-de-donnees-Final.zip` (livrée séparément du code). Le dossier `atnm-donnees/` regroupe les sources brutes (`brut/`), données consolidées (`consolide/`), exports tabulaires (`csv/`), instantané des offres (`offres/`), scripts (`pipeline/`), schéma SQL sans enregistrements (`schema/`), documentation et manifeste SHA-256. Voir [README-DONNEES.md](atnm-donnees/README-DONNEES.md).

Le paquet ne doit contenir ni base de comptes réelle, ni CV, ni secrets. Les offres sont un instantané daté ; leur nombre actif évolue indépendamment du paquet livré.

## 13. Limites et perspectives

- Les agrégats pondérés par la population totale ne reproduisent pas exactement les taux officiels régionaux, dont les dénominateurs sont la population active ou en âge de travailler.
- Les séries d’enquête comportent des incertitudes ; Fahs-Anjra ne dispose pas de taux de chômage dans le fichier utilisé. Aucune imputation artificielle n’est réalisée.
- Le faible historique, deux observations de test et les ruptures économiques limitent la portée des extrapolations. Comparer à des modèles naïfs et enrichir le backtest avant tout usage décisionnel fort.
- Les annonces collectées ne sont ni exhaustives ni représentatives. Les données ouvertes ANAPEC et les capacités OFPPT détaillées manquent dans les sources identifiées.
- Enrichir les nomenclatures, obtenir des accès autorisés aux données d’emploi et de formation, améliorer la couverture des tests, les traductions, les performances du bundle et la validation en production.

## 14. Équipe et concours

**TRYNOVA**

| Membre | Rôle |
|---|---|
| Nouhaila Ghoulam | Cheffe d'équipe |
| Sara Hadi | Membre de l’équipe |
| Insaf Fergani | Membre de l’équipe |
| Dr. Otman AGHZOUT | Encadrant académique |

Projet présenté dans le cadre du **Datathon Data-Territoires — édition 2026**, « Innover par la donnée au service des territoires ». Le concours demande un jeu de données, un dépôt de code documenté, un rapport méthodologique de 5 à 10 pages et un support de présentation. Ce README documente le dépôt et ne remplace pas le rapport d’analyse.


**Sources de données :**

- **Données statistiques officielles :** [Haut-Commissariat au Plan (HCP)](https://www.hcp.ma/) et [Portail Open Data Maroc](https://data.gov.ma/).
- **Données géographiques :** [geoBoundaries](https://www.geoboundaries.org/).
- **Offres d'emploi :** [ReKrute](https://www.rekrute.com/) et [Emploi.ma](https://www.emploi.ma/).

Les données statistiques historiques proviennent de sources officielles. Les annonces d'emploi sont collectées auprès des plateformes sources avec conservation de leurs liens d'origine. Les projections sont calculées à partir des observations historiques et ne constituent pas des statistiques officielles.

La traçabilité détaillée des sources est disponible dans le [registre des sources](data_raw/sources.json) et la [documentation des données](atnm-donnees/README-DONNEES.md).