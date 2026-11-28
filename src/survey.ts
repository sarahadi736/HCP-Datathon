/**
 * Enquête ATNM — collecte des compétences déclarées et analyse des écarts.
 *
 * Ce module ne produit aucune donnée statistique : il enregistre des réponses
 * volontaires, stockées localement dans le navigateur du répondant, et calcule
 * une couverture déclarée par compétence. Aucune réponse n'est envoyée à un
 * serveur : l'export CSV sert à agréger les réponses hors de l'application.
 */

import type { Dataset, Metier, Niveau } from "./data";

export const CLE_STOCKAGE = "atnm.enquete.v1";

export const STATUTS = [
  "En poste",
  "En recherche d'emploi",
  "En formation",
  "Indépendant / à mon compte",
] as const;

export type Statut = (typeof STATUTS)[number];

export const MAITRISES = [
  { niveau: 0, label: "Non acquis" },
  { niveau: 1, label: "Notions" },
  { niveau: 2, label: "Autonome" },
  { niveau: 3, label: "Expert" },
] as const;

export interface Reponse {
  id: string;
  cree_le: string;
  metier: string;
  province: string;
  niveau: Niveau;
  statut: Statut;
  experience: number;
  /** code compétence → niveau déclaré (0 à 3). Une compétence absente n'a pas été évaluée. */
  maitrise: Record<string, number>;
}

export interface EcartCompetence {
  code: string;
  nom: string;
  /** Couverture déclarée en % (maîtrise moyenne / 3). `null` si aucune évaluation. */
  couverture: number | null;
  /** Nombre de répondants ayant évalué cette compétence. */
  n: number;
}

export interface AnalyseMetier {
  metier: string;
  repondants: number;
  ecarts: EcartCompetence[];
}

/* ------------------------------------------------------------------ stockage */

export function chargerReponses(): Reponse[] {
  try {
    const brut = window.localStorage.getItem(CLE_STOCKAGE);
    if (!brut) return [];
    const parse = JSON.parse(brut) as unknown;
    return Array.isArray(parse) ? (parse as Reponse[]) : [];
  } catch {
    return [];
  }
}

export function sauverReponses(reponses: Reponse[]): void {
  try {
    window.localStorage.setItem(CLE_STOCKAGE, JSON.stringify(reponses));
  } catch {
    /* navigation privée ou quota atteint : la collecte reste en mémoire */
  }
}

export function nouvelIdentifiant(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ------------------------------------------------------------------ analyse */

export function analyserMetier(metier: Metier, reponses: Reponse[]): AnalyseMetier {
  const duMetier = reponses.filter((r) => r.metier === metier.code);

  const ecarts: EcartCompetence[] = metier.competences
    .map((c) => {
      const valeurs = duMetier
        .map((r) => r.maitrise[c.code])
        .filter((v): v is number => typeof v === "number" && v >= 0 && v <= 3);
      const somme = valeurs.reduce((a, b) => a + b, 0);
      const couverture = valeurs.length > 0 ? (somme / (valeurs.length * 3)) * 100 : null;
      return { code: c.code, nom: c.nom, couverture, n: valeurs.length };
    })
    .sort((a, b) => (a.couverture ?? 101) - (b.couverture ?? 101));

  return { metier: metier.code, repondants: duMetier.length, ecarts };
}

export function statsGlobales(reponses: Reponse[]): {
  total: number;
  metiers: number;
  provinces: number;
  competences: number;
} {
  const metiers = new Set(reponses.map((r) => r.metier));
  const provinces = new Set(reponses.map((r) => r.province));
  const competences = new Set(reponses.flatMap((r) => Object.keys(r.maitrise)));
  return {
    total: reponses.length,
    metiers: metiers.size,
    provinces: provinces.size,
    competences: competences.size,
  };
}

/* -------------------------------------------------------------------- export */

const echapper = (v: string | number): string => {
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Export au format long (une ligne par compétence évaluée), séparateur « ; ». */
export function exporterCsv(data: Dataset, reponses: Reponse[]): string {
  const nomMetier = (code: string) => data.metiers.find((m) => m.code === code)?.nom ?? code;
  const nomProvince = (code: string) => data.provinces.find((p) => p.code === code)?.nom ?? code;
  const nomCompetence = (code: string) =>
    data.competences.find((c) => c.code === code)?.nom ?? code;

  const lignes: string[] = [
    [
      "id",
      "date",
      "metier",
      "province",
      "niveau",
      "statut",
      "experience_annees",
      "competence",
      "maitrise_0_3",
      "maitrise_libelle",
    ].join(";"),
  ];

  for (const r of reponses) {
    const entrees = Object.entries(r.maitrise);
    if (entrees.length === 0) {
      lignes.push(
        [r.id, r.cree_le, nomMetier(r.metier), nomProvince(r.province), r.niveau, r.statut, r.experience, "", "", ""]
          .map(echapper)
          .join(";"),
      );
      continue;
    }
    for (const [code, niveau] of entrees) {
      const libelle = MAITRISES.find((m) => m.niveau === niveau)?.label ?? "";
      lignes.push(
        [
          r.id,
          r.cree_le,
          nomMetier(r.metier),
          nomProvince(r.province),
          r.niveau,
          r.statut,
          r.experience,
          nomCompetence(code),
          niveau,
          libelle,
        ]
          .map(echapper)
          .join(";"),
      );
    }
  }

  return lignes.join("\r\n");
}

export function telechargerCsv(nom: string, contenu: string): void {
  const blob = new Blob([`\uFEFF${contenu}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  URL.revokeObjectURL(url);
}
