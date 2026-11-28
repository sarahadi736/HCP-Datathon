# Pipeline ATNM

Deux étapes, aucune donnée simulée.

```bash
.venv/bin/python pipeline/fetch_sources.py     # 1. acquisition
.venv/bin/python pipeline/build_dataset.py     # 2. construction
```

Sorties : `public/data/dataset.json`, `public/data/provinces.geojson`.

## 1. Acquisition (`fetch_sources.py`)

Télécharge les fichiers publics et consigne pour chacun l'URL, l'institution, la licence, le
millésime, la granularité, la taille, la date de téléchargement et l'empreinte SHA-256 dans
`data_raw/sources.json`. Le script enregistre aussi la liste des données **identifiées mais
indisponibles** (offres ANAPEC, capacités OFPPT) avec le constat qui justifie leur absence.

## 2. Construction (`build_dataset.py`)

| Étape | Détail |
| --- | --- |
| Lecture | XLSX HCP : colonnes `Milieu`, `Provinces/Préfectures`, puis 2025 → 2017 |
| Harmonisation | Normalisation des libellés accentués ; lignes « milieu urbain/rural » exclues du total ; province identifiée par motif |
| Nettoyage | `-` et cellules vides convertis en `null` — **aucune interpolation** |
| Contrôles | Somme des populations provinciales vs total régional publié ; comptage des cellules renseignées |
| Agrégation | Moyenne des taux pondérée par la population légale (niveau régional) |
| Projection | Régression linéaire, intervalle à 95 % (t de Student, variance de prédiction), 2026-2028 |
| Backtest | Apprentissage 2017-2023, test 2024-2025, MAE / RMSE / MAPE, comparaison à la persistance |
| Référentiels | Métiers, compétences, secteurs, organismes de formation (non quantifiés) |

## Invariants

- **Aucune valeur inventée.** Une case non publiée reste `null` et disparaît des graphiques.
- **Traçabilité** : chaque source a une empreinte SHA-256 et une licence vérifiables.
- **Pas de fuite temporelle** : le backtest n'utilise que les années antérieures à la période testée.
- **Honnêteté du gain** : si la tendance linéaire fait moins bien que la persistance, le gain
  négatif est publié tel quel (cas fréquent sur les taux d'enquête).
- **Reproductibilité** : pas d'aléatoire ; le résultat ne dépend que des fichiers téléchargés.
