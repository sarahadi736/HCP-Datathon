# ATNM — Atlas des Talents du Nord du Maroc

**De la donnée statistique à la puissance des territoires.**
Plateforme d'intelligence territoriale du marché du travail pour la région
Tanger-Tétouan-Al Hoceïma (8 provinces).

> Projet académique réalisé par **FERGANI Insaf**, **HADI Sara** et **GHOULAM Nouhaila**,
> encadré par **Pr. Dr. Otman AGHZOUT**.

---

## 1. Données

Les indicateurs territoriaux et les offres du marché ne contiennent **aucune donnée simulée**.
La plateforme de mise en relation dispose d'un jeu de démonstration fictif, décrit au § 3.

### 1.1 Indicateurs territoriaux : sources officielles

Cinq fichiers publics, téléchargés, empreints (SHA-256) et versionnés dans
`data_raw/sources.json` :

| Source | Contenu | Licence | Millésime |
| --- | --- | --- | --- |
| HCP — RGPH 2024 | Population légale et ménages par province | Usage public avec citation | 2024 |
| HCP — data.gov.ma | Taux de chômage par province et milieu | ODbL 1.0 | 2017-2025 |
| HCP — data.gov.ma | Taux d'activité par province et milieu | ODbL 1.0 | 2017-2025 |
| HCP — data.gov.ma | Taux d'emploi par province et milieu | ODbL 1.0 | 2017-2025 |
| geoBoundaries / OSM | Limites administratives ADM2 | ODbL 1.0 | 2023 |

### 1.2 Offres d'emploi du marché : collecte d'annonces publiques

Les offres affichées dans l'onglet « Marché du travail » de la page Offres proviennent d'une
collecte d'annonces publiques sur **ReKrute.com** et **Emploi.ma**
(`public/data/offres_marche.json`).

- La page affiche le total recensé, la date de collecte, les offres détectées lors de la dernière
  collecte réussie et la date de publication fournie par la source. Une offre marquée « Nouvelle »
  a été repérée pendant cette collecte.
- Le total actif comprend les annonces datées de 30 jours maximum, vues dans la dernière collecte
  d'une source accessible. Les annonces sans date ou non vérifiées restent consultables en archive
  et ne sont pas comptées; les annonces datées de plus de 30 jours sont supprimées du jeu de données.
- Périmètre : annonces localisées dans la région, et annonces nationales déjà importées.
- La description intégrale n'est pas reprise : l'application renvoie vers l'annonce d'origine.
- La présence dans les résultats de la dernière collecte ne garantit pas que l'annonce soit encore
  ouverte : vérifiez toujours son statut sur le site d'origine.
- La collecte automatique d'Emploi.ma est bloquée (HTTP 403) : ses offres viennent d'un import
  antérieur, conservé en archive mais exclu du total actif tant que la source reste inaccessible.
  ReKrute est collecté automatiquement.

### 1.3 Ce qui n'existe pas en open data et n'est donc pas représenté

- les **offres officielles de l'ANAPEC** (aucune API ni fichier ouvert ; convention nécessaire) ;
- les **capacités de formation OFPPT** par filière et par province (communiqués agrégés
  seulement).

Ces deux manques sont consignés dans `data_raw/sources.json` (`indisponibles`), avec leur constat
et leur conséquence. Aucune valeur n'a été inventée pour les combler : c'est un choix
méthodologique, pas un oubli. Les offres ReKrute/Emploi.ma **ne remplacent pas** l'ANAPEC : elles
ne sont ni exhaustives ni représentatives du marché.

## 2. Chiffres clés (issus des fichiers officiels)

- Population régionale : **4 030 222** habitants (RGPH 2024) ; la somme des huit provinces
  égale exactement le total régional publié (contrôle automatique).
- Taux de chômage régional 2025 : **9,64 %** (moyenne pondérée par la population), contre
  8,45 % en 2017. Activité 2025 : 46,95 % ; emploi 2025 : 42,49 %.
- **207 / 216** cellules renseignées (95,8 %) : les cases publiées « - » par le HCP restent vides.
- **15** séries projetées 2026-2028, **MAPE moyen 16 %** au backtest 2024-2025.
- Référentiel : 37 métiers, 129 compétences, 8 secteurs.

## 3. Démarrage

Prérequis : **Node.js 20 ou plus**. Python 3 n'est nécessaire que pour régénérer les données.

Les fichiers `public/data/dataset.json`, `provinces.geojson` et `offres_marche.json` sont déjà
fournis : on peut lancer l'application sans exécuter le pipeline.

Pour un déploiement Cloudflare distant, remplacer le `database_id` de démonstration dans
`worker/wrangler.jsonc` par l'identifiant D1 du projet et créer le bucket R2 `atnm-cv`.
Appliquer aussi les migrations avant de déployer le Worker :
`npx wrangler d1 migrations apply atnm --remote --config worker/wrangler.jsonc`.
Le `--dry-run` valide uniquement la compilation; il ne vérifie pas ces ressources distantes.

### Sécurité des comptes

La migration `0010_account_security.sql` ajoute la confirmation d'adresse e-mail, la récupération
du mot de passe, les sessions révocables et la MFA TOTP. Les nouvelles inscriptions ne donnent
accès au compte qu'après confirmation de l'adresse. Les comptes publics déjà présents devront
demander un nouveau lien de vérification; les comptes administrateurs existants sont considérés
comme vérifiés, mais doivent configurer la MFA à leur prochaine connexion.

Configurer les variables secrètes du Worker avant d'activer les flux e-mail et la MFA :

```bash
npx wrangler secret put RESEND_API_KEY --config worker/wrangler.jsonc
npx wrangler secret put EMAIL_FROM --config worker/wrangler.jsonc
npx wrangler secret put MFA_ENCRYPTION_KEY --config worker/wrangler.jsonc
```

`EMAIL_FROM` doit être une adresse expéditrice vérifiée dans Resend. `MFA_ENCRYPTION_KEY` est
une clé aléatoire Base64 représentant exactement 32 octets; générer-la localement avec
`node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
Conserver cette clé dans un gestionnaire de secrets et en sauvegarder une copie sécurisée :
les secrets TOTP stockés dans D1 sont chiffrés avec elle, et sa perte empêchera leur déchiffrement.
Pour l'environnement local, définir les mêmes noms dans `worker/.dev.vars` sans les versionner.

La limite d'authentification est configurée dans `worker/wrangler.jsonc`. Les mots de passe
doivent faire 12 à 128 caractères et sont vérifiés via l'API k-anonymity de Have I Been Pwned :
seul le préfixe de leur empreinte SHA-1 est envoyé, jamais le mot de passe ni son empreinte
complète. Une indisponibilité de ce service empêche la création ou le changement de mot de passe
plutôt que de désactiver silencieusement le contrôle.

### Lancer l'application

```bash
npm install                 # dépendances (interface, wrangler, esbuild)
npm run build               # typecheck + build : crée dist/, requis par l'API
npm run db:local            # crée la base D1 locale (une seule fois)

# terminal 1 — API (Worker Cloudflare, D1, R2) sur http://127.0.0.1:8787
npm run dev:api

# terminal 2 — interface sur http://localhost:3000, /api proxifié vers l'API
npm run dev
```

Sans `npm run dev:api`, l'observatoire fonctionne (il lit des fichiers statiques), mais les
comptes, offres de la plateforme et candidatures sont indisponibles : la connexion renvoie une
erreur 500. Sans `npm run build`, `npm run dev:api` s'arrête avec une erreur sur le dossier
`dist`.

### Données de démonstration pour le hackathon

Après `npm run db:local`, charger les exemples **dans la base locale uniquement** :

```bash
npm run db:seed:local
```

Le seed relançable crée cinq profils candidats fictifs partageables dans la CVthèque, trois
entreprises fictives vérifiées, quatre offres et quatre candidatures. Les ICE et adresses sont
des placeholders ; aucun CV ni coordonnées personnelles réelles ne sont fournis. Le jeu sert à
présenter la recherche de candidats, les offres, les candidatures et les tableaux de bord.
**Ne pas charger ce seed sur la base distante ou en production.**

Pour la démonstration, tous les comptes du seed utilisent le mot de passe
`ATNM-demo-2026!` :

| Espace | Email |
| --- | --- |
| Candidat | `amina.demo@example.com` |
| Recruteur (CVthèque et entreprises) | `recruteur.rif.demo@example.com` |

Les autres comptes candidats sont `youssef.demo@example.com`, `salma.demo@example.com`,
`omar.demo@example.com` et `nour.demo@example.com`. Les deux autres comptes entreprise sont
`recruteur.energie.demo@example.com` et `recruteur.logistique.demo@example.com`.

### Créer le compte administrateur

```bash
ATNM_ADMIN_PASSWORD='choisir-un-mot-de-passe-solide' npm run admin:create -- admin@exemple.ma
```

Sous **Windows PowerShell** :

```powershell
$env:ATNM_ADMIN_PASSWORD = "choisir-un-mot-de-passe-solide"
npm run admin:create -- admin@exemple.ma
```

### Notes pour Windows

- Si PowerShell affiche « l'exécution de scripts est désactivée », exécuter une fois :
  `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`
  (ou utiliser `npm.cmd` / l'Invite de commandes).
- Sous Windows, `npx` est un script `.cmd` : le script `scripts/creer-admin.mjs` doit appeler
  `execFileSync` avec l'option `shell: process.platform === "win32"`.
- Dans les commandes Python, remplacer `.venv/bin/python` par `.venv\Scripts\python`.

### Régénérer les données (facultatif)

```bash
python3 -m venv .venv
.venv/bin/pip install -r pipeline/requirements.txt

.venv/bin/python pipeline/fetch_sources.py     # télécharge les fichiers officiels HCP + géométries
.venv/bin/python pipeline/build_dataset.py     # produit dataset.json et provinces.geojson

.venv/bin/python pipeline/build_offres.py      # depuis data_raw/offres_TTA_finales_extrait.csv
.venv/bin/python pipeline/collecte_offres.py   # collecte ReKrute + fusion (à planifier, ex. cron)
```

`npm run data:offres` reconstruit un instantané à partir du CSV. Pour rafraîchir le flux fusionné,
utiliser `npm run data:collecte`. Les annonces datées de plus de 30 jours sont supprimées du store;
celles sans date ou non vérifiées sont gardées dans `offres_archivees` et exclues du total actif.

`npm run data` enchaîne `fetch_sources.py` et `build_dataset.py` ; `npm run data:offres` et
`npm run data:collecte` lancent les deux scripts d'offres. Sous Windows, ces scripts npm
requièrent une commande `python3` disponible dans le `PATH`; sinon, lancer les scripts avec
`.venv\Scripts\python` comme indiqué ci-dessus.

## 4. Ce que fait l'application

### Observatoire (lecture seule, fichiers statiques)

| Écran | Contenu |
| --- | --- |
| Accueil | Présentation, chiffres clés, accès aux trois espaces |
| Territoires & Analyses | Quatre onglets : carte & statistiques (indicateurs régionaux, carte, comparaisons et séries 2017-2025), compétences, réseau & formation régionale, prospectives |
| Offres d'emploi | Deux onglets : offres du marché (collecte ReKrute / Emploi.ma) et offres publiées sur la plateforme par des entreprises vérifiées, avec filtres et dépôt de candidature |
| Assistant ATNM | Chat flottant et page de conversation Gemini, recommandations issues des référentiels ATNM et diagnostic candidat avec confirmation avant enregistrement |

### Plateforme de mise en relation

Trois espaces reliés au même backend (Worker Cloudflare, base D1, stockage R2).

| Espace | Accès | Fonctions |
| --- | --- | --- |
| Candidat | inscription libre, **sans condition de diplôme** | profil complet, CV PDF/DOCX facultatif, consentements, candidatures, sollicitations, métiers recommandés, suppression du compte |
| Recruteur | après **vérification de l'entreprise** | publication d'offres et de stages, CVthèque consentie, demandes de contact, suivi des candidatures, tableau de bord |
| Administration | compte provisionné côté serveur | vérification des entreprises, statistiques et gestion des rôles candidat/recruteur |

La connexion administrative est indépendante (`/admin/login`) et le tableau de bord est servi
sur `/admin/dashboard`. Les comptes candidat (`candidat` dans la base), entreprise (`recruteur`)
et administrateur (`admin`) conservent les rôles déjà utilisés par le projet. Un compte admin ne
peut être créé ni modifié depuis l'interface : utilisez `npm run admin:create`.

L'ancien espace « investisseur » a été supprimé : la migration `0002` convertit ses comptes
éventuels en comptes candidats, sans consentement implicite.

### Assistant ATNM — Gemini

L'assistant appelle Gemini uniquement depuis le Worker. Avant chaque conversation, l'utilisateur
doit cocher son accord : les messages, le jeu de données territorial public complet et les
informations de diagnostic sont envoyés à Gemini. Pour un recruteur connecté, le Worker ajoute
également la fiche synthétique de sa propre entreprise, ses offres publiées et le nombre agrégé de
candidatures, sans coordonnées ni identifiants légaux. ATNM ne conserve pas l'historique de la
conversation. Le diagnostic ne modifie le profil D1 qu'après confirmation explicite par un
candidat connecté.

Les réponses peuvent s'appuyer sur les séries HCP, provinces, projections, secteurs, compétences,
métiers, formations, sources et limites du fichier territorial, ainsi que les offres vérifiées et
non expirées de D1 et l'instantané ReKrute / Emploi.ma. L'assistant doit préciser les années,
territoires et sources des indicateurs, distinguer les projections des observations et signaler
les limites. Les annonces de marché peuvent être périmées; le site source reste la référence. Le
Worker filtre les identifiants retournés par le modèle pour n'afficher que les éléments réellement
transmis dans le contexte.

Pour obtenir une clé Gemini, créer une clé API dans Google AI Studio. Pour le développement
local, créer ou modifier `worker/.dev.vars` (ce fichier est ignoré par Git) :

```text
GEMINI_API_KEY=votre-cle-api
```

Pour un déploiement Cloudflare, configurer la clé comme secret avec
`npx wrangler secret put GEMINI_API_KEY --config worker/wrangler.jsonc`. Le modèle configuré
est `gemini-3.5-flash-lite`; le Worker limite chaque adresse IP à 10 requêtes par minute. Une clé
valide et un quota Gemini disponible sont nécessaires; le Worker signale les erreurs de clé,
de quota et de disponibilité, sans simuler de réponse.

La dictée utilise les fonctions du navigateur; le navigateur peut transmettre l'audio à son
propre service de reconnaissance. La lecture en arabe et en darija appelle séparément le modèle
`gemini-3.8-flash-tts` avec la voix `Kore`; ces lectures utilisent le quota Gemini. Les réponses
françaises utilisent la synthèse vocale du navigateur. L'offre gratuite Gemini peut utiliser
les contenus envoyés pour améliorer les produits Google; l'interface en informe l'utilisateur
avant tout envoi.

### Règles appliquées

- **Consentement explicite** : un profil n'entre dans la CVthèque que si le candidat l'a
  autorisé. Email et téléphone sont deux autorisations distinctes, révocables à tout moment.
- **Vérification préalable** : une entreprise non vérifiée ne publie pas d'offre et ne consulte
  pas de profil (refus 403 explicite, avec le statut renvoyé).
- **CV** : consultable par le candidat, et par un recruteur uniquement après une candidature à
  l'une de ses offres. Chaque consultation est journalisée.
- **Sécurité** : PBKDF2-SHA256 (210 000 itérations, sel par compte), sessions opaques dont seul
  le SHA-256 est stocké, cookie `HttpOnly`/`SameSite=Lax`, contrôle d'origine sur les mutations,
  requêtes SQL paramétrées, refus des fichiers autres que PDF/DOCX (signature vérifiée).
- **Droits** : retrait du consentement immédiat, suppression définitive du compte, du CV et des
  candidatures sur simple demande.
- **Administration** : toutes les routes admin vérifient l'authentification et le rôle côté
  Worker. Les rôles administrateur ne sont pas modifiables depuis l'interface ; les changements
  de rôle candidat/recruteur sont tracés dans la table `journal`.

L'identifiant légal (ICE) déclaré à l'inscription n'est pas vérifié automatiquement : la
validation est une décision humaine de l'administration.

**Aucun rôle privilégié n'est attribué à l'inscription**, quel que soit l'email utilisé. Le
premier compte administrateur est créé par provisionnement direct en base (voir § 3, option
`--remote` pour viser la base distante). Seul le hachage PBKDF2 du mot de passe est inséré ;
sans `ATNM_ADMIN_PASSWORD`, le script génère un mot de passe aléatoire et l'affiche une seule
fois.

### Consulter la base locale

```bash
npx wrangler d1 execute atnm --local --config worker/wrangler.jsonc --command "SELECT role, email, cree_le FROM utilisateurs"
```

Les tables sont : `utilisateurs`, `sessions`, `candidats`, `entreprises`, `offres`,
`candidatures`, `contacts`, `journal`. Sous Windows PowerShell, utiliser `npx.cmd`. La base
locale est stockée dans `worker/.wrangler/state/` ; la supprimer puis relancer `npm run db:local`
la remet à zéro.

## 5. Méthodes

- **Lecture directe** des XLSX du HCP : les taux publiés ne sont ni lissés ni interpolés.
- **Agrégat régional** = moyenne des taux pondérée par la population légale de chaque province.
- **Projection** = régression linéaire sur les années observées, intervalle à 95 % (t de Student,
  variance de prédiction complète).
- **Backtest** strictement chronologique : apprentissage 2017-2023, test 2024-2025, comparaison
  à une prévision naïve (dernière valeur connue). Le gain du modèle est affiché même lorsqu'il
  est négatif : sur des taux d'enquête, la persistance bat souvent la tendance linéaire.
- **Référentiel métiers** : nomenclature de travail, volontairement non quantifiée.
- **Offres du marché** : collecte d'annonces publiques, dédoublonnage par identifiant, date de
  première et de dernière vue conservées.

## 6. Limites

- Taux d'enquête : estimations avec intervalle de confiance ; les écarts de quelques dixièmes
  de point ne sont pas significatifs.
- Population : photographie au 1er septembre 2024, non une série annuelle.
- Deux années de test seulement : la mesure d'erreur est grossière, et la colonne de fiabilité
  des projections repose sur le MAPE seul alors que la plupart des séries font moins bien que la
  prévision naïve.
- Les offres ReKrute/Emploi.ma sont un échantillon d'annonces à une date donnée, non vérifié,
  non exhaustif et non représentatif de l'ensemble du marché. La collecte Emploi.ma est bloquée.
- Absence des offres ANAPEC et des capacités de formation OFPPT : le rapprochement offre/demande
  du cahier des charges reste à construire avec ces organismes.
- Fahs-Anjra ne figure pas dans le fichier de chômage du HCP : la province apparaît sans taux
  plutôt qu'avec une valeur estimée.
- Les candidats et recruteurs reçoivent des notifications persistantes dans leur espace pour les
  changements de candidature, prises de contact, nouvelles offres correspondantes, nouvelles
  candidatures et rappels d'expiration. Les emails transactionnels ne sont pas configurés ; les
  notifications sont donc uniquement visibles dans l'application.
- L'ICE n'est pas contrôlé contre un registre officiel, et les offres publiées sur la plateforme
  ne font l'objet d'aucune modération automatique : la vérification de l'entreprise est une
  décision humaine.
- Le module de questionnaire de compétences (`src/survey.ts`) n'est plus relié à l'interface :
  aucune couverture déclarée par compétence n'est affichée.

## 7. Structure

```
data_raw/               fichiers officiels téléchargés + sources.json (URL, licence, SHA-256)
                        + offres_store.json, offres_TTA_finales_extrait.csv (offres du marché)
pipeline/
  fetch_sources.py      acquisition et empreinte des fichiers officiels
  build_dataset.py      lecture, contrôle, agrégation, projection → public/data/
  build_offres.py       construction de offres_marche.json depuis l'extraction brute
  collecte_offres.py    collecte ReKrute / Emploi.ma et fusion (planifiable)
  taxonomy.py           provinces, secteurs, métiers, compétences, organismes
scripts/
  creer-admin.mjs       création du premier compte administrateur
worker/
  migrations/           schéma D1 (0001_init, 0002_suppression_espace_investisseur)
  src/index.ts          API : authentification, espaces candidat/recruteur/admin, agrégats
  src/auth.ts           PBKDF2, sessions hachées
  src/http.ts           validation, cookies, contrôle d'origine
  wrangler.jsonc        bindings D1/R2/assets pour le développement local
  deploy.json           manifest de déploiement (bundle esbuild + assets Vite)
src/
  App.tsx               coque, navigation, bandeau de provenance, routage des espaces
  api.ts                client typé de l'API
  session.tsx           contexte de session (compte courant, profil, entreprise)
  data.ts               types et accès aux données territoriales et aux offres du marché
  survey.ts             module de questionnaire (non relié à l'interface)
  components/           carte Leaflet, primitives d'interface
  views/                Accueil, Territoires (carte, compétences, réseau, prospectives), Offres,
                        ConnexionCandidat/Recruteur/Admin, EspaceCandidat, EspaceRecruteur,
                        EspaceAdmin
public/data/            dataset.json, provinces.geojson, offres_marche.json (générés)
```

## 8. Suite du projet

1. Convention d'accès aux offres ANAPEC (volume, intitulés, compétences) et aux capacités OFPPT.
2. Autorisation ou API pour fiabiliser la collecte Emploi.ma (aujourd'hui bloquée en 403).
3. Enrichissement du référentiel métiers par les nomenclatures officielles.
4. Passage à l'échelle nationale sur les mêmes fichiers provinciaux.
5. Module de mise en relation individuelle renforcé, sur base légale explicite (loi 09-08), avec
   notifications par email.
