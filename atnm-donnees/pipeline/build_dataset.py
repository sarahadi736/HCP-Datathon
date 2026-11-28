"""ATNM — construction du jeu de données à partir des fichiers officiels.

Ce script ne simule rien. Il lit les fichiers téléchargés par
`pipeline/fetch_sources.py` (HCP : population RGPH 2024, taux d'activité,
d'emploi et de chômage par province et par milieu, 2017-2025), contrôle leur
cohérence, calcule des agrégats régionaux pondérés par la population et ajuste
un modèle de prévision sur les séries réellement observées.

Les fichiers bruts sont lus dans `atnm-donnees/brut/` et les résultats écrits
dans `atnm-donnees/consolide/`.

Les indicateurs non disponibles en open data (offres ANAPEC, capacités OFPPT)
sont explicitement consignés comme indisponibles : aucune valeur n'est inventée.

Usage :
    python3 pipeline/fetch_sources.py     # télécharge les fichiers officiels
    python3 pipeline/build_dataset.py     # produit consolide/
"""

from __future__ import annotations

import argparse
import json
import math
import re
import unicodedata
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from taxonomy import METIERS, ORGANISMES, PROVINCES, REGION_NOM, SECTEURS

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "brut"
OUT_DIR = ROOT / "consolide"

ANNEES = list(range(2025, 2016, -1))  # 2025 → 2017, ordre des colonnes HCP
ANNEES_CHRONO = sorted(ANNEES)
INDICATEURS = {
    "chomage": ("taux_chomage_province.xlsx", "Taux de chômage"),
    "activite": ("taux_activite_province.xlsx", "Taux d'activité"),
    "emploi": ("taux_emploi_province.xlsx", "Taux d'emploi"),
}


# ---------------------------------------------------------------------------
# Utilitaires
# ---------------------------------------------------------------------------
def norm(text: object) -> str:
    value = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", value).strip().lower()


def to_number(value: object) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return None if (isinstance(value, float) and math.isnan(value)) else float(value)
    text = str(value).strip().replace(",", ".").replace("\u202f", "").replace(" ", "")
    if text in {"", "-", "–", "na", "nan", "..", "nd"}:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def province_code_from_hcp(label: str) -> str | None:
    target = norm(label)
    if not target or "region" in target:
        return None
    for p in PROVINCES:
        if norm(p["hcp"]) == target:
            return p["code"]
    for p in PROVINCES:
        if norm(p["hcp"]) in target:
            return p["code"]
    return None


# ---------------------------------------------------------------------------
# Lecture des fichiers
# ---------------------------------------------------------------------------
def read_population() -> dict[str, dict]:
    path = RAW / "population_rgph2024.xlsx"
    df = pd.read_excel(path, header=None)
    found: dict[str, dict] = {}
    region_total = None

    for _, row in df.iterrows():
        label = norm(row[0])
        if not label:
            continue
        if region_total is None and "tanger-tetouan" in label:
            value = to_number(row[3])
            if value and value > 3_000_000:
                region_total = int(value)
        if "milieu" in label:
            # lignes déclinées par milieu de résidence : elles ne portent pas le total
            continue
        for p in PROVINCES:
            if re.search(norm(p["rgph"]), label):
                pop = to_number(row[3])
                men = to_number(row[4])
                if pop and pop > 5_000 and p["code"] not in found:
                    found[p["code"]] = {
                        "population": int(pop),
                        "menages": int(men) if men else None,
                    }
    if region_total is None:
        region_total = sum(v["population"] for v in found.values())
    manquants = [p["nom"] for p in PROVINCES if p["code"] not in found]
    if manquants:
        raise SystemExit(f"Population introuvable pour : {manquants}")
    return {"provinces": found, "region_total": region_total}


def read_rates(filename: str) -> dict[str, dict[str, dict[str, float | None]]]:
    """Retourne {province_code: {milieu: {annee: valeur}}}."""
    path = RAW / filename
    if not path.exists():
        raise SystemExit(f"Fichier manquant : {path}. Lancez pipeline/fetch_sources.py.")
    df = pd.read_excel(path, header=None).iloc[2:]
    result: dict[str, dict[str, dict[str, float | None]]] = {}
    for _, row in df.iterrows():
        milieu = norm(row[0])
        if milieu not in {"national", "urbain", "rural"}:
            continue
        code = province_code_from_hcp(row[1])
        if not code:
            continue
        values = {}
        for i, annee in enumerate(ANNEES):
            values[str(annee)] = to_number(row[2 + i]) if 2 + i < len(row) else None
        result.setdefault(code, {}).setdefault(milieu, values)
    return result


# ---------------------------------------------------------------------------
# Agrégats et prévision
# ---------------------------------------------------------------------------
def weighted(value_map: dict[str, float | None], weights: dict[str, float]) -> float | None:
    num = den = 0.0
    for code, value in value_map.items():
        if value is None:
            continue
        w = weights.get(code, 0.0)
        num += value * w
        den += w
    return round(num / den, 2) if den else None


def linear_fit(years: list[int], values: list[float]) -> dict:
    x = np.array(years, dtype=float)
    y = np.array(values, dtype=float)
    n = len(x)
    design = np.column_stack([np.ones(n), x])
    beta, *_ = np.linalg.lstsq(design, y, rcond=None)
    fitted = design @ beta
    resid = y - fitted
    df = max(n - 2, 1)
    sigma = float(np.sqrt(np.sum(resid ** 2) / df))
    xbar = float(x.mean())
    sxx = float(np.sum((x - xbar) ** 2)) or 1.0
    return {"beta": beta, "sigma": sigma, "xbar": xbar, "sxx": sxx, "n": n}


def predict(model: dict, year: int, t_crit: float = 2.36) -> tuple[float, float, float]:
    a, b = model["beta"]
    yhat = a + b * year
    se = model["sigma"] * math.sqrt(1 + 1 / model["n"] + ((year - model["xbar"]) ** 2) / model["sxx"])
    half = t_crit * se
    return yhat, yhat - half, yhat + half


def backtest(years: list[int], values: list[float], horizon: int = 2) -> dict:
    train_years, train_values = years[:-horizon], values[:-horizon]
    test_years, test_values = years[-horizon:], values[-horizon:]
    model = linear_fit(train_years, train_values)
    preds = [predict(model, y)[0] for y in test_years]
    mae = float(np.mean(np.abs(np.array(test_values) - np.array(preds))))
    rmse = float(np.sqrt(np.mean((np.array(test_values) - np.array(preds)) ** 2)))
    mape = float(np.mean(np.abs((np.array(test_values) - np.array(preds)) / np.clip(np.abs(test_values), 1, None))) * 100)
    naive = float(np.mean(np.abs(np.array(test_values) - train_values[-1])))
    return {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "mape": round(mape, 1),
        "mae_naif": round(naive, 2),
        "gain_vs_naif": round((naive - mae) / naive * 100, 1) if naive else 0.0,
    }


def forecast_series(code: str, nom: str, indicateur: str, series: dict[str, float | None]) -> dict | None:
    points = [(int(a), v) for a, v in sorted(series.items()) if v is not None]
    if len(points) < 6:
        return None
    years = [p[0] for p in points]
    values = [p[1] for p in points]
    model = linear_fit(years, values)
    prevision = []
    for year in (2026, 2027, 2028):
        yhat, lo, hi = predict(model, year)
        prevision.append({
            "annee": year,
            "yhat": round(yhat, 2),
            "lo": round(max(lo, 0.0), 2),
            "hi": round(hi, 2),
        })
    metrics = backtest(years, values, horizon=2)
    fiabilite = "élevée" if metrics["mape"] < 10 else "moyenne" if metrics["mape"] < 20 else "faible"
    return {
        "code": code,
        "nom": nom,
        "indicateur": indicateur,
        "historique": [{"annee": y, "valeur": v} for y, v in points],
        "prevision": prevision,
        "metriques": metrics,
        "tendance_annuelle": round(float(model["beta"][1]), 2),
        "fiabilite": fiabilite,
        "n_observations": len(points),
    }


# ---------------------------------------------------------------------------
# Fond cartographique
# ---------------------------------------------------------------------------
def build_geojson() -> dict:
    path = RAW / "mar-adm2.geojson"
    if not path.exists():
        print("[warn] fond cartographique absent : lancez pipeline/fetch_sources.py")
        return {"type": "FeatureCollection", "features": []}
    raw = json.loads(path.read_text(encoding="utf-8"))
    by_name = {p["geo"]: p for p in PROVINCES}
    features = []
    for feat in raw["features"]:
        prov = by_name.get(feat["properties"].get("shapeName"))
        if not prov:
            continue
        features.append({
            "type": "Feature",
            "properties": {"code": prov["code"], "nom": prov["nom"]},
            "geometry": simplify_geometry(feat["geometry"], 4),
        })
    return {"type": "FeatureCollection", "features": features}


def simplify_geometry(geom: dict, precision: int) -> dict:
    def rnd(coords):
        if isinstance(coords[0], (int, float)):
            return [round(coords[0], precision), round(coords[1], precision)]
        return [rnd(c) for c in coords]

    return {"type": geom["type"], "coordinates": rnd(geom["coordinates"])}


# ---------------------------------------------------------------------------
# Assemblage
# ---------------------------------------------------------------------------
def main() -> None:
    argparse.ArgumentParser().parse_args()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    registre_path = RAW / "sources.json"
    if not registre_path.exists():
        raise SystemExit("brut/sources.json absent : lancez pipeline/fetch_sources.py")
    registre = json.loads(registre_path.read_text(encoding="utf-8"))

    population = read_population()
    taux = {key: read_rates(fname) for key, (fname, _) in INDICATEURS.items()}

    pops = {code: info["population"] for code, info in population["provinces"].items()}
    total_pop = population["region_total"]
    weights = {code: pop / total_pop for code, pop in pops.items()}

    cellules_attendues = 0
    cellules_renseignees = 0

    provinces_out = []
    for p in PROVINCES:
        code = p["code"]
        series: dict[str, dict[str, float | None]] = {}
        for key in INDICATEURS:
            values = taux[key].get(code, {}).get("national", {})
            series[key] = {a: values.get(a) for a in map(str, ANNEES_CHRONO)}
            cellules_attendues += len(ANNEES_CHRONO)
            cellules_renseignees += sum(1 for v in series[key].values() if v is not None)
        for key, milieu in (("chomage_urbain", "urbain"), ("chomage_rural", "rural")):
            values = taux["chomage"].get(code, {}).get(milieu, {})
            series[key] = {a: values.get(a) for a in map(str, ANNEES_CHRONO)}

        dernier = int(ANNEES_CHRONO[-1])
        actuel = {k: series[k].get(str(dernier)) for k in ("chomage", "activite", "emploi")}
        evolution = {
            "delta_chomage_pts": round(actuel["chomage"] - series["chomage"].get("2017", actuel["chomage"]), 2)
            if actuel["chomage"] is not None and series["chomage"].get("2017") is not None else None,
            "delta_activite_pts": round(actuel["activite"] - series["activite"].get("2017", actuel["activite"]), 2)
            if actuel["activite"] is not None and series["activite"].get("2017") is not None else None,
            "delta_emploi_pts": round(actuel["emploi"] - series["emploi"].get("2017", actuel["emploi"]), 2)
            if actuel["emploi"] is not None and series["emploi"].get("2017") is not None else None,
        }
        urbain = series["chomage_urbain"].get(str(dernier))
        rural = series["chomage_rural"].get(str(dernier))

        provinces_out.append({
            "code": code,
            "nom": p["nom"],
            "type": p["type"],
            "pole": p["pole"],
            "population": pops[code],
            "menages": population["provinces"][code]["menages"],
            "part_population": round(weights[code], 4),
            "series": series,
            "dernier": {
                "annee": dernier,
                "taux_chomage": actuel["chomage"],
                "taux_activite": actuel["activite"],
                "taux_emploi": actuel["emploi"],
            },
            "evolution": evolution,
            "ecart_urbain_rural": {
                "urbain": urbain,
                "rural": rural,
                "ecart": round(urbain - rural, 2) if urbain is not None and rural is not None else None,
            },
        })

    # classement par taux de chômage 2025 (1 = plus élevé)
    ordre = sorted(
        [p for p in provinces_out if p["dernier"]["taux_chomage"] is not None],
        key=lambda p: -p["dernier"]["taux_chomage"],
    )
    for rang, p in enumerate(ordre, start=1):
        p["rang_chomage"] = rang

    # série régionale : moyenne pondérée par la population
    dans_region = {str(a): weighted({p["code"]: p["series"]["chomage"][str(a)] for p in provinces_out}, weights)
                   for a in ANNEES_CHRONO}
    activite_region = {str(a): weighted({p["code"]: p["series"]["activite"][str(a)] for p in provinces_out}, weights)
                       for a in ANNEES_CHRONO}
    emploi_region = {str(a): weighted({p["code"]: p["series"]["emploi"][str(a)] for p in provinces_out}, weights)
                     for a in ANNEES_CHRONO}

    # prévisions sur les séries réelles
    previsions = []
    for p in provinces_out:
        for key, label in (("chomage", "Taux de chômage"), ("emploi", "Taux d'emploi")):
            fc = forecast_series(p["code"], p["nom"], key, p["series"][key])
            if fc:
                fc["indicateur_label"] = label
                previsions.append(fc)

    # référentiel métiers/compétences (non quantifié)
    competences: dict[str, dict] = {}
    metiers_out = []
    for i, (nom, secteur, famille, niveau, comps, desc) in enumerate(METIERS, start=1):
        code = f"M{i:02d}"
        comp_list = []
        for c in comps:
            existing = next((v for v in competences.values() if norm(v["nom"]) == norm(c)), None)
            if existing:
                existing["metiers"].append(code)
                comp_list.append({"code": existing["code"], "nom": existing["nom"]})
            else:
                ccode = f"C{len(competences) + 1:03d}"
                competences[ccode] = {"code": ccode, "nom": c, "metiers": [code]}
                comp_list.append({"code": ccode, "nom": c})
        metiers_out.append({
            "code": code, "nom": nom, "secteur": secteur, "famille": famille,
            "niveau": niveau, "description": desc, "competences": comp_list,
        })

    secteurs_out = []
    for s in SECTEURS:
        ms = [m for m in metiers_out if m["secteur"] == s["code"]]
        secteurs_out.append({**s, "nb_metiers": len(ms), "metiers": [m["code"] for m in ms]})

    formations_out = [
        {"code": f"F{i:03d}", "organisme": org, "type": typ, "province": code}
        for i, (org, typ, code) in enumerate(ORGANISMES, start=1)
    ]

    total_provinces_pop = sum(pops.values())
    ecart_population = total_provinces_pop - total_pop

    mape_moyen = round(float(np.mean([x["metriques"]["mape"] for x in previsions])), 1) if previsions else None

    dataset = {
        "meta": {
            "titre": "Atlas des Talents du Nord du Maroc",
            "sous_titre": "De la donnée statistique à la puissance des territoires",
            "region": REGION_NOM,
            "perimetre": [p["nom"] for p in PROVINCES],
            "version": "0.2.0-donnees-officielles",
            "genere_le": date.today().isoformat(),
            "annees": ANNEES_CHRONO,
            "annee_reference": ANNEES_CHRONO[-1],
            "population_region": total_pop,
            "avertissement": (
                "Les indicateurs territoriaux proviennent exclusivement des fichiers publiés par le "
                "Haut-Commissariat au Plan (population légale RGPH 2024 ; taux d'activité, d'emploi et de "
                "chômage par province, 2017-2025) et du fond cartographique geoBoundaries (ODbL 1.0)."
            ),
            "limites_principales": [
                "Taux issus d'enquêtes : estimations assorties d'incertitude, cases non renseignées conservées telles quelles.",
                "Population issue du RGPH 2024 : photographie au 1er septembre 2024, non une série annuelle.",
            ],
        },
        "sources": registre["sources"],
        "annees": ANNEES_CHRONO,
        "region": {
            "series": {"chomage": dans_region, "activite": activite_region, "emploi": emploi_region},
            "dernier": {
                "annee": ANNEES_CHRONO[-1],
                "taux_chomage": dans_region[str(ANNEES_CHRONO[-1])],
                "taux_activite": activite_region[str(ANNEES_CHRONO[-1])],
                "taux_emploi": emploi_region[str(ANNEES_CHRONO[-1])],
            },
            "evolution": {
                "delta_chomage_pts": round(dans_region["2025"] - dans_region["2017"], 2)
                if dans_region.get("2025") is not None and dans_region.get("2017") is not None else None,
            },
            "population": total_pop,
        },
        "provinces": provinces_out,
        "previsions": previsions,
        "metiers": metiers_out,
        "competences": sorted(competences.values(), key=lambda c: c["code"]),
        "secteurs": secteurs_out,
        "formations": formations_out,
        "qualite": {
            "cellules_attendues": cellules_attendues,
            "cellules_renseignees": cellules_renseignees,
            "completude": round(cellules_renseignees / cellules_attendues, 4) if cellules_attendues else 0,
            "provinces_couvertes": len(provinces_out),
            "annees_couvertes": len(ANNEES_CHRONO),
            "sources_verifiees": len(registre["sources"]),
            "controle_population": {
                "somme_provinces": total_provinces_pop,
                "total_region": total_pop,
                "ecart": ecart_population,
                "coherent": abs(ecart_population) <= 5,
            },
            "previsions_ajustees": len(previsions),
            "mape_moyen": mape_moyen,
        },
        "kpi": [
            {"dimension": "Sources", "objectif": "Traçabilité documentaire",
             "mesure": f"{len(registre['sources'])} fichiers officiels, empreinte SHA-256 consignée",
             "valeur": len(registre["sources"]), "unite": "sources"},
            {"dimension": "Couverture", "objectif": "Décrire les territoires",
             "mesure": f"{len(provinces_out)} provinces × {len(ANNEES_CHRONO)} années",
             "valeur": len(provinces_out), "unite": "provinces"},
            {"dimension": "Complétude", "objectif": "Fiabiliser les séries",
             "mesure": f"{cellules_renseignees} / {cellules_attendues} cellules renseignées",
             "valeur": round(cellules_renseignees / cellules_attendues * 100, 1) if cellules_attendues else 0,
             "unite": "%"},
            {"dimension": "Prévision", "objectif": "Estimer les tendances",
             "mesure": f"backtest 2024-2025, MAPE moyen {mape_moyen} %",
             "valeur": mape_moyen, "unite": "% MAPE"},
            {"dimension": "Transparence", "objectif": "Assumer les manques",
             "mesure": f"{len(registre['indisponibles'])} sources identifiées mais non disponibles",
             "valeur": len(registre["indisponibles"]), "unite": "volets ouverts"},
        ],
    }

    (OUT_DIR / "dataset.json").write_text(json.dumps(dataset, ensure_ascii=False, indent=1), encoding="utf-8")
    geo = build_geojson()
    (OUT_DIR / "provinces.geojson").write_text(json.dumps(geo, ensure_ascii=False), encoding="utf-8")

    print(f"population régionale : {total_pop:,} habitants (écart provinces/région : {ecart_population})")
    print(f"complétude : {cellules_renseignees}/{cellules_attendues} cellules")
    print(f"chômage régional 2025 : {dans_region['2025']} %  (2017 : {dans_region['2017']} %)")
    print(f"prévisions ajustées : {len(previsions)} séries, MAPE moyen {mape_moyen} %")
    print(f"géométries : {len(geo['features'])} provinces")


if __name__ == "__main__":
    main()
