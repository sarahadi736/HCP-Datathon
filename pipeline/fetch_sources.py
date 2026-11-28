"""ATNM — acquisition des sources officielles.

Télécharge les fichiers réellement publiés par le Haut-Commissariat au Plan et
le portail national Open Data, calcule leur empreinte SHA-256 et consigne les
métadonnées de traçabilité dans `data_raw/sources.json`.

Aucune donnée n'est inventée ni reconstituée : ce script ne fait que récupérer
des fichiers publics sous licence ouverte.

Usage :
    python3 pipeline/fetch_sources.py [--force]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data_raw"

FICHIERS = [
    {
        "id": "HCP-RGPH2024-POP",
        "nom": "Population légale du Royaume — RGPH 2024",
        "fichier": "population_rgph2024.xlsx",
        "url": "https://www.hcp.ma/file/242341/",
        "institution": "Haut-Commissariat au Plan",
        "licence": "Usage public avec citation (HCP)",
        "millesime": "RGPH 2024",
        "granularite": "Région / province / commune",
        "usage": "Population légale et ménages par province",
        "limites": "Recensement au 1er septembre 2024 : photographie, non une série annuelle.",
    },
    {
        "id": "HCP-TXCH",
        "nom": "Taux de chômage selon les provinces/préfectures et le milieu",
        "fichier": "taux_chomage_province.xlsx",
        "url": (
            "https://data.gov.ma/data/dataset/a5f57c4c-f82c-4e0b-afc4-1e09f5de98a4/"
            "resource/8ee85745-bf8c-4f50-a094-04c6af0afe4a/download/i_imt_txch_02_data.xlsx"
        ),
        "institution": "Haut-Commissariat au Plan (via data.gov.ma)",
        "licence": "Open Data Commons ODbL 1.0",
        "millesime": "2017-2025",
        "granularite": "Province / préfecture, milieu de résidence",
        "usage": "Taux de chômage annuel par province",
        "limites": "Estimations d'enquête : intervalle de confiance non nul, cases vides signalées par « - ».",
    },
    {
        "id": "HCP-TXACT",
        "nom": "Taux d'activité selon les provinces/préfectures et le milieu",
        "fichier": "taux_activite_province.xlsx",
        "url": (
            "https://data.gov.ma/data/dataset/454e0139-311c-41f8-becf-6ce398a3169e/"
            "resource/1f7a4d39-2545-4082-b36c-1a9e9a803791/download/i_imt_txact_02_data.xlsx"
        ),
        "institution": "Haut-Commissariat au Plan (via data.gov.ma)",
        "licence": "Open Data Commons ODbL 1.0",
        "millesime": "2017-2025",
        "granularite": "Province / préfecture, milieu de résidence",
        "usage": "Taux d'activité annuel par province",
        "limites": "Estimations d'enquête ; rupture de série possible sur certaines provinces.",
    },
    {
        "id": "HCP-TXEMP",
        "nom": "Taux d'emploi selon les provinces/préfectures et le milieu",
        "fichier": "taux_emploi_province.xlsx",
        "url": (
            "https://data.gov.ma/data/dataset/ed1fd781-455c-4560-99e4-6fc52efe1d86/"
            "resource/6b4f1e7a-2f4a-42a5-b8ec-14c378534f5d/download/i_imt_txemp_02_data.xlsx"
        ),
        "institution": "Haut-Commissariat au Plan (via data.gov.ma)",
        "licence": "Open Data Commons ODbL 1.0",
        "millesime": "2017-2025",
        "granularite": "Province / préfecture, milieu de résidence",
        "usage": "Taux d'emploi annuel par province",
        "limites": "Estimations d'enquête ; cohérence avec le taux de chômage à vérifier province par province.",
    },
    {
        "id": "GEO-BOUNDARIES",
        "nom": "Limites administratives ADM2 — Maroc",
        "fichier": "mar-adm2.geojson",
        "url": (
            "https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/"
            "MAR/ADM2/geoBoundaries-MAR-ADM2_simplified.geojson"
        ),
        "institution": "geoBoundaries (OpenStreetMap, Wambacher)",
        "licence": "ODbL 1.0",
        "millesime": "2023",
        "granularite": "Province / préfecture",
        "usage": "Fond cartographique des provinces",
        "limites": "Géométries simplifiées ; ne vaut pas document officiel de délimitation.",
    },
]

# Sources identifiées mais NON disponibles en open data : consignées pour mémoire,
# afin que l'absence soit explicite et non comblée par des valeurs inventées.
INDISPONIBLES = [
    {
        "id": "ANAPEC-OFFRES",
        "nom": "Offres d'emploi publiées par l'ANAPEC",
        "institution": "ANAPEC",
        "statut": "non disponible en open data",
        "constat": "Le portail anapec.org n'expose ni API ni fichier ouvert ; une extraction nécessite une convention de partenariat.",
        "consequence": "Aucun volume d'offres n'est affiché dans le prototype.",
    },
    {
        "id": "OFPPT-CARTE",
        "nom": "Carte de formation et places pédagogiques par filière",
        "institution": "OFPPT",
        "statut": "non disponible en open data",
        "constat": "Les capacités sont communiquées au niveau national ou régional dans des communiqués, sans fichier structuré par filière et par province.",
        "consequence": "Aucune capacité de formation n'est affichée ; le module reste à instruire avec l'OFPPT.",
    },
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="retélécharger même si le fichier existe")
    args = parser.parse_args()

    RAW.mkdir(parents=True, exist_ok=True)
    registre = []

    for item in FICHIERS:
        cible = RAW / item["fichier"]
        if args.force or not cible.exists() or cible.stat().st_size == 0:
            print(f"→ téléchargement {item['fichier']}")
            with urllib.request.urlopen(item["url"], timeout=120) as resp:
                cible.write_bytes(resp.read())
        registre.append({
            **{k: v for k, v in item.items() if k != "fichier"},
            "fichier_local": f"data_raw/{item['fichier']}",
            "octets": cible.stat().st_size,
            "sha256": sha256(cible),
            "telecharge_le": date.today().isoformat(),
        })
        print(f"  {item['fichier']}: {cible.stat().st_size} octets")

    payload = {"sources": registre, "indisponibles": INDISPONIBLES}
    (RAW / "sources.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"registre écrit : data_raw/sources.json ({len(registre)} sources)")


if __name__ == "__main__":
    main()
