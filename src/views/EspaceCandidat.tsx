import { useEffect, useMemo, useState } from "react";
import {
  api,
  ErreurApi,
  type CandidatureEnvoyee,
  type Contact,
  type Experience,
  type Langue,
  type Offre,
} from "../api";
import {
  estNouvelleOffre,
  offresActives,
  type Dataset,
  type OffreMarche,
  type OffresMarche,
} from "../data";
import { useSession } from "../session";
import { Badge, Card, Empty, StatCard } from "../components/ui";
import { Avatar, Icon } from "../components/Icons";
import { SelecteurGeographique } from "../components/SelecteurGeographique";
import SecuriteCompte from "../components/SecuriteCompte";
import { Localiser, localeCourante, traduire } from "../i18n";

const NIVEAUX_ETUDES = [
  "Sans diplôme",
  "Primaire",
  "Collège",
  "Lycée",
  "CAP / Qualification professionnelle",
  "Technicien spécialisé (Bac+2)",
  "Licence (Bac+3)",
  "Master (Bac+5)",
  "Doctorat",
];

const DISPONIBILITES = ["Immédiate", "Sous 1 mois", "Sous 3 mois", "Non disponible actuellement"];
const TYPES_EMPLOI = ["CDI", "CDD", "Stage", "Alternance", "Freelance"];
const NIVEAUX_LANGUE = ["Débutant", "Intermédiaire", "Courant", "Langue maternelle"];
const LANGUES_COURANTES = ["Arabe", "Français", "Anglais", "Espagnol", "Amazigh", "Allemand"];

const STATUTS: Record<string, { label: string; tone: "critical" | "warn" | "ok" | "low" | "neutral" }> = {
  recue: { label: "Reçue", tone: "neutral" },
  etudiee: { label: "Étudiée", tone: "low" },
  entretien: { label: "Entretien", tone: "warn" },
  acceptee: { label: "Acceptée", tone: "ok" },
  refusee: { label: "Refusée", tone: "critical" },
};

const normaliser = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const MOTS_COURANTS = new Set([
  "avec", "dans", "pour", "sur", "les", "des", "une", "aux", "est", "etre", "être",
  "par", "plus", "moins", "poste", "offre", "emploi", "recherche", "cherche", "profil",
  "experience", "expérience", "competence", "compétence", "niveau", "travail",
]);

function scoreOffreMarche(offre: OffreMarche, motsProfil: string[], lieu: string) {
  const titre = normaliser(offre.titre).replace(/[^a-z0-9]+/g, " ");
  const motsTitre = new Set(titre.split(" ").filter(Boolean));
  const motsCorrespondants = motsProfil.filter((mot) => motsTitre.has(mot));
  if (motsCorrespondants.length === 0) return 0;

  const lieuCorrespond = lieu && normaliser(`${offre.ville} ${offre.province}`).includes(lieu);
  return motsCorrespondants.length + (lieuCorrespond ? 0.5 : 0);
}

interface Brouillon {
  prenom: string;
  nom: string;
  telephone: string;
  ville: string;
  province: string;
  situationProfessionnelle: string;
  categorie: string;
  niveauEtudes: string;
  diplome: string;
  specialite: string;
  anneesExperience: number;
  experiences: Experience[];
  competences: string[];
  langues: Langue[];
  typesEmploi: string[];
  secteurs: string[];
  preferencesProfessionnelles: string;
  disponibilite: string;
  partage: { profil: boolean; email: boolean; telephone: boolean; photo: boolean };
}

const VIDE: Brouillon = {
  prenom: "",
  nom: "",
  telephone: "",
  ville: "",
  province: "",
  situationProfessionnelle: "",
  categorie: "",
  niveauEtudes: "",
  diplome: "",
  specialite: "",
  anneesExperience: 0,
  experiences: [],
  competences: [],
  langues: [],
  typesEmploi: [],
  secteurs: [],
  preferencesProfessionnelles: "",
  disponibilite: "",
  partage: { profil: false, email: false, telephone: false, photo: false },
};

export default function EspaceCandidat({
  data,
  offresMarche,
  section,
  onSection,
  onAllerOffres,
  onAllerTerritoires,
}: {
  data: Dataset;
  offresMarche: OffresMarche | null;
  section: string;
  onSection: (cle: string) => void;
  onAllerOffres: () => void;
  onAllerTerritoires: () => void;
}) {
  const { session, rafraichir } = useSession();
  const profil = session?.profil ?? null;

  const [brouillon, setBrouillon] = useState<Brouillon>(VIDE);
  const [competenceSaisie, setCompetenceSaisie] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistrement, setEnregistrement] = useState(false);

  const [candidatures, setCandidatures] = useState<CandidatureEnvoyee[]>([]);
  const [offresOuvertes, setOffresOuvertes] = useState<Offre[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [suppression, setSuppression] = useState("");
  const [cvEnvoi, setCvEnvoi] = useState(false);
  const [photoEnvoi, setPhotoEnvoi] = useState(false);

  useEffect(() => {
    if (!profil) return;
    setBrouillon({
      prenom: profil.prenom,
      nom: profil.nom,
      telephone: profil.telephone ?? "",
      ville: profil.ville,
      province: profil.province,
      situationProfessionnelle: profil.situationProfessionnelle,
      categorie: profil.categorie,
      niveauEtudes: profil.niveauEtudes,
      diplome: profil.diplome,
      specialite: profil.specialite,
      anneesExperience: profil.anneesExperience,
      experiences: profil.experiences ?? [],
      competences: profil.competences ?? [],
      langues: profil.langues ?? [],
      typesEmploi: profil.typesEmploi ?? [],
      secteurs: profil.secteurs ?? [],
      preferencesProfessionnelles: profil.preferencesProfessionnelles,
      disponibilite: profil.disponibilite,
      partage: profil.partage,
    });
  }, [profil?.majLe, profil]);

  useEffect(() => {
    void api.mesCandidatures().then((r) => setCandidatures(r.candidatures)).catch(() => undefined);
    void api.mesContacts().then((r) => setContacts(r.contacts)).catch(() => undefined);
    void api.offres({}).then((r) => setOffresOuvertes(r.offres)).catch(() => undefined);
  }, []);

  const familles = useMemo(
    () => [...new Set(data.metiers.map((m) => m.famille))].sort(),
    [data.metiers],
  );
  const toutesCompetences = useMemo(
    () => [...new Set(data.competences.map((c) => c.nom))].sort((a, b) => a.localeCompare(b, "fr")),
    [data.competences],
  );
  const completude = useMemo(() => {
    const champs = [
      brouillon.prenom,
      brouillon.nom,
      brouillon.telephone,
      brouillon.ville,
      brouillon.categorie,
      brouillon.niveauEtudes,
      brouillon.specialite,
      brouillon.disponibilite,
    ];
    const remplis = champs.filter((c) => c && c.trim()).length;
    const plus = brouillon.competences.length > 0 ? 1 : 0;
    const plusExp = brouillon.experiences.length > 0 ? 1 : 0;
    return Math.round(((remplis + plus + plusExp) / (champs.length + 2)) * 100);
  }, [brouillon]);

  const recommandations = useMemo(() => {
    const miennes = new Set(brouillon.competences.map(normaliser));
    return data.metiers
      .map((m) => {
        const possedes = m.competences.filter((c) => miennes.has(normaliser(c.nom))).length;
        return { metier: m, possedes, total: m.competences.length, score: possedes / Math.max(1, m.competences.length) };
      })
      .filter((r) => r.possedes > 0)
      .sort((a, b) => b.score - a.score || b.possedes - a.possedes)
      .slice(0, 6);
  }, [brouillon.competences, data.metiers]);

  const offresMarcheRecommandees = useMemo(() => {
    const textesProfil = [
      brouillon.specialite,
      brouillon.categorie,
      brouillon.preferencesProfessionnelles,
      ...brouillon.competences,
      ...brouillon.experiences.map((experience) => experience.poste),
      ...brouillon.secteurs.map(
        (code) => data.secteurs.find((secteur) => secteur.code === code)?.nom ?? "",
      ),
    ];
    const motsProfil = [...new Set(
      textesProfil
        .flatMap((texte) => normaliser(texte).replace(/[^a-z0-9]+/g, " ").split(" "))
        .filter((mot) => mot.length >= 3 && !MOTS_COURANTS.has(mot)),
    )];
    const lieu = normaliser(`${brouillon.ville} ${brouillon.province}`);

    return (offresMarche ? offresActives(offresMarche) : [])
      .map((offre) => ({ offre, score: scoreOffreMarche(offre, motsProfil, lieu) }))
      .filter((resultat) => resultat.score > 0)
      .sort((a, b) => b.score - a.score || a.offre.titre.localeCompare(b.offre.titre, "fr"))
      .slice(0, 5)
      .map(({ offre }) => offre);
  }, [brouillon, data.secteurs, offresMarche]);

  function modifier<K extends keyof Brouillon>(cle: K, valeur: Brouillon[K]) {
    setBrouillon((b) => ({ ...b, [cle]: valeur }));
    setMessage(null);
  }

  function basculerListe(cle: "typesEmploi" | "secteurs" | "competences", valeur: string) {
    setBrouillon((b) => {
      const liste = b[cle];
      return { ...b, [cle]: liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur] };
    });
    setMessage(null);
  }

  async function enregistrer() {
    setEnregistrement(true);
    setErreur(null);
    try {
      await api.majProfil({ ...brouillon, anneesExperience: Number(brouillon.anneesExperience) });
      await rafraichir();
      setMessage("Profil enregistré.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Enregistrement impossible.");
    } finally {
      setEnregistrement(false);
    }
  }

  async function deposerCv(fichier: File | null) {
    if (!fichier) return;
    setCvEnvoi(true);
    setErreur(null);
    try {
      await api.envoyerCv(fichier);
      await rafraichir();
      setMessage("CV enregistré.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Envoi du CV impossible.");
    } finally {
      setCvEnvoi(false);
    }
  }

  async function retirerCv() {
    setCvEnvoi(true);
    try {
      await api.supprimerCv();
      await rafraichir();
      setMessage("CV supprimé.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Suppression impossible.");
    } finally {
      setCvEnvoi(false);
    }
  }

  async function deposerPhoto(fichier: File | null) {
    if (!fichier) return;
    setPhotoEnvoi(true);
    setErreur(null);
    try {
      await api.envoyerPhotoCandidat(fichier);
      await rafraichir();
      setMessage("Photo de profil enregistrée.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Envoi de la photo impossible.");
    } finally {
      setPhotoEnvoi(false);
    }
  }

  async function retirerPhoto() {
    setPhotoEnvoi(true);
    setErreur(null);
    try {
      await api.supprimerPhotoCandidat();
      await rafraichir();
      setMessage("Photo de profil supprimée.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Suppression de la photo impossible.");
    } finally {
      setPhotoEnvoi(false);
    }
  }

  async function supprimerCompte() {
    if (suppression !== traduire("SUPPRIMER")) return;
    try {
      await api.supprimerCompte();
      await rafraichir();
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Suppression impossible.");
    }
  }

  return (
    <Localiser>
    <div className="view">
      <div className="space-greeting">
        <Avatar
          nom={`${profil?.prenom ?? ""} ${profil?.nom ?? ""}`.trim() || "Candidat"}
          size={54}
          image={profil?.photo ? "/api/candidat/photo" : undefined}
        />
        <div>
          <h1>
            {traduire("Bonjour")} {profil?.prenom || traduire("à vous")} <span aria-hidden="true">👋</span>
          </h1>
          <p>Voici un aperçu de votre espace</p>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => onSection("profil")}>
          <Icon name="user" size={15} /> Mon profil
        </button>
      </div>

      {message && <p className="small" role="status">{message}</p>}
      {erreur && <p className="small error-text" role="alert">{erreur}</p>}

      {section === "tableau" && (
        <div className="stack">
          <div className="grid grid-4">
            <StatCard
              label="Offres disponibles"
              value={`${offresOuvertes.length}`}
              icone="briefcase"
              ton="bleu"
              foot="Publiées par les entreprises vérifiées"
              onClick={onAllerOffres}
            />
            <StatCard
              label="Candidatures"
              value={`${candidatures.length}`}
              icone="check"
              ton="vert"
              foot={`${candidatures.filter((c) => c.statut === "entretien" || c.statut === "acceptee").length} avancée(s)`}
              onClick={() => onSection("candidatures")}
            />
            <StatCard
              label="Recommandations"
              value={`${recommandations.length}`}
              icone="star"
              ton="ambre"
              foot="Métiers proches de vos compétences"
              onClick={() => onSection("recommandations")}
            />
            <StatCard
              label="Profil visible"
              value={brouillon.partage.profil ? "Oui" : "Non"}
              icone="shield"
              ton="rose"
              foot={brouillon.partage.profil ? "Visible des entreprises vérifiées" : "Invisible dans la CVthèque"}
              onClick={() => onSection("parametres")}
            />
          </div>

          <div className="dash-grid">
            <Card
              title="Offres qui pourraient vous intéresser"
              sub="Les dernières offres publiées sur la plateforme."
              action={
                <button className="btn" onClick={onAllerOffres}>
                  Voir tout <Icon name="arrow" size={14} />
                </button>
              }
            >
              {offresOuvertes.length === 0 ? (
                <Empty>
                  Aucune offre n'est publiée pour le moment. Les entreprises vérifiées apparaîtront
                  ici dès leur première publication.
                </Empty>
              ) : (
                <div>
                  {offresOuvertes.slice(0, 3).map((o) => (
                    <div key={o.id} className="offer-item">
                      <span className="offer-logo">
                        <Icon name="briefcase" size={20} />
                      </span>
                      <div className="offer-main">
                        <div className="offer-titre">{o.titre}</div>
                        <div className="offer-meta">
                          {o.entreprise?.nom ?? "Entreprise"} · {o.ville || "Ville non précisée"} · {o.typeContrat}
                        </div>
                        <div className="offer-tags">
                          {o.niveauRequis && <span className="tag">{o.niveauRequis}</span>}
                          {o.competences.slice(0, 2).map((c) => (
                            <span key={c} className="tag tag--bleu">{c}</span>
                          ))}
                        </div>
                      </div>
                      <button className="btn primary" onClick={onAllerOffres}>
                        Postuler
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Votre profil" sub="Plus il est complet, plus vous êtes trouvable.">
              <div className="ring-card">
                <div className="ring">
                  <svg width="132" height="132" viewBox="0 0 132 132">
                    <circle cx="66" cy="66" r="56" fill="none" stroke="#eef2f8" strokeWidth="11" />
                    <circle
                      cx="66"
                      cy="66"
                      r="56"
                      fill="none"
                      stroke="#0e9f8a"
                      strokeWidth="11"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 56}
                      strokeDashoffset={2 * Math.PI * 56 * (1 - completude / 100)}
                    />
                  </svg>
                  <div className="ring-value">
                    <span>{completude}</span>
                    <span className="ring-pct">%</span>
                  </div>
                </div>
                <div className="ring-label">
                  {completude >= 80 ? "Très bon profil" : completude >= 50 ? "Bon profil" : "Profil à compléter"}
                </div>
                <div className="ring-sub">
                  {brouillon.competences.length} {traduire("compétence(s)")} · {brouillon.experiences.length} {traduire("expérience(s)")}
                </div>
                <button className="btn primary" onClick={() => onSection("profil")}>
                  Compléter mon profil
                </button>
              </div>
            </Card>
          </div>

          <Card
            title="Offres du marché correspondant à votre profil"
            sub="Annonces externes à ATNM, recommandées selon les mots-clés de votre profil."
          >
            {offresMarcheRecommandees.length === 0 ? (
              <Empty>
                Aucune annonce externe ne correspond encore aux mots-clés de votre profil.
                Ajoutez une spécialité ou des compétences pour recevoir des recommandations.
              </Empty>
            ) : (
              <div>
                {offresMarcheRecommandees.map((offre) => {
                  let url: string | null = null;
                  try {
                    const candidate = new URL(offre.url);
                    if (candidate.protocol === "https:" || candidate.protocol === "http:") {
                      url = candidate.href;
                    }
                  } catch {
                    url = null;
                  }
                  return (
                    <div key={offre.id} className="offer-item">
                      <span className="offer-logo">
                        <Icon name="briefcase" size={20} />
                      </span>
                      <div className="offer-main">
                        <div className="offer-titre">{offre.titre}</div>
                        <div className="offer-meta">
                          {offre.entreprise || "Entreprise non précisée"} · {offre.ville || "Lieu non précisé"}
                        </div>
                        <div className="offer-tags">
                          <span className="tag tag--bleu">{offre.source} · externe</span>
                          <span className={`tag ${estNouvelleOffre(offre, offresMarche?.meta.collecte_le ?? "") ? "tag--vert" : ""}`}>
                            {traduire(estNouvelleOffre(offre, offresMarche?.meta.collecte_le ?? "") ? "Nouvelle" : "Déjà connue")}
                          </span>
                          <span className="tag">
                            {traduire("Publication :")} {offre.date_publication || traduire("Date non précisée")}
                          </span>
                        </div>
                      </div>
                      {url && (
                        <a className="btn primary" href={url} target="_blank" rel="noopener noreferrer">
                          Voir l'annonce
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="banner-avenir">
            <span className="banner-icone">
              <Icon name="sparkles" size={20} />
            </span>
            <div style={{ minWidth: 0 }}>
              <strong>Découvrez les métiers d'avenir</strong>
              <small>Explorez les tendances du marché du travail dans votre région.</small>
            </div>
            <span className="spacer" />
            <button className="btn primary" onClick={onAllerTerritoires}>
              Voir l'analyse <Icon name="arrow" size={14} />
            </button>
          </div>
        </div>
      )}

      {section === "profil" && (
        <div className="stack">
          <Card title="Photo de profil" sub="JPG, PNG ou WebP, 3 Mo maximum. Cette photo apparaîtra dans votre espace candidat.">
            <div className="photo-profil">
              <Avatar
                nom={`${brouillon.prenom} ${brouillon.nom}`.trim() || "Candidat"}
                size={112}
                image={profil?.photo ? "/api/candidat/photo" : undefined}
              />
              <div className="photo-profil-actions">
                <label className="btn primary">
                  <Icon name="plus" size={15} />
                  {profil?.photo ? "Remplacer la photo" : "Télécharger une photo"}
                  <input
                    className="photo-profil-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void deposerPhoto(e.target.files?.[0] ?? null)}
                    disabled={photoEnvoi}
                  />
                </label>
                {profil?.photo && (
                  <button className="btn danger" onClick={retirerPhoto} disabled={photoEnvoi}>
                    Supprimer
                  </button>
                )}
                {photoEnvoi && <p className="small muted" role="status">Envoi en cours…</p>}
              </div>
            </div>
          </Card>
          <Card title="Identité et parcours" sub="Les champs marqués d'un astérisque sont nécessaires pour postuler.">
            <div className="form-2">
              <label className="field">
                <span className="field-label">Prénom *</span>
                <input className="input" value={brouillon.prenom} onChange={(e) => modifier("prenom", e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Nom *</span>
                <input className="input" value={brouillon.nom} onChange={(e) => modifier("nom", e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Téléphone</span>
                <input className="input" value={brouillon.telephone} onChange={(e) => modifier("telephone", e.target.value)} placeholder="+212 6…" />
              </label>
              <SelecteurGeographique
                idPrefix="profil-candidat"
                provinceLabel="Province ou préfecture de résidence"
                villeLabel="Ville ou commune de résidence"
                province={brouillon.province}
                ville={brouillon.ville}
                required={false}
                onChange={(province, ville) => {
                  setBrouillon((b) => ({ ...b, province, ville }));
                  setMessage(null);
                }}
              />
              <label className="field">
                <span className="field-label">Situation professionnelle</span>
                <input className="input" value={brouillon.situationProfessionnelle} onChange={(e) => modifier("situationProfessionnelle", e.target.value)} placeholder="Ex. en recherche d'emploi, salarié..." />
              </label>
              <label className="field">
                <span className="field-label">Catégorie professionnelle</span>
                <select className="select" value={brouillon.categorie} onChange={(e) => modifier("categorie", e.target.value)}>
                  <option value="">Non précisée</option>
                  {familles.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Niveau d'études</span>
                <select className="select" value={brouillon.niveauEtudes} onChange={(e) => modifier("niveauEtudes", e.target.value)}>
                  <option value="">Non précisé</option>
                  {NIVEAUX_ETUDES.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Diplôme obtenu</span>
                <input className="input" value={brouillon.diplome} onChange={(e) => modifier("diplome", e.target.value)} placeholder="Facultatif" />
              </label>
              <label className="field">
                <span className="field-label">Spécialité</span>
                <input className="input" value={brouillon.specialite} onChange={(e) => modifier("specialite", e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Années d'expérience</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={60}
                  value={brouillon.anneesExperience}
                  onChange={(e) => modifier("anneesExperience", Number(e.target.value))}
                />
              </label>
              <label className="field">
                <span className="field-label">Disponibilité</span>
                <select className="select" value={brouillon.disponibilite} onChange={(e) => modifier("disponibilite", e.target.value)}>
                  <option value="">Non précisée</option>
                  {DISPONIBILITES.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="field" style={{ gridColumn: "1 / -1" }}>
                <span className="field-label">Préférences professionnelles</span>
                <textarea className="input" rows={2} value={brouillon.preferencesProfessionnelles} onChange={(e) => modifier("preferencesProfessionnelles", e.target.value)} placeholder="Ex. horaires, environnement, type de poste..." />
              </label>
            </div>
          </Card>

          <Card title="Compétences" sub="Déclarées, y compris celles acquises sur le terrain.">
            <div className="row" style={{ marginBottom: 12 }}>
              <input
                className="input grow"
                list="atnm-competences"
                placeholder="Ajouter une compétence…"
                value={competenceSaisie}
                onChange={(e) => setCompetenceSaisie(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && competenceSaisie.trim()) {
                    e.preventDefault();
                    basculerListe("competences", competenceSaisie.trim());
                    setCompetenceSaisie("");
                  }
                }}
              />
              <datalist id="atnm-competences">
                {toutesCompetences.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <button
                className="btn"
                onClick={() => {
                  if (!competenceSaisie.trim()) return;
                  basculerListe("competences", competenceSaisie.trim());
                  setCompetenceSaisie("");
                }}
              >
                Ajouter
              </button>
            </div>
            <div className="chips">
              {brouillon.competences.length === 0 && <span className="small muted">Aucune compétence déclarée pour l'instant.</span>}
              {brouillon.competences.map((c) => (
                <button key={c} className="chip active" onClick={() => basculerListe("competences", c)} title="Retirer">
                  {c} ×
                </button>
              ))}
            </div>
          </Card>

          <Card title="Recherche d'emploi" sub="Ce que vous cherchez, et où.">
            <p className="field-label">Type d'emploi recherché</p>
            <div className="chips" style={{ marginBottom: 14 }}>
              {TYPES_EMPLOI.map((t) => (
                <button key={t} className={`chip ${brouillon.typesEmploi.includes(t) ? "active" : ""}`} onClick={() => basculerListe("typesEmploi", t)}>
                  {t}
                </button>
              ))}
            </div>
            <p className="field-label">Secteurs souhaités</p>
            <div className="chips">
              {data.secteurs.map((s) => (
                <button key={s.code} className={`chip ${brouillon.secteurs.includes(s.code) ? "active" : ""}`} onClick={() => basculerListe("secteurs", s.code)}>
                  {s.nom}
                </button>
              ))}
            </div>
          </Card>

          <Card
            title="Expériences professionnelles"
            sub="Même sans diplôme, l'expérience compte."
            action={
              <button
                className="btn"
                onClick={() =>
                  modifier("experiences", [
                    ...brouillon.experiences,
                    { poste: "", organisation: "", debut: "", fin: "", description: "" },
                  ])
                }
              >
                + Ajouter
              </button>
            }
          >
            {brouillon.experiences.length === 0 && <Empty>Aucune expérience renseignée.</Empty>}
            <div className="stack">
              {brouillon.experiences.map((exp, index) => (
                <div key={index} className="exp-card">
                  <div className="form-2">
                    <label className="field">
                      <span className="field-label">Poste</span>
                      <input
                        className="input"
                        value={exp.poste}
                        onChange={(e) => {
                          const copie = [...brouillon.experiences];
                          copie[index] = { ...exp, poste: e.target.value };
                          modifier("experiences", copie);
                        }}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Organisation</span>
                      <input
                        className="input"
                        value={exp.organisation}
                        onChange={(e) => {
                          const copie = [...brouillon.experiences];
                          copie[index] = { ...exp, organisation: e.target.value };
                          modifier("experiences", copie);
                        }}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Début</span>
                      <input
                        className="input"
                        type="month"
                        value={exp.debut}
                        onChange={(e) => {
                          const copie = [...brouillon.experiences];
                          copie[index] = { ...exp, debut: e.target.value };
                          modifier("experiences", copie);
                        }}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Fin</span>
                      <input
                        className="input"
                        type="month"
                        value={exp.fin}
                        onChange={(e) => {
                          const copie = [...brouillon.experiences];
                          copie[index] = { ...exp, fin: e.target.value };
                          modifier("experiences", copie);
                        }}
                      />
                    </label>
                  </div>
                  <label className="field" style={{ marginTop: 8 }}>
                    <span className="field-label">Description</span>
                    <textarea
                      className="input"
                      rows={2}
                      value={exp.description}
                      onChange={(e) => {
                        const copie = [...brouillon.experiences];
                        copie[index] = { ...exp, description: e.target.value };
                        modifier("experiences", copie);
                      }}
                    />
                  </label>
                  <button
                    className="btn danger"
                    style={{ marginTop: 8 }}
                    onClick={() => modifier("experiences", brouillon.experiences.filter((_, i) => i !== index))}
                  >
                    Retirer cette expérience
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card
            title="Langues"
            sub="Une langue par ligne."
            action={
              <button className="btn" onClick={() => modifier("langues", [...brouillon.langues, { langue: "", niveau: "Intermédiaire" }])}>
                + Ajouter
              </button>
            }
          >
            {brouillon.langues.length === 0 && <Empty>Aucune langue renseignée.</Empty>}
            <div className="stack">
              {brouillon.langues.map((langue, index) => (
                <div className="row" key={index}>
                  <select
                    className="select"
                    value={langue.langue}
                    onChange={(e) => {
                      const copie = [...brouillon.langues];
                      copie[index] = { ...langue, langue: e.target.value };
                      modifier("langues", copie);
                    }}
                  >
                    <option value="">Choisir…</option>
                    {LANGUES_COURANTES.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                  <select
                    className="select"
                    value={langue.niveau}
                    onChange={(e) => {
                      const copie = [...brouillon.langues];
                      copie[index] = { ...langue, niveau: e.target.value };
                      modifier("langues", copie);
                    }}
                  >
                    {NIVEAUX_LANGUE.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  <button className="btn danger" onClick={() => modifier("langues", brouillon.langues.filter((_, i) => i !== index))}>
                    Retirer
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <div className="row">
            <button className="btn primary" onClick={enregistrer} disabled={enregistrement}>
              {enregistrement ? "Enregistrement…" : "Enregistrer mon profil"}
            </button>
            <span className="small muted">
              {profil?.majLe ? `${traduire("Dernière mise à jour :")} ${new Date(profil.majLe).toLocaleString(localeCourante())}` : ""}
            </span>
          </div>
        </div>
      )}

      {section === "parametres" && (
        <div className="stack">
          <SecuriteCompte />
          <Card title="CV" sub="PDF ou DOCX, 5 Mo maximum. Facultatif.">
            {profil?.cv ? (
              <div className="stack">
                <div className="row">
                  <Badge tone="ok">Déposé</Badge>
                  <span className="strong">{profil.cv.nom}</span>
                  <span className="small muted">{Math.round(profil.cv.taille / 1024)} Ko</span>
                  <a className="btn" href="/api/candidat/cv" target="_blank" rel="noreferrer">Ouvrir</a>
                  <button className="btn danger" onClick={retirerCv} disabled={cvEnvoi}>Supprimer</button>
                </div>
                <label className="field">
                  <span className="field-label">Remplacer par un nouveau fichier</span>
                  <input
                    className="input"
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => void deposerCv(e.target.files?.[0] ?? null)}
                    disabled={cvEnvoi}
                  />
                </label>
              </div>
            ) : (
              <label className="field">
                <span className="field-label">Déposer un CV</span>
                <input
                  className="input"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => void deposerCv(e.target.files?.[0] ?? null)}
                  disabled={cvEnvoi}
                />
              </label>
            )}
            {cvEnvoi && <p className="small muted" role="status">Envoi en cours…</p>}
          </Card>

          <Card title="Ce que les entreprises peuvent voir" sub="Modifiable à tout moment, sans justification.">
            <div className="stack">
              {(
                [
                  ["profil", "Mon profil dans la CVthèque", "Sans cela, aucune entreprise ne peut trouver votre profil, même en candidatant."],
                  ["photo", "Ma photo de profil", "Visible uniquement par les entreprises autorisées à consulter votre profil."],
                  ["email", "Mon adresse email", "Communiquée uniquement aux entreprises vérifiées qui consultent votre profil."],
                  ["telephone", "Mon numéro de téléphone", "Idem : visible seulement si vous l'autorisez."],
                ] as [keyof Brouillon["partage"], string, string][]
              ).map(([cle, titre, aide]) => (
                <label key={cle} className="consent-line">
                  <input
                    type="checkbox"
                    checked={brouillon.partage[cle]}
                    onChange={(e) => modifier("partage", { ...brouillon.partage, [cle]: e.target.checked })}
                  />
                  <span>
                    <strong>{titre}</strong>
                    <span className="small muted" style={{ display: "block" }}>{aide}</span>
                  </span>
                </label>
              ))}
              <div className="row">
                <button className="btn primary" onClick={enregistrer} disabled={enregistrement}>
                  Enregistrer mes choix
                </button>
              </div>
            </div>
          </Card>

          <Card title="Supprimer mon compte" sub="Effacement définitif du profil, du CV et des candidatures.">
            <div className="stack">
              <div className="row">
                <input className="input" value={suppression} onChange={(e) => setSuppression(e.target.value)} placeholder={traduire("SUPPRIMER")} />
                <button className="btn danger" onClick={supprimerCompte} disabled={suppression !== traduire("SUPPRIMER")}>
                  Supprimer définitivement
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {section === "candidatures" && (
        <div className="stack">
          <Card title="Mes candidatures" sub="Suivi des réponses des entreprises." flush>
            {candidatures.length === 0 ? (
              <Empty>Aucune candidature déposée pour l'instant.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Offre</th>
                      <th>Entreprise</th>
                      <th>Ville</th>
                      <th>Déposée le</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidatures.map((c) => (
                      <tr key={c.id}>
                        <td className="strong">{c.titre}</td>
                        <td>{c.entreprise}</td>
                        <td>{c.ville || "—"}</td>
                        <td>{new Date(c.creeLe).toLocaleDateString(localeCourante())}</td>
                        <td>
                          <Badge tone={STATUTS[c.statut]?.tone ?? "neutral"}>{STATUTS[c.statut]?.label ?? c.statut}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Sollicitations des entreprises" sub="Vous pouvez accepter ou refuser chaque prise de contact.">
            {contacts.length === 0 ? (
              <Empty>Aucune sollicitation reçue.</Empty>
            ) : (
              <div className="stack">
                {contacts.map((c) => (
                  <div key={c.id} className="contact-card">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <strong>{c.entreprise}</strong>
                      <Badge tone={c.statut === "acceptee" ? "ok" : c.statut === "refusee" ? "critical" : "neutral"}>
                        {c.statut === "acceptee" ? "Acceptée" : c.statut === "refusee" ? "Refusée" : "À traiter"}
                      </Badge>
                    </div>
                    <p className="small" style={{ margin: "8px 0" }}>{c.message}</p>
                    <div className="row">
                      <span className="small muted">{new Date(c.creeLe).toLocaleDateString(localeCourante())}</span>
                      <span className="spacer" />
                      {c.statut === "envoyee" && (
                        <>
                          <button
                            className="btn primary"
                            onClick={async () => {
                              await api.repondreContact(c.id, "acceptee");
                              setContacts((liste) => liste.map((x) => (x.id === c.id ? { ...x, statut: "acceptee" } : x)));
                            }}
                          >
                            Accepter
                          </button>
                          <button
                            className="btn danger"
                            onClick={async () => {
                              await api.repondreContact(c.id, "refusee");
                              setContacts((liste) => liste.map((x) => (x.id === c.id ? { ...x, statut: "refusee" } : x)));
                            }}
                          >
                            Refuser
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {section === "recommandations" && (
        <div className="stack">
          <Card
            title="Métiers correspondant à vos compétences"
            sub="Calcul local : part des compétences du référentiel déjà déclarées dans votre profil."
          >
            {recommandations.length === 0 ? (
              <Empty>
                Déclarez quelques compétences dans l'onglet « Mon profil » pour obtenir des
                recommandations.
              </Empty>
            ) : (
              <div className="stack">
                {recommandations.map((r) => (
                  <div key={r.metier.code} className="reco-line">
                    <div style={{ minWidth: 0 }}>
                      <div className="strong">{r.metier.nom}</div>
                      <div className="small muted">
                        {traduire(r.metier.secteur)} · {r.possedes}/{r.total} compétences couvertes
                      </div>
                    </div>
                    <div className="row">
                      <div className="meter" style={{ width: 120 }}>
                        <span style={{ width: `${Math.round(r.score * 100)}%`, background: "var(--teal)" }} />
                      </div>
                      <span className="small strong">{Math.round(r.score * 100)} %</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
    </Localiser>
  );
}
