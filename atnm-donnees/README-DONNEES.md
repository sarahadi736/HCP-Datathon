# ATNM — données du projet

Lot complet des données nécessaires à **ATNM, Atlas des Talents du Nord du Maroc**
(région Tanger-Tétouan-Al Hoceïma, 8 provinces/préfectures, 2017-2025, projections 2026-2028).

**Aucune donnée n'est simulée ni inventée.** Une valeur non publiée par une source officielle
reste vide (`null`) et disparaît des graphiques. Les prévisions sont des régressions linéaires
explicitement étiquetées comme telles.

---

## 1. Arborescence

```
atnm-donnees/
├── README-DONNEES.md          ce fichier
├── MANIFESTE.json             inventaire + taille + SHA-256 de chaque fichier
├── brut/                      fichiers officiels téléchargés, non modifiés
│   ├── population_rgph2024.xlsx
│   ├── taux_chomage_province.xlsx
│   ├── taux_activite_province.xlsx
│   ├── taux_emploi_province.xlsx
│   ├── mar-adm2.geojson
│   └── sources.json           traçabilité des 5 sources + données indisponibles
├── consolide/                 ce que l'application consomme réellement
│   ├── dataset.json           75 Ko — indicateurs, référentiels, prévisions, qualité
│   └── provinces.geojson      33 Ko — fond de carte des 8 provinces
├── csv/                       exports tableurs des mêmes données
├── pipeline/                  scripts de production (Python)
└── schema/0001_init.sql       schéma D1/SQLite de la plateforme (comptes, offres, candidatures)
```

Les fichiers de `consolide/` contiennent le même jeu statistique et les mêmes géométries que
ceux servis par l'application (`public/data/dataset.json`, `public/data/provinces.geojson`).
Le champ `fichier_local` des sources est relatif à ce paquet (`brut/`); il diffère donc de la
copie du projet principal (`data_raw/`). Pour servir les fichiers du paquet, les copier dans
`public/data/`.

---

## 2. Sources et licences

| ID | Source | Institution | Millésime | Licence | Usage |
| --- | --- | --- | --- | --- | --- |
| HCP-RGPH2024-POP | Population légale du Royaume | Haut-Commissariat au Plan | RGPH 2024 | Usage public avec citation | Population et ménages par province |
| HCP-TXCH | Taux de chômage par province et milieu | HCP via data.gov.ma | 2017-2025 | ODbL 1.0 | Série chômage |
| HCP-TXACT | Taux d'activité par province et milieu | HCP via data.gov.ma | 2017-2025 | ODbL 1.0 | Série activité |
| HCP-TXEMP | Taux d'emploi par province et milieu | HCP via data.gov.ma | 2017-2025 | ODbL 1.0 | Série emploi |
| GEO-BOUNDARIES | Limites administratives ADM2 Maroc | geoBoundaries (OSM) | 2023 | ODbL 1.0 | Fond cartographique |

URL exactes, tailles et empreintes SHA-256 : `brut/sources.json` et `csv/sources.csv`.
Les empreintes sont vérifiables avec `sha256sum brut/*.xlsx`.

### Limites à afficher avec les chiffres

- RGPH 2024 : photographie au 1er septembre 2024, **pas** une série annuelle.
- Taux HCP : estimations d'enquête, intervalle de confiance non nul, `-` dans les fichiers
  d'origine = valeur non publiée (convertie en vide, jamais interpolée).
- Contours : géométries simplifiées, sans valeur de document officiel de délimitation.
- Effectifs faibles : aucun agrégat n'est diffusé sous le seuil **k = 5** (règle appliquée
  côté plateforme aux données de candidats, pas aux séries HCP qui sont déjà agrégées).

### Données identifiées mais indisponibles (rien n'est inventé à leur place)

| Donnée | Statut | Conséquence dans le produit |
| --- | --- | --- |
| Offres d'emploi ANAPEC | Pas d'API ni de fichier ouvert | Aucun volume d'offres affiché ; convention de partenariat nécessaire |
| Carte de formation / places OFPPT | Pas de fichier structuré par filière et province | Aucune capacité de formation affichée |

Détail complet : `csv/donnees_indisponibles.csv`.

---

## 3. Contenu du jeu consolidé (`consolide/dataset.json`)

| Clé | Volume | Contenu |
| --- | --- | --- |
| `meta` | — | Titre, périmètre, années, année de référence, population régionale, avertissement |
| `sources` | 5 | Traçabilité (URL, licence, millésime, SHA-256) |
| `region` | 3 séries | Chômage, activité, emploi régionaux 2017-2025 (moyenne pondérée par population) |
| `provinces` | 8 | Référentiel + population + ménages + séries par milieu |
| `previsions` | 15 | Couples province/indicateur projetés 2026-2028 (emploi pour les 8 provinces, chômage pour 7) + métriques de backtest |
| `metiers` | 37 | Métiers avec secteur, famille, niveau, description, compétences |
| `competences` | 129 | Compétences et métiers qui les mobilisent |
| `secteurs` | 8 | Secteurs, couleur, description, métiers rattachés |
| `formations` | 7 | Organismes de formation du référentiel (non quantifiés) |
| `kpi` | 5 | Indicateurs de pilotage de la démarche |
| `qualite` | 9 | Complétude, couverture, contrôle de population, MAPE moyen |

### Contrôles qualité intégrés

- Somme des populations provinciales comparée au total régional publié (4 030 222 hab.).
- Nombre de cellules renseignées / attendues et taux de complétude.
- Backtest des projections : apprentissage 2017-2023, test 2024-2025, MAE / RMSE / MAPE
  comparés à la persistance. Quand la tendance linéaire fait moins bien que la persistance,
  le gain négatif est publié tel quel.

---

## 4. Exports CSV (`csv/`)

Encodage UTF-8, séparateur virgule, première ligne = en-têtes.

| Fichier | Lignes | Colonnes principales |
| --- | --- | --- |
| `provinces.csv` | 8 | code, nom, type, pole, population, menages, part_population, dernier, evolution, ecart_urbain_rural, rang_chomage (les 4 derniers en JSON) |
| `series_province.csv` | 360 | code, province, indicateur, annee, valeur (format long) |
| `series_region.csv` | 27 | indicateur, annee, valeur |
| `previsions_2026_2028.csv` | 45 | code, province, indicateur, annee, prevision, borne_basse, borne_haute, tendance_annuelle, fiabilite, mae, rmse, mape, mae_naif, gain_vs_naif |
| `metiers.csv` | 37 | code, nom, secteur, famille, niveau, description, competences (codes séparés par `;`) |
| `competences.csv` | 129 | code, nom, metiers |
| `secteurs.csv` | 8 | code, nom, couleur, description, nb_metiers, metiers |
| `formations.csv` | 7 | code, organisme, type, province, … |
| `indicateurs_cles.csv` | 5 | dimension, objectif, mesure, valeur, unite |
| `sources.csv` | 5 | id, nom, url, institution, licence, millesime, sha256 |
| `donnees_indisponibles.csv` | 2 | id, nom, institution, statut, constat, consequence |
| `qualite.csv` | 9 | indicateur, valeur |

Indicateurs utilisés dans `series_*.csv` : `chomage`, `activite`, `emploi`,
`chomage_urbain`, `chomage_rural`, `activite_urbaine`, `activite_rurale`,
`emploi_urbain`, `emploi_rural`.

---

## 5. Schéma de base (`schema/0001_init.sql`)

Le schéma D1/SQLite correspond à la version finale de la plateforme ATNM. Il est reconstruit à partir des 11 migrations du projet.

Il contient 12 tables :

- `utilisateurs`, `sessions` : comptes et sessions.
- `candidats`, `entreprises` : profils des utilisateurs.
- `offres`, `candidatures`, `contacts` : gestion du recrutement.
- `journal` : journal d'audit.
- `notifications`, `notification_config` : gestion des notifications.
- `jetons_auth`, `codes_recuperation_mfa` : sécurité et authentification.

**Validation :** les 11 migrations, la conformité du schéma exporté et son intégrité SQL ont été vérifiées.

Le fichier contient uniquement la structure de la base, sans données personnelles, comptes de démonstration ni données simulées.

Pour installer la plateforme, utiliser les migrations du dossier `worker/migrations/`. Ne pas appliquer ce schéma sur une base existante.

---

---

## 6. Régénérer les données

```bash
python -m venv .venv
.venv\Scripts\python -m pip install -r pipeline\requirements.txt  # Windows
.venv\Scripts\python pipeline\fetch_sources.py    # téléchargement + empreintes + brut/sources.json
.venv\Scripts\python pipeline\build_dataset.py    # consolide/dataset.json + provinces.geojson
```

Sur macOS/Linux, utiliser `.venv/bin/python` et des `/` dans les chemins.
Depuis la racine du projet, `npm run data` utilise le pipeline principal et écrit dans
`public/data/`; il n'utilise pas les scripts de ce paquet.

Le pipeline est déterministe (aucun aléatoire). Si une source officielle change, relancer
`fetch_sources.py` met à jour `sources.json` et les empreintes, puis `build_dataset.py`
recalcule séries, prévisions et contrôles qualité.

---

## 7. Vérifier l'intégrité

```bash
python3 - <<'EOF'
import json, hashlib
m=json.load(open('MANIFESTE.json'))
for f in m['fichiers']:
    h=hashlib.sha256(open(f['chemin'],'rb').read()).hexdigest()
    print('OK ' if h==f['sha256'] else 'ECART ', f['chemin'])
EOF
```

## 8. Données dynamiques du marché de l'emploi

Le projet dispose d'un pipeline automatisé de collecte et d'actualisation des annonces d'emploi provenant de ReKrute et Emploi.ma.

### Collecte initiale

Le fichier CSV initial contient 102 annonces collectées :

- Emploi.ma : 93 annonces.
- ReKrute : 9 annonces.

Le dossier `offres/` contient les statistiques agrégées de cette collecte initiale :

- `statistiques_sources.csv` : répartition par source.
- `statistiques_provinces.csv` : répartition territoriale.

### Actualisation dynamique

Le pipeline de collecte est programmé toutes les six heures via GitHub Actions.

Le nombre d'offres actives, d'annonces archivées, d'entreprises citées, de villes couvertes et de sources actives évolue selon les résultats de la collecte et le statut des annonces.

Les statistiques du package constituent donc un instantané de la collecte initiale et non un état permanent du marché de l'emploi.

Aucune annonce fictive n'est ajoutée pour compléter les données manquantes. Les statistiques ne constituent pas un recensement exhaustif du marché régional.

Les annonces individuelles ne sont pas redistribuées dans ce package en l'absence de confirmation des droits de redistribution.