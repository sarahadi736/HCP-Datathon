/** Types et accès aux données du prototype ATNM (sources officielles HCP). */
import { localeCourante, traduire } from "./i18n";

export type Niveau = "CAP" | "Technicien" | "Bac+3" | "Bac+5";
export type Annee = string;

export interface SourceItem {
  id: string;
  nom: string;
  institution: string;
  licence: string;
  millesime: string;
  granularite: string;
  usage: string;
  limites: string;
  url: string;
  fichier_local: string;
  octets: number;
  sha256: string;
  telecharge_le: string;
}

export type Serie = Record<Annee, number | null>;

export interface Province {
  code: string;
  nom: string;
  type: string;
  pole: string;
  population: number;
  menages: number | null;
  part_population: number;
  series: {
    chomage: Serie;
    activite: Serie;
    emploi: Serie;
    chomage_urbain: Serie;
    chomage_rural: Serie;
  };
  dernier: {
    annee: number;
    taux_chomage: number | null;
    taux_activite: number | null;
    taux_emploi: number | null;
  };
  evolution: {
    delta_chomage_pts: number | null;
    delta_activite_pts: number | null;
    delta_emploi_pts: number | null;
  };
  ecart_urbain_rural: { urbain: number | null; rural: number | null; ecart: number | null };
  rang_chomage?: number;
}

export interface Metier {
  code: string;
  nom: string;
  secteur: string;
  famille: string;
  niveau: Niveau;
  description: string;
  competences: { code: string; nom: string }[];
}

export interface Secteur {
  code: string;
  nom: string;
  couleur: string;
  description: string;
  nb_metiers: number;
  metiers: string[];
}

export interface Competence {
  code: string;
  nom: string;
  metiers: string[];
}

export interface Formation {
  code: string;
  organisme: string;
  type: string;
  province: string;
}

export interface Prevision {
  code: string;
  nom: string;
  indicateur: "chomage" | "emploi";
  indicateur_label: string;
  historique: { annee: number; valeur: number }[];
  prevision: { annee: number; yhat: number; lo: number; hi: number }[];
  metriques: { mae: number; rmse: number; mape: number; mae_naif: number; gain_vs_naif: number };
  tendance_annuelle: number;
  fiabilite: "élevée" | "moyenne" | "faible";
  n_observations: number;
}

export interface Dataset {
  meta: {
    titre: string;
    sous_titre: string;
    region: string;
    perimetre: string[];
    version: string;
    genere_le: string;
    annees: number[];
    annee_reference: number;
    population_region: number;
    avertissement: string;
    limites_principales: string[];
  };
  sources: SourceItem[];
  annees: number[];
  region: {
    series: { chomage: Serie; activite: Serie; emploi: Serie };
    dernier: { annee: number; taux_chomage: number | null; taux_activite: number | null; taux_emploi: number | null };
    evolution: { delta_chomage_pts: number | null };
    population: number;
  };
  provinces: Province[];
  previsions: Prevision[];
  metiers: Metier[];
  competences: Competence[];
  secteurs: Secteur[];
  formations: Formation[];
  qualite: {
    cellules_attendues: number;
    cellules_renseignees: number;
    completude: number;
    provinces_couvertes: number;
    annees_couvertes: number;
    sources_verifiees: number;
    controle_population: { somme_provinces: number; total_region: number; ecart: number; coherent: boolean };
    previsions_ajustees: number;
    mape_moyen: number;
  };
  kpi: { dimension: string; objectif: string; mesure: string; valeur: number; unite: string }[];
}

export const fr = {
  format: (value: number) => new Intl.NumberFormat(localeCourante(), { maximumFractionDigits: 0 }).format(value),
};
export const fr1 = {
  format: (value: number) =>
    new Intl.NumberFormat(localeCourante(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value),
};

export const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : fr.format(n);

export const fmt2 = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(n)
    ? "—"
    : new Intl.NumberFormat(localeCourante(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

export const fmt1 = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : fr1.format(n);

export const pct = (n: number | null | undefined, digits = 1): string =>
  n === null || n === undefined || Number.isNaN(n)
    ? "—"
    : `${new Intl.NumberFormat(localeCourante(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)} %`;

export const delta = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(n)
    ? "—"
    : `${n > 0 ? "+" : ""}${fr1.format(n)} ${traduire("pts")}`;

/** Niveau de tension sociale d'un taux de chômage (seuils de lecture, non officiels). */
export function chomageTone(taux: number | null | undefined): "critical" | "warn" | "ok" | "low" | "neutral" {
  if (taux === null || taux === undefined) return "neutral";
  if (taux >= 18) return "critical";
  if (taux >= 12) return "warn";
  if (taux >= 8) return "ok";
  return "low";
}

export const INDICATEURS = [
  { key: "chomage", label: "Taux de chômage", unite: "%", aide: "Part des chômeurs dans la population active" },
  { key: "activite", label: "Taux d'activité", unite: "%", aide: "Part des actifs dans la population de 15 ans et plus" },
  { key: "emploi", label: "Taux d'emploi", unite: "%", aide: "Part des personnes en emploi dans la population de 15 ans et plus" },
] as const;

export type IndicateurKey = (typeof INDICATEURS)[number]["key"];

/** Offres collectées par scraping sur les portails d'emploi (ReKrute, Emploi.ma). */
export interface OffreMarche {
  id: string;
  titre: string;
  entreprise: string;
  ville: string;
  province: string;
  region: string;
  source: string;
  url: string;
  date_publication?: string;
  premiere_vue?: string;
  derniere_vue?: string;
  nouvelle_collecte?: boolean;
  vue_derniere_collecte?: boolean;
  raison_archive?: "date_absente" | "source_indisponible" | "absente_collecte";
  origine?: "collecte" | "import";
}

export interface MetaOffresMarche {
  collecte_le: string;
  sources: Compteur[];
  nb_offres: number;
  nb_archivees?: number;
  perimetre: string;
  methode: string;
  limites: string;
  fichier?: string;
  nouvelles?: number;
  statuts_sources?: Record<string, string>;
}

export function estNouvelleOffre(offre: OffreMarche, collecteLe: string): boolean {
  // Fallback for datasets created before the per-offer collection marker existed.
  return offre.nouvelle_collecte ?? (offre.origine === "collecte" && offre.premiere_vue === collecteLe);
}

function datePublication(date: string | undefined): Date | null {
  if (!date) return null;
  const frDate = date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (frDate) {
    return new Date(Date.UTC(Number(frDate[3]), Number(frDate[2]) - 1, Number(frDate[1])));
  }
  const timestamp = Date.parse(date);
  return Number.isNaN(timestamp) ? null : new Date(timestamp);
}

function sourceAccessible(source: string, statuts: Record<string, string> | undefined): boolean {
  const statut = statuts?.[source];
  return statut === "OK" || statut?.startsWith("OK (") === true;
}

export function estOffreActive(offre: OffreMarche, meta: MetaOffresMarche): boolean {
  const publieeLe = datePublication(offre.date_publication);
  if (!publieeLe) return false;

  const now = new Date();
  const limite = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 30);
  if (publieeLe.getTime() < limite || !sourceAccessible(offre.source, meta.statuts_sources)) return false;

  const vueDansDerniereCollecte = offre.vue_derniere_collecte
    ?? offre.derniere_vue === meta.collecte_le;
  return vueDansDerniereCollecte;
}

export interface OffresMarche {
  meta: MetaOffresMarche;
  agregats: {
    par_source: Compteur[];
    par_ville: Compteur[];
    par_province: Compteur[];
  };
  offres: OffreMarche[];
  offres_archivees?: OffreMarche[];
}

export function offresActives(donnees: OffresMarche): OffreMarche[] {
  return donnees.offres.filter((offre) => estOffreActive(offre, donnees.meta));
}

export function offresArchivees(donnees: OffresMarche): OffreMarche[] {
  const archivees = donnees.offres_archivees ?? [];
  const idsArchivees = new Set(archivees.map((offre) => offre.id));
  const anciennes = donnees.offres.filter(
    (offre) => !idsArchivees.has(offre.id) && !estOffreActive(offre, donnees.meta),
  );
  return [...archivees, ...anciennes];
}

export interface Compteur {
  libelle: string;
  nb: number;
}

/** Renvoie null si le fichier n'a pas encore été produit par le pipeline. */
export async function loadOffresMarche(): Promise<OffresMarche | null> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/offres_marche.json`, { cache: "no-cache" });
  if (!res.ok) return null;
  return (await res.json()) as OffresMarche;
}

export async function loadData(): Promise<{ data: Dataset; geo: GeoJSON.FeatureCollection }> {
  const [dataRes, geoRes] = await Promise.all([
    fetch(`${import.meta.env.BASE_URL}data/dataset.json`),
    fetch(`${import.meta.env.BASE_URL}data/provinces.geojson`),
  ]);
  if (!dataRes.ok) throw new Error(`dataset.json introuvable (${dataRes.status})`);
  if (!geoRes.ok) throw new Error(`provinces.geojson introuvable (${geoRes.status})`);
  return { data: (await dataRes.json()) as Dataset, geo: (await geoRes.json()) as GeoJSON.FeatureCollection };
}
