import datetime as dt
import unittest

from pipeline.collecte_offres import (
    classer_offres,
    collecte_reussie,
    date_publication_parsee,
    fusionner_offres,
)


class FusionnerOffresTests(unittest.TestCase):
    def test_nouvelles_offres_sont_marquees_seulement_pour_la_derniere_collecte(self) -> None:
        store = {
            "rekrute:100": {
                "id": "RK_100",
                "url": "https://www.rekrute.com/offres-emploi-job-100.html",
                "titre": "Offre connue",
                "entreprise": "Entreprise",
                "ville": "Tanger",
                "province": "Tanger-Assilah",
                "region": "Tanger-Tétouan-Al Hoceïma",
                "date_publication": "01/12/2026",
                "origine": "collecte",
                "nouvelle_collecte": True,
            },
        }
        offre_connue = {
            "id": "RK_100",
            "url": "https://www.rekrute.com/offres-emploi-job-100.html",
            "titre": "Offre connue",
            "entreprise": "Entreprise",
            "ville": "Tanger",
            "province": "Tanger-Assilah",
            "region": "Tanger-Tétouan-Al Hoceïma",
            "date_publication": "01/12/2026",
        }
        nouvelle = {
            **offre_connue,
            "id": "RK_101",
            "url": "https://www.rekrute.com/offres-emploi-job-101.html",
            "titre": "Nouvelle offre",
        }

        self.assertEqual(fusionner_offres(store, [offre_connue, nouvelle], "2026-12-02"), 1)
        self.assertFalse(store["rekrute:100"]["nouvelle_collecte"])
        self.assertTrue(store["rekrute:101"]["nouvelle_collecte"])

        self.assertEqual(fusionner_offres(store, [offre_connue], "2026-12-03"), 0)
        self.assertFalse(store["rekrute:100"]["nouvelle_collecte"])
        self.assertFalse(store["rekrute:101"]["nouvelle_collecte"])


class CollecteReussieTests(unittest.TestCase):
    def test_partial_source_success_counts_as_success(self) -> None:
        self.assertTrue(collecte_reussie({
            "ReKrute": "OK",
            "Emploi.ma": "collecte automatique bloquée (HTTP 403)",
        }))

    def test_all_failed_sources_do_not_count_as_success(self) -> None:
        self.assertFalse(collecte_reussie({
            "ReKrute": "HTTP 503 (page 1)",
            "Emploi.ma": "collecte automatique bloquée (HTTP 403)",
        }))


class ClasserOffresTests(unittest.TestCase):
    def test_expired_offers_are_deleted_and_unverified_ones_archived(self) -> None:
        store = {
            "active": {
                "id": "active",
                "source": "ReKrute",
                "date_publication": "30/11/2026",
                "vue_derniere_collecte": True,
            },
            "cutoff-date": {
                "id": "cutoff-date",
                "source": "ReKrute",
                "date_publication": "02/11/2026",
                "vue_derniere_collecte": True,
            },
            "missing-date": {
                "id": "missing-date",
                "source": "ReKrute",
                "date_publication": "",
                "vue_derniere_collecte": True,
            },
            "blocked-source": {
                "id": "blocked-source",
                "source": "Emploi.ma",
                "date_publication": "30/11/2026",
                "vue_derniere_collecte": False,
            },
            "not-seen": {
                "id": "not-seen",
                "source": "ReKrute",
                "date_publication": "30/11/2026",
                "vue_derniere_collecte": False,
            },
            "expired": {
                "id": "expired",
                "source": "ReKrute",
                "date_publication": "01/10/2026",
                "vue_derniere_collecte": True,
            },
        }

        active, archived, deleted = classer_offres(
            store,
            dt.date(2026, 12, 2),
            {"ReKrute": "OK", "Emploi.ma": "collecte automatique bloquée (HTTP 403)"},
        )

        self.assertEqual({offer["id"] for offer in active}, {"active", "cutoff-date"})
        self.assertEqual({offer["raison_archive"] for offer in archived}, {
            "date_absente",
            "source_indisponible",
            "absente_collecte",
        })
        self.assertEqual(deleted, 1)
        self.assertNotIn("expired", store)

    def test_publication_date_parses_supported_formats(self) -> None:
        self.assertEqual(date_publication_parsee("30/11/2026"), dt.date(2026, 11, 30))
        self.assertEqual(date_publication_parsee("2026-11-30T08:30:00Z"), dt.date(2026, 11, 30))
        self.assertIsNone(date_publication_parsee(""))
        self.assertIsNone(date_publication_parsee("date inconnue"))


if __name__ == "__main__":
    unittest.main()
