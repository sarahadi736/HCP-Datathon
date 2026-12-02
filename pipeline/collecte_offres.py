#!/usr/bin/env python3
"""Collecte automatique des offres ReKrute / Emploi.ma et fusion dans le jeu de données.

Ce script est prévu pour tourner à intervalle régulier (cron, planificateur CI).
Il remplace l'import manuel : il conserve les offres déjà connues, ajoute les nouvelles,
met à jour la date de dernière vue et régénère public/data/offres_marche.json.

    python3 pipeline/collecte_offres.py            # collecte + fusion
    python3 pipeline/collecte_offres.py --pages 3  # limite le nombre de pages ReKrute
    python3 pipeline/collecte_offres.py --dry-run  # n'écrit rien

Sources :
- ReKrute.com : pages de résultats publiques (HTML), filtrées sur les villes de la région.
- Emploi.ma  : protection Cloudflare (HTTP 403) sur les requêtes serveur ; la collecte
  automatique est donc désactivée et les offres déjà importées sont conservées.
  Un accès partenaire (flux/API) reste la seule voie fiable pour ce site.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import html
import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STORE = os.path.join(RACINE, "data_raw", "offres_store.json")
SORTIE = os.path.join(RACINE, "public", "data", "offres_marche.json")
REGION = "Tanger-Tétouan-Al Hoceïma"
DUREE_VALIDITE_JOURS = 30

# Villes de la région -> province
PROVINCES = {
    "tanger": "Tanger-Assilah",
    "asilah": "Tanger-Assilah",
    "assilah": "Tanger-Assilah",
    "gzennaya": "Tanger-Assilah",
    "fahs-anjra": "Fahs-Anjra",
    "mdik": "M'diq-Fnideq",
    "fnideq": "M'diq-Fnideq",
    "tetouan": "Tétouan",
    "martil": "Tétouan",
    "mdiq": "M'diq-Fnideq",
    "chefchaouen": "Chefchaouen",
    "larache": "Larache",
    "ksar el kebir": "Larache",
    "al hoceima": "Al Hoceïma",
    "hoceima": "Al Hoceïma",
    "imzouren": "Al Hoceïma",
    "ouezzane": "Ouezzane",
}

ENTETE = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.7",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Referer": "https://www.rekrute.com/offres.html",
}


def extraire_offres_flux(contenu: str, contenu_type: str, source: str) -> list[dict[str, object]]:
    contenu = contenu.strip()
    if not contenu:
        return []

    lignes: list[dict[str, object]] = []
    if contenu.lstrip().startswith("[") or contenu.lstrip().startswith("{"):
        try:
            brut = json.loads(contenu)
            lignes = brut if isinstance(brut, list) else brut.get("offres", brut.get("items", []))
        except json.JSONDecodeError:
            lignes = []
    elif "xml" in contenu_type.lower() or contenu.lstrip().startswith("<?xml") or contenu.lstrip().startswith("<"):
        racine = ET.fromstring(contenu)
        for element in racine.iter():
            if element.tag.rsplit("}", 1)[-1] not in ("item", "entry"):
                continue
            champs = {n.rsplit("}", 1)[-1]: (e.text or "").strip() for n, e in
                      ((c.tag, c) for c in element)}
            lignes.append({
                "id": champs.get("id") or champs.get("guid") or "",
                "titre": champs.get("title") or champs.get("titre") or "",
                "entreprise": champs.get("company") or champs.get("entreprise") or "",
                "ville": champs.get("location") or champs.get("ville") or "",
                "province": champs.get("province") or "",
                "url": champs.get("link") or champs.get("url") or "",
                "date_publication": champs.get("pubDate") or champs.get("published") or "",
            })
    elif "csv" in contenu_type.lower() or "," in contenu[:500]:
        lecteur = csv.DictReader(io.StringIO(contenu))
        lignes = [dict(ligne) for ligne in lecteur]

    offres: list[dict[str, object]] = []
    vus: set[str] = set()
    for ligne in lignes:
        if not isinstance(ligne, dict):
            continue
        titre = str(ligne.get("titre") or ligne.get("title") or "").strip()
        ville = str(ligne.get("ville") or ligne.get("location") or ligne.get("city") or "").strip()
        url = str(ligne.get("url") or ligne.get("link") or "").strip()
        identifiant = str(ligne.get("offer_id") or ligne.get("id") or ligne.get("guid") or "").strip()
        cle = url or identifiant or f"{titre}-{ville}"
        if not titre or cle in vus:
            continue
        vus.add(cle)
        province = str(ligne.get("province") or "").strip() or province_de(ville)
        offres.append({
            "id": identifiant or f"{source.upper()}_{len(offres) + 1:05d}",
            "titre": titre,
            "entreprise": str(ligne.get("entreprise") or ligne.get("company") or "").strip(),
            "ville": ville,
            "province": province,
            "region": REGION if province else "",
            "source": source,
            "url": url,
            "date_publication": str(
                ligne.get("date_publication") or ligne.get("published") or ligne.get("pubDate") or ""
            ).strip(),
        })
    return offres


def sans_accents(texte: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", texte.lower()) if unicodedata.category(c) != "Mn"
    )


def province_de(ville: str) -> str:
    v = sans_accents(ville).strip()
    for cle, province in PROVINCES.items():
        if cle in v:
            return province
    return ""


def telecharger(url: str, essais: int = 2) -> tuple[str, int]:
    dernier = 0
    for tentative in range(essais):
        try:
            requete = urllib.request.Request(url, headers=ENTETE)
            with urllib.request.urlopen(requete, timeout=25) as reponse:
                return reponse.read().decode("utf-8", errors="replace"), reponse.status
        except urllib.error.HTTPError as e:
            dernier = e.code
        except (urllib.error.URLError, TimeoutError, OSError):
            dernier = 0
        time.sleep(1.5 * (tentative + 1))
    return "", dernier


def extraire_offres(rekrute_html: str) -> list[dict[str, object]]:
    offres: list[dict[str, object]] = []
    for bloc in re.findall(r'<li class="post-id".*?</li>', rekrute_html, re.S):
        lien = re.search(r"class=.titreJob. href=\"([^\"]+)\">\s*(.*?)\s*</a>", bloc, re.S)
        if not lien:
            continue
        chemin, libelle = lien.group(1), html.unescape(re.sub(r"\s+", " ", lien.group(2))).strip()

        morceaux = libelle.split("|")
        poste = morceaux[0].strip()
        ville = ""
        if len(morceaux) > 1:
            ville = re.sub(r"\(.*?\)", "", morceaux[1]).strip()

        url = "https://www.rekrute.com" + chemin if chemin.startswith("/") else chemin
        identifiant = re.search(r"-(\d+)\.html", chemin)
        if not identifiant:
            continue

        # Entreprise : segment du slug après « recrutement- », avant la ville et l'identifiant.
        slug = chemin.rsplit("/", 1)[-1].replace(".html", "")
        slug = slug.split("#")[0]
        entreprise = ""
        marqueur = "-recrutement-"
        if marqueur in slug:
            reste = slug.split(marqueur, 1)[1]
            reste = re.sub(r"-\d+$", "", reste)
            ville_slug = sans_accents(ville).replace(" ", "-").replace("'", "-")
            for suffixe in (f"-{ville_slug}", "-maroc"):
                if ville_slug and reste.endswith(suffixe):
                    reste = reste[: -len(suffixe)]
                    break
            entreprise = reste.replace("-", " ").strip().title()

        date_publication = ""
        date = re.search(r"Publication\s*:\s*du\s*<span>([\d/]+)</span>", bloc, re.S)
        if date:
            date_publication = date.group(1)

        offres.append(
            {
                "id": "RK_" + identifiant.group(1),
                "titre": poste,
                "entreprise": "" if entreprise.lower() == "confidentiel" else entreprise,
                "ville": ville,
                "province": province_de(ville),
                "region": REGION if province_de(ville) else "",
                "source": "ReKrute",
                "url": url,
                "date_publication": date_publication,
            }
        )
    return offres


def collecter(pages: int) -> tuple[list[dict[str, object]], dict[str, str]]:
    statuts: dict[str, str] = {}
    trouvees: list[dict[str, object]] = []

    # ReKrute : les résultats sont classés du plus récent au plus ancien.
    for page in range(pages):
        url = f"https://www.rekrute.com/offres.html?p={page}&s=1&o=1"
        contenu, statut = telecharger(url)
        if statut != 200 or not contenu:
            statuts["ReKrute"] = f"HTTP {statut or 'injoignable'} (page {page + 1})"
            break
        statuts["ReKrute"] = "OK"
        lot = extraire_offres(contenu)
        if not lot:
            break
        trouvees.extend(lot)
        time.sleep(1.2)

    # Emploi.ma : flux partenaire/API/CSV ou flux XML fourni par l'établissement.
    emploi_url = os.getenv("EMPLOI_MA_FEED_URL", "").strip()
    if emploi_url:
        contenu, statut = telecharger(emploi_url)
        if statut == 200 and contenu:
            try:
                offres_emploi = extraire_offres_flux(contenu, "", "Emploi.ma")
                trouvees.extend(offres_emploi)
                statuts["Emploi.ma"] = f"OK ({len(offres_emploi)} offres)"
            except (ET.ParseError, json.JSONDecodeError, csv.Error) as erreur:
                statuts["Emploi.ma"] = f"flux invalide : {erreur}"
        else:
            statuts["Emploi.ma"] = f"flux inaccessible (HTTP {statut or 'injoignable'})"
    else:
        # Sans accès partenaire, la collecte serveur reste bloquée par la protection du site.
        contenu, statut = telecharger("https://www.emploi.ma/recherche-jobs-maroc")
        if statut == 200 and "Just a moment" not in contenu:
            statuts["Emploi.ma"] = "Configuration partenaire requise : aucun flux fourni"
        else:
            statuts["Emploi.ma"] = f"collecte automatique bloquée (HTTP {statut or 'injoignable'})"

    return trouvees, statuts


def cle_offre(offre: dict[str, object]) -> str:
    """Identité stable : numéro ReKrute quand il existe, sinon URL, sinon identifiant."""
    url = str(offre.get("url") or "")
    if "rekrute.com" in url:
        numero = re.search(r"-(\d+)\.html", url)
        if numero:
            return "rekrute:" + numero.group(1)
    return url or str(offre.get("id"))


def charger_store() -> dict[str, dict[str, object]]:
    if os.path.exists(STORE):
        with open(STORE, encoding="utf-8") as f:
            donnees = json.load(f)
        return {cle_offre(o): o for o in donnees.get("offres", [])}
    # Amorçage : reprendre le dernier jeu publié (import manuel inclus).
    if os.path.exists(SORTIE):
        with open(SORTIE, encoding="utf-8") as f:
            donnees = json.load(f)
        return {cle_offre(o): {**o, "origine": o.get("origine") or "import"} for o in donnees.get("offres", [])}
    return {}


def compter(valeurs: list[str]) -> list[dict[str, object]]:
    compte: dict[str, int] = {}
    for v in valeurs:
        if v:
            compte[v] = compte.get(v, 0) + 1
    return [{"libelle": k, "nb": v} for k, v in sorted(compte.items(), key=lambda kv: (-kv[1], kv[0]))]


def collecte_reussie(statuts: dict[str, str]) -> bool:
    return any(statut == "OK" or statut.startswith("OK (") for statut in statuts.values())


def date_publication_parsee(valeur: object) -> dt.date | None:
    texte = str(valeur or "").strip()
    if not texte:
        return None

    for format_date in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(texte[:10], format_date).date()
        except ValueError:
            pass

    try:
        return dt.datetime.fromisoformat(texte.replace("Z", "+00:00")).date()
    except ValueError:
        pass

    try:
        date_email = parsedate_to_datetime(texte)
        return date_email.date() if date_email else None
    except (TypeError, ValueError, OverflowError):
        return None


def fusionner_offres(
    store: dict[str, dict[str, object]],
    regionales: list[dict[str, object]],
    aujourdhui: str,
) -> int:
    for offre_connue in store.values():
        offre_connue["nouvelle_collecte"] = False
        offre_connue["vue_derniere_collecte"] = False

    nouvelles = 0
    for offre in regionales:
        cle = cle_offre(offre)
        if cle in store:
            store[cle]["derniere_vue"] = aujourdhui
            store[cle]["nouvelle_collecte"] = False
            store[cle]["vue_derniere_collecte"] = True
            store[cle].setdefault("premiere_vue", aujourdhui)
            # une fiche déjà connue garde ses libellés ; on complète seulement les champs vides
            for champ in ("titre", "entreprise", "ville", "province", "region", "date_publication"):
                if offre.get(champ) and not store[cle].get(champ):
                    store[cle][champ] = offre[champ]
        else:
            store[cle] = {
                **offre,
                "premiere_vue": aujourdhui,
                "derniere_vue": aujourdhui,
                "origine": "collecte",
                "nouvelle_collecte": True,
                "vue_derniere_collecte": True,
            }
            nouvelles += 1
    return nouvelles


def classer_offres(
    store: dict[str, dict[str, object]],
    aujourd_hui: dt.date,
    statuts: dict[str, str],
) -> tuple[list[dict[str, object]], list[dict[str, object]], int]:
    date_limite = aujourd_hui - dt.timedelta(days=DUREE_VALIDITE_JOURS)
    sources_accessibles = {
        source
        for source, statut in statuts.items()
        if statut == "OK" or statut.startswith("OK (")
    }
    actives: list[dict[str, object]] = []
    archivees: list[dict[str, object]] = []
    supprimees = 0

    for cle, offre in list(store.items()):
        date_publication = date_publication_parsee(offre.get("date_publication"))
        if date_publication and date_publication < date_limite:
            del store[cle]
            supprimees += 1
            continue

        source_accessible = str(offre.get("source") or "") in sources_accessibles
        if not date_publication:
            raison = "date_absente"
        elif not source_accessible:
            raison = "source_indisponible"
        elif offre.get("vue_derniere_collecte") is not True:
            raison = "absente_collecte"
        else:
            actives.append(offre)
            continue

        archivees.append({**offre, "raison_archive": raison})

    return actives, archivees, supprimees


def main() -> int:
    analyseur = argparse.ArgumentParser(description="Collecte et fusion des offres ReKrute / Emploi.ma.")
    analyseur.add_argument("--pages", type=int, default=20, help="pages de résultats ReKrute à parcourir")
    analyseur.add_argument("--dry-run", action="store_true")
    arguments = analyseur.parse_args()

    aujourdhui = dt.date.today().isoformat()
    store = charger_store()
    avant = len(store)

    trouvees, statuts = collecter(max(1, arguments.pages))
    regionales = [o for o in trouvees if o["province"]]
    if not collecte_reussie(statuts):
        print("Aucune source n'a pu être collectée ; les données existantes sont conservées.")
        return 1

    fusionner_offres(store, regionales, aujourdhui)
    offres, archives, supprimees = classer_offres(store, dt.date.fromisoformat(aujourdhui), statuts)
    offres.sort(key=lambda o: (o.get("date_publication") or "", o["id"]), reverse=True)
    offres.sort(key=lambda o: 0 if o.get("province") else 1)
    archives.sort(key=lambda o: (o.get("date_publication") or "", o["id"]), reverse=True)
    nouvelles = sum(1 for offre in offres if offre.get("nouvelle_collecte") is True)

    donnees = {
        "meta": {
            "collecte_le": aujourdhui,
            "sources": compter([o["source"] for o in offres]),
            "nb_offres": len(offres),
            "nb_archivees": len(archives),
            "perimetre": f"Annonces localisées dans la région {REGION}, et annonces nationales déjà importées.",
            "methode": "Collecte automatique des annonces publiques ReKrute.com, fusionnées avec l'import Emploi.ma.",
            "limites": "Les annonces datées de plus de 30 jours sont supprimées. Les annonces sans date ou non vérifiées sont archivées et exclues du total actif.",
            "statuts_sources": statuts,
            "nouvelles": nouvelles,
        },
        "agregats": {
            "par_source": compter([o["source"] for o in offres]),
            "par_ville": compter([o["ville"] for o in offres]),
            "par_province": compter([o["province"] for o in offres]),
        },
        "offres": offres,
        "offres_archivees": archives,
    }

    print(
        f"{len(regionales)} offres régionales lues, {nouvelles} nouvelles, "
        f"{len(offres)} actives, {len(archives)} archivées, {supprimees} supprimées (>30 jours)"
    )
    for source, statut in statuts.items():
        print(f"  {source} : {statut}")

    if arguments.dry_run:
        print("dry-run : rien n'a été écrit")
        return 0

    os.makedirs(os.path.dirname(STORE), exist_ok=True)
    with open(STORE, "w", encoding="utf-8") as f:
        json.dump({"maj_le": aujourdhui, "offres": offres}, f, ensure_ascii=False, indent=1)
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, indent=1)
    print(f"écrit {os.path.relpath(SORTIE, RACINE)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
