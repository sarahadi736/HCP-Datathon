#!/usr/bin/env python3
"""Construit public/data/offres_marche.json à partir de la collecte ReKrute / Emploi.ma.

Entrée  : data_raw/offres_TTA_finales_extrait.csv
Sortie  : public/data/offres_marche.json

Le fichier d'entrée est une extraction brute des pages d'annonces : les colonnes utiles
sont offer_id, titre, entreprise, ville, province, region, source et url. Le champ
« description » n'est pas repris (copie intégrale de la page) : l'application renvoie vers
l'annonce d'origine.

Usage :
    python3 pipeline/build_offres.py
    python3 pipeline/build_offres.py --entree autre.csv --sortie /tmp/offres.json
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import os
import re
import sys
from collections import Counter

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTREE_DEFAUT = os.path.join(RACINE, "data_raw", "offres_TTA_finales_extrait.csv")
SORTIE_DEFAUT = os.path.join(RACINE, "public", "data", "offres_marche.json")

REGION = "Tanger-Tétouan-Al Hoceïma"
PROVINCES = [
    "Tanger-Assilah",
    "Fahs-Anjra",
    "M'diq-Fnideq",
    "Tétouan",
    "Chefchaouen",
    "Larache",
    "Al Hoceïma",
    "Ouezzane",
]

COLONNES = ["offer_id", "titre", "entreprise", "ville", "province", "region", "description", "source", "url"]


def lire_lignes(chemin: str) -> tuple[list[dict[str, str]], str]:
    """Lit un CSV classique ou un tableau Markdown (export « | a | b | »)."""
    with open(chemin, "r", encoding="utf-8-sig", newline="") as f:
        debut = f.read(4096)
        f.seek(0)
        if debut.lstrip().startswith("|"):
            return _lire_tableau_markdown(f), "markdown"
        echantillon = debut
        try:
            dialecte = csv.Sniffer().sniff(echantillon, delimiters=",;\t")
        except csv.Error:
            dialecte = csv.excel
        return list(csv.DictReader(f, dialect=dialecte)), "csv:" + dialecte.delimiter


def _lire_tableau_markdown(f) -> list[dict[str, str]]:
    lignes: list[dict[str, str]] = []
    entetes: list[str] | None = None
    for brute in f:
        ligne = brute.rstrip("\n")
        if not ligne.strip():
            continue
        cellules = [c.strip() for c in ligne.strip().strip("|").split("|")]
        if entetes is None:
            entetes = cellules
            continue
        if all(set(c) <= set("-: ") and c for c in cellules):
            continue  # ligne de séparation |---|
        lignes.append(dict(zip(entetes, cellules)))
    return lignes


def nettoyer_titre(titre: str) -> str:
    t = re.sub(r"\s+", " ", titre or "").strip()
    t = re.sub(r"^Offre d'emploi\s+", "", t, flags=re.IGNORECASE)
    return t


VILLES = {
    "tanger", "larache", "laarache", "tétouan", "tetouan", "chefchaouen", "ouezzane",
    "al hoceïma", "al hoceima", "m'diq", "fnideq", "tout le maroc", "télétravail",
    "teletravail", "travail à distance", "travail en remote", "casablanca", "rabat",
    "mohammedia", "meknès", "meknes", "nador", "sala al jadida", "dakar, sénégal",
    "kinshasa, rdc", "essaouira-marrakech-el jadida-agadir",
}


def entreprise_depuis_titre(titre: str, secours: str) -> str:
    """Entreprise fournie par la collecte, sinon dernier segment de l'intitulé de l'annonce."""
    fournie = (secours or "").strip()
    if _nom_plausible(fournie) and fournie.lower() not in VILLES:
        return fournie
    morceaux = [m.strip() for m in nettoyer_titre(titre).split(" - ") if m.strip()]
    if len(morceaux) >= 2:
        candidat = morceaux[-1]
        if _nom_plausible(candidat) and candidat.lower() not in VILLES and len(candidat) <= 80:
            return candidat
    return ""


def _nom_plausible(valeur: str) -> bool:
    if not valeur:
        return False
    parasite = ("Publiée", "poste(s)", "ReKrute.com", "J'aime", "Suivre l'entreprise", "Secteur")
    if any(p in valeur for p in parasite):
        return False
    return len(valeur) <= 90


def tronquer_titre(titre: str, entreprise: str) -> str:
    t = nettoyer_titre(titre)
    if entreprise and t.endswith(" - " + entreprise):
        t = t[: -len(" - " + entreprise)].strip()
    return t


def normaliser_province(valeur: str, ville: str) -> str:
    v = (valeur or "").strip()
    if v in PROVINCES:
        return v
    correspondances = {
        "tanger": "Tanger-Assilah",
        "asilah": "Tanger-Assilah",
        "fnideq": "M'diq-Fnideq",
        "m'diq": "M'diq-Fnideq",
        "tetouan": "Tétouan",
        "tétouan": "Tétouan",
        "chefchaouen": "Chefchaouen",
        "larache": "Larache",
        "hoceima": "Al Hoceïma",
        "al hoceima": "Al Hoceïma",
        "ouezzane": "Ouezzane",
        "ouazzane": "Ouezzane",
    }
    for cle, nom in correspondances.items():
        if cle in ville.lower() or cle in v.lower():
            return nom
    return v


def normaliser_source(valeur: str, url: str) -> str:
    v = (valeur or "").strip()
    if v:
        bas = v.lower()
        if "rekrute" in bas:
            return "ReKrute"
        if "emploi" in bas:
            return "Emploi.ma"
        return v
    bas = (url or "").lower()
    if "rekrute" in bas:
        return "ReKrute"
    if "emploi.ma" in bas:
        return "Emploi.ma"
    return "Autre"


def compter(valeurs: list[str]) -> list[dict[str, object]]:
    return [
        {"libelle": libelle, "nb": nb}
        for libelle, nb in Counter(v for v in valeurs if v).most_common()
    ]


def construire(entree: str, sortie: str) -> int:
    if not os.path.exists(entree):
        print(
            f"Fichier absent : {entree}\n"
            "Déposez la collecte offres_TTA_finales_extrait.csv dans data_raw/ puis relancez.",
            file=sys.stderr,
        )
        return 1

    lignes, format_lu = lire_lignes(entree)
    offres: list[dict[str, str]] = []
    vus: set[str] = set()

    for ligne in lignes:
        titre_brut = (ligne.get("titre") or "").strip()
        if not titre_brut:
            continue
        url = (ligne.get("url") or "").strip()
        cle = url or (ligne.get("offer_id") or titre_brut)
        if cle in vus:
            continue
        vus.add(cle)

        ville = re.sub(r"\s+", " ", (ligne.get("ville") or "").strip())
        entreprise = entreprise_depuis_titre(titre_brut, (ligne.get("entreprise") or "").strip())
        offres.append(
            {
                "id": (ligne.get("offer_id") or f"OFFRE_{len(offres) + 1:05d}").strip(),
                "titre": tronquer_titre(titre_brut, entreprise) or nettoyer_titre(titre_brut),
                "entreprise": entreprise,
                "ville": ville,
                "province": normaliser_province((ligne.get("province") or "").strip(), ville),
                "region": (ligne.get("region") or REGION).strip(),
                "source": normaliser_source((ligne.get("source") or "").strip(), url),
                "url": url,
            }
        )

    offres.sort(key=lambda o: o["id"])
    mtime = dt.date.fromtimestamp(os.path.getmtime(entree))

    donnees = {
        "meta": {
            "collecte_le": mtime.isoformat(),
            "sources": compter([o["source"] for o in offres]),
            "nb_offres": len(offres),
            "perimetre": f"Annonces localisées dans la région {REGION}, et annonces nationales dont la ville est renseignée.",
            "methode": "Extraction automatisée des annonces publiques de ReKrute.com et Emploi.ma, dédoublonnée par URL.",
            "limites": "Photographie à la date de collecte : une annonce peut être clôturée depuis. L'entreprise est déduite de l'intitulé de l'annonce. ATNM ne vérifie pas ces offres.",
            "format_source": format_lu,
            "fichier": os.path.basename(entree),
        },
        "agregats": {
            "par_source": compter([o["source"] for o in offres]),
            "par_ville": compter([o["ville"] for o in offres]),
            "par_province": compter([o["province"] for o in offres]),
        },
        "offres": offres,
    }

    os.makedirs(os.path.dirname(sortie), exist_ok=True)
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, indent=1)

    sources = ", ".join(f"{s['libelle']} : {s['nb']}" for s in donnees["agregats"]["par_source"])
    print(f"{len(offres)} offres écrites dans {os.path.relpath(sortie, RACINE)} ({sources})")
    return 0


def main() -> int:
    analyseur = argparse.ArgumentParser(description="Construit offres_marche.json depuis la collecte ReKrute / Emploi.ma.")
    analyseur.add_argument("--entree", default=ENTREE_DEFAUT)
    analyseur.add_argument("--sortie", default=SORTIE_DEFAUT)
    arguments = analyseur.parse_args()
    return construire(arguments.entree, arguments.sortie)


if __name__ == "__main__":
    raise SystemExit(main())
