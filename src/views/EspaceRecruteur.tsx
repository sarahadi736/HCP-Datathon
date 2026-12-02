import { useEffect, useState } from "react";
import {
  api, ErreurApi, type CandidatureRecue, type Offre, type ProfilCandidat,
} from "../api";
import type { Dataset } from "../data";
import { useSession } from "../session";
import { Badge, Card, Empty, StatCard } from "../components/ui";
import { Avatar, Icon } from "../components/Icons";
import { SelecteurGeographique } from "../components/SelecteurGeographique";
import { Localiser, localeCourante, traduire } from "../i18n";

const STATUTS_CANDIDATURE = ["recue", "etudiee", "entretien", "acceptee", "refusee"];
const LABELS_STATUT: Record<string, string> = {
  recue: "Reçue",
  etudiee: "Étudiée",
  entretien: "Entretien",
  acceptee: "Acceptée",
  refusee: "Refusée",
};
const TYPES_CONTRAT = ["CDI", "CDD", "Stage", "Alternance", "Freelance"];

const STATUT_ENTREPRISE: Record<string, { label: string; tone: "ok" | "warn" | "critical" }> = {
  verifiee: { label: "Entreprise vérifiée", tone: "ok" },
  en_attente: { label: "Vérification en attente", tone: "warn" },
  refusee: { label: "Vérification refusée", tone: "critical" },
};

export default function EspaceRecruteur({
  data,
  section,
  onSection,
}: {
  data: Dataset;
  section: string;
  onSection: (cle: string) => void;
}) {
  const { session, rafraichir } = useSession();
  const entreprise = session?.entreprise ?? null;
  const verifie = entreprise?.statut === "verifiee";

  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [photoEnvoi, setPhotoEnvoi] = useState(false);

  const [offres, setOffres] = useState<Offre[]>([]);
  const [candidatures, setCandidatures] = useState<CandidatureRecue[]>([]);
  const [bord, setBord] = useState<{
    offres: { total: number; publiees: number; cloturees: number };
    candidatures: Record<string, number>;
    contacts: Record<string, number>;
  } | null>(null);
  const [candidats, setCandidats] = useState<ProfilCandidat[]>([]);
  const [filtres, setFiltres] = useState({ q: "", province: "", ville: "", competence: "", niveau: "" });
  const [contact, setContact] = useState<{ candidat: ProfilCandidat; texte: string } | null>(null);
  const [profilSelectionne, setProfilSelectionne] = useState<ProfilCandidat | null>(null);
  const [chargementProfil, setChargementProfil] = useState(false);

  const [fiche, setFiche] = useState<Record<string, string>>({});
  const [nouvelle, setNouvelle] = useState({
    titre: "", description: "", typeContrat: "CDI", secteur: "", province: "", ville: "", niveauRequis: "",
    experienceMin: 0, competences: "", salaire: "", places: 1, expireLe: "",
  });

  useEffect(() => {
    if (!entreprise) return;
    setFiche({
      nom: entreprise.nom ?? "",
      secteur: entreprise.secteur ?? "",
      ville: entreprise.ville ?? "",
      province: entreprise.province ?? "",
      adresse: entreprise.adresse ?? "",
      identifiantLegal: entreprise.identifiantLegal ?? "",
      representant: entreprise.representant ?? "",
      telephone: entreprise.telephone ?? "",
      emailPro: entreprise.emailPro ?? "",
      siteWeb: entreprise.siteWeb ?? "",
      taille: entreprise.taille ?? "",
    });
  }, [entreprise]);

  useEffect(() => {
    if (!verifie) return;
    if (section === "offres" || section === "publier" || section === "tableau") {
      void api.mesOffres().then((r) => setOffres(r.offres)).catch(() => undefined);
    }
    if (section === "candidatures") {
      void api.candidaturesRecues()
        .then((r) => setCandidatures(r.candidatures))
        .catch((e: unknown) => setErreur(e instanceof ErreurApi ? e.message : "Chargement des candidatures impossible."));
    }
    if (section === "tableau") void api.tableauDeBord().then(setBord).catch(() => undefined);
  }, [section, verifie]);

  const LABELS_OFFRE: Record<string, string> = { publiee: "Publiée", brouillon: "Brouillon", cloturee: "Clôturée" };

  async function rechercherCandidats() {
    setErreur(null);
    try {
      const r = await api.candidats(filtres);
      setCandidats(r.candidats);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Recherche impossible.");
    }
  }

  async function consulterProfil(candidatId: string) {
    setChargementProfil(true);
    setErreur(null);
    setProfilSelectionne(null);
    try {
      const resultat = await api.candidat(candidatId);
      setProfilSelectionne(resultat.candidat);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Consultation du profil impossible.");
    } finally {
      setChargementProfil(false);
    }
  }

  function ouvrirCv(candidatId: string) {
    const fenetre = window.open("about:blank", "_blank");
    if (!fenetre) {
      setErreur("Autorisez les fenêtres contextuelles pour consulter le CV.");
      return;
    }

    setErreur(null);
    void api.recupererCv(candidatId)
      .then((fichier) => {
        const url = URL.createObjectURL(fichier);
        fenetre.location.replace(url);
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      })
      .catch((e: unknown) => {
        fenetre.close();
        setErreur(e instanceof ErreurApi ? e.message : "Ouverture du CV impossible.");
      });
  }

  async function publierOffre() {
    setErreur(null);
    try {
      await api.creerOffre({
        ...nouvelle,
        competences: nouvelle.competences.split(",").map((c) => c.trim()).filter(Boolean),
        experienceMin: Number(nouvelle.experienceMin),
        places: Number(nouvelle.places),
      });
      setMessage("Offre publiée.");
      setNouvelle({ titre: "", description: "", typeContrat: "CDI", secteur: "", province: "", ville: "", niveauRequis: "", experienceMin: 0, competences: "", salaire: "", places: 1, expireLe: "" });
      const r = await api.mesOffres();
      setOffres(r.offres);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Publication impossible.");
    }
  }

  async function enregistrerFiche() {
    setErreur(null);
    try {
      await api.majEntreprise(fiche);
      await rafraichir();
      setMessage("Fiche entreprise mise à jour.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Enregistrement impossible.");
    }
  }

  async function deposerPhoto(fichier: File | null) {
    if (!fichier) return;
    setPhotoEnvoi(true);
    setErreur(null);
    try {
      await api.envoyerPhoto(fichier);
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
      await api.supprimerPhoto();
      await rafraichir();
      setMessage("Photo de profil supprimée.");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Suppression de la photo impossible.");
    } finally {
      setPhotoEnvoi(false);
    }
  }

  const statut = entreprise ? STATUT_ENTREPRISE[entreprise.statut] : null;

  return (
    <Localiser>
    <div className="view">
      <div className="space-greeting">
        <Avatar
          nom={entreprise?.nom || "Entreprise"}
          size={54}
          image={session?.utilisateur?.photo ? "/api/espace/photo" : undefined}
        />
        <div>
          <h1>{entreprise?.nom || "Votre entreprise"}</h1>
          <p>
            {statut ? <Badge tone={statut.tone}>{statut.label}</Badge> : "Espace recruteur"}
            {entreprise?.statut === "en_attente" && (
              <span className="small muted" style={{ marginLeft: 8 }}>
                Publication et CVthèque après vérification.
              </span>
            )}
            {entreprise?.statut === "refusee" && entreprise.motif && (
              <span className="small muted" style={{ marginLeft: 8 }}>Motif : {entreprise.motif}</span>
            )}
          </p>
        </div>
        <span className="spacer" />
        <button className="btn primary" onClick={() => onSection("publier")} disabled={!verifie}>
          <Icon name="plus" size={15} /> Publier une offre
        </button>
      </div>

      {message && <p className="small" role="status">{message}</p>}
      {erreur && <p className="small error-text" role="alert">{erreur}</p>}

      {profilSelectionne && (section === "cvtheque" || section === "candidatures") && (
        <Card
          title={`${profilSelectionne.prenom} ${profilSelectionne.nom}`.trim() || "Profil candidat"}
          sub="Profil consulté après partage ou candidature à l'une de vos offres."
        >
          <div className="stack">
            <div className="row">
              <Avatar
                nom={`${profilSelectionne.prenom} ${profilSelectionne.nom}`.trim() || "Candidat"}
                size={72}
                image={
                  profilSelectionne.photo && profilSelectionne.partage.photo
                    ? `/api/candidat/photo?candidat=${encodeURIComponent(profilSelectionne.id)}`
                    : undefined
                }
              />
              {profilSelectionne.photo && profilSelectionne.partage.photo && (
                <span className="small muted">Photo de profil partagée par le candidat.</span>
              )}
            </div>
            <div className="row">
              {profilSelectionne.categorie && <Badge>{profilSelectionne.categorie}</Badge>}
              {profilSelectionne.niveauEtudes && <Badge>{profilSelectionne.niveauEtudes}</Badge>}
              <Badge tone="low">{profilSelectionne.anneesExperience} {traduire("an(s) d'expérience")}</Badge>
              {profilSelectionne.disponibilite && <Badge tone="ok">{profilSelectionne.disponibilite}</Badge>}
            </div>
            <p className="small" style={{ margin: 0 }}>
              {[profilSelectionne.ville, profilSelectionne.province, profilSelectionne.specialite, profilSelectionne.diplome]
                .filter(Boolean)
                .join(" · ") || "Aucune précision de localisation ou de spécialité."}
            </p>
            {profilSelectionne.email && <p className="small" style={{ margin: 0 }}>{traduire("Email :")} {profilSelectionne.email}</p>}
            {profilSelectionne.telephone && <p className="small" style={{ margin: 0 }}>{traduire("Téléphone :")} {profilSelectionne.telephone}</p>}
            {profilSelectionne.competences.length > 0 && (
              <div>
                <strong className="small">Compétences</strong>
                <div className="chips">{profilSelectionne.competences.map((competence) => <span className="chip" key={competence}>{competence}</span>)}</div>
              </div>
            )}
            {profilSelectionne.experiences.length > 0 && (
              <div className="stack">
                <strong className="small">Expériences</strong>
                {profilSelectionne.experiences.map((experience, index) => (
                  <div className="card" key={`${experience.poste}-${index}`}>
                    <div className="card-body">
                      <strong>{experience.poste || "Expérience"}</strong>
                      {experience.organisation && <div className="small muted">{experience.organisation}</div>}
                      {(experience.debut || experience.fin) && <div className="small muted">{experience.debut} – {experience.fin || traduire("Aujourd'hui")}</div>}
                      {experience.description && <p className="small" style={{ marginBottom: 0 }}>{experience.description}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="row">
              {profilSelectionne.cv && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => ouvrirCv(profilSelectionne.id)}
                >
                  {traduire("Ouvrir / télécharger le CV")}
                </button>
              )}
              <span className="spacer" />
              <button className="btn" type="button" onClick={() => setProfilSelectionne(null)}>Fermer le profil</button>
            </div>
          </div>
        </Card>
      )}

      {section === "tableau" && (
        <div className="stack">
          <div className="grid grid-4">
            <StatCard
              label="Offres publiées"
              value={`${bord?.offres.publiees ?? 0}`}
              icone="briefcase"
              ton="bleu"
              foot={`${bord?.offres.total ?? 0} ${traduire((bord?.offres.total ?? 0) === 1 ? "offre au total" : "offres au total")}`}
              onClick={() => onSection("offres")}
            />
            <StatCard
              label="Candidatures reçues"
              value={`${Object.values(bord?.candidatures ?? {}).reduce((a, b) => a + b, 0)}`}
              icone="users"
              ton="vert"
              foot={`${bord?.candidatures.recue ?? 0} ${traduire("à traiter")}`}
              onClick={() => onSection("candidatures")}
            />
            <StatCard
              label="Entretiens"
              value={`${bord?.candidatures.entretien ?? 0}`}
              icone="check"
              ton="ambre"
              foot="Candidatures au stade entretien"
            />
            <StatCard
              label="Contacts envoyés"
              value={`${Object.values(bord?.contacts ?? {}).reduce((a, b) => a + b, 0)}`}
              icone="file"
              ton="violet"
              foot={`${bord?.contacts.acceptee ?? 0} ${traduire("contact(s) accepté(s)")}`}
              onClick={() => onSection("cvtheque")}
            />
          </div>
          <Card
            title="Ce que voit un recruteur"
            sub="Rappel des règles d'accès."
            className="recruiter-access-card"
          >
            <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
              <li>La CVthèque ne contient que les profils ayant coché « partagé ».</li>
              <li>Email et téléphone ne s'affichent que si le candidat les a autorisés.</li>
              <li>Le CV n'est consultable qu'après une candidature à l'une de vos offres.</li>
              <li>Chaque consultation de CV ou de profil est journalisée.</li>
            </ul>
          </Card>
        </div>
      )}

      {(section === "offres" || section === "publier") && (
        <div className="stack">
          {section === "publier" && (
            <>
              <div className="steps">
                <span className="step active">
                  <b>1</b> Détails
                </span>
                <span className="step-sep" />
                <span className="step">
                  <b>2</b> Compétences
                </span>
                <span className="step-sep" />
                <span className="step">
                  <b>3</b> Publication
                </span>
              </div>
          <Card title="Publier une offre d'emploi" sub="Emploi, stage ou alternance.">
            <div className="form-2">
              <label className="field">
                <span className="field-label">Intitulé *</span>
                <input className="input" value={nouvelle.titre} onChange={(e) => setNouvelle({ ...nouvelle, titre: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">Type de contrat</span>
                <select className="select" value={nouvelle.typeContrat} onChange={(e) => setNouvelle({ ...nouvelle, typeContrat: e.target.value })}>
                  {TYPES_CONTRAT.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Secteur</span>
                <select className="select" value={nouvelle.secteur} onChange={(e) => setNouvelle({ ...nouvelle, secteur: e.target.value })}>
                  <option value="">Non précisé</option>
                  {data.secteurs.map((s) => (
                    <option key={s.code} value={s.code}>{s.nom}</option>
                  ))}
                </select>
              </label>
              <SelecteurGeographique
                idPrefix="offre-geographie"
                provinceLabel="Province ou préfecture"
                villeLabel="Ville ou commune"
                province={nouvelle.province}
                ville={nouvelle.ville}
                required={false}
                onChange={(province, ville) => setNouvelle((current) => ({ ...current, province, ville }))}
              />
              <label className="field">
                <span className="field-label">Niveau requis</span>
                <input className="input" value={nouvelle.niveauRequis} onChange={(e) => setNouvelle({ ...nouvelle, niveauRequis: e.target.value })} placeholder="Indifférent" />
              </label>
              <label className="field">
                <span className="field-label">Expérience minimale (années)</span>
                <input className="input" type="number" min={0} max={40} value={nouvelle.experienceMin} onChange={(e) => setNouvelle({ ...nouvelle, experienceMin: Number(e.target.value) })} />
              </label>
              <label className="field">
                <span className="field-label">Compétences (séparées par des virgules)</span>
                <input className="input" value={nouvelle.competences} onChange={(e) => setNouvelle({ ...nouvelle, competences: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">Rémunération</span>
                <input className="input" value={nouvelle.salaire} onChange={(e) => setNouvelle({ ...nouvelle, salaire: e.target.value })} placeholder="Facultatif" />
              </label>
              <label className="field">
                <span className="field-label">Places</span>
                <input className="input" type="number" min={1} value={nouvelle.places} onChange={(e) => setNouvelle({ ...nouvelle, places: Number(e.target.value) })} />
              </label>
              <label className="field">
                <span className="field-label">Date limite</span>
                <input className="input" type="date" value={nouvelle.expireLe} onChange={(e) => setNouvelle({ ...nouvelle, expireLe: e.target.value })} />
              </label>
            </div>
            <label className="field" style={{ marginTop: 10 }}>
              <span className="field-label">Description du poste</span>
              <textarea className="input" rows={5} value={nouvelle.description} onChange={(e) => setNouvelle({ ...nouvelle, description: e.target.value })} />
            </label>
            <button className="btn primary" style={{ marginTop: 12 }} onClick={publierOffre} disabled={!verifie || !nouvelle.titre.trim()}>
              Publier l'offre
            </button>
          </Card>
            </>
          )}

          <Card title="Offres de l'entreprise" flush>
            {offres.length === 0 ? (
              <Empty>Aucune offre enregistrée.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Intitulé</th>
                      <th>Contrat</th>
                      <th>Ville</th>
                      <th>Candidatures</th>
                      <th>Statut</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {offres.map((o) => (
                      <tr key={o.id}>
                        <td className="strong">{o.titre}</td>
                        <td>{o.typeContrat}</td>
                        <td>{o.ville || "—"}</td>
                        <td className="num">{o.nbCandidatures ?? 0}</td>
                        <td><Badge tone={o.statut === "publiee" ? "ok" : o.statut === "cloturee" ? "neutral" : "warn"}>{LABELS_OFFRE[o.statut] ?? o.statut}</Badge></td>
                        <td>
                          <button
                            className="btn"
                            onClick={async () => {
                              await api.changerStatutOffre(o.id, o.statut === "publiee" ? "cloturee" : "publiee");
                              setOffres((liste) => liste.map((x) => (x.id === o.id ? { ...x, statut: o.statut === "publiee" ? "cloturee" : "publiee" } : x)));
                            }}
                          >
                            {o.statut === "publiee" ? "Clôturer" : "Publier"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {section === "cvtheque" && (
        <div className="stack">
          {verifie ? (
            <>
              <div className="toolbar">
                <label className="field" style={{ flex: "1 1 200px" }}>
                  <span className="field-label">Nom ou spécialité</span>
                  <input className="input" value={filtres.q} onChange={(e) => setFiltres({ ...filtres, q: e.target.value })} />
                </label>
                <SelecteurGeographique
                  idPrefix="filtre-candidats"
                  provinceLabel="Province ou préfecture"
                  villeLabel="Ville ou commune"
                  province={filtres.province}
                  ville={filtres.ville}
                  required={false}
                  onChange={(province, ville) => setFiltres((current) => ({ ...current, province, ville }))}
                />
                <label className="field">
                  <span className="field-label">Compétence</span>
                  <input className="input" value={filtres.competence} onChange={(e) => setFiltres({ ...filtres, competence: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">Niveau</span>
                  <input className="input" value={filtres.niveau} onChange={(e) => setFiltres({ ...filtres, niveau: e.target.value })} />
                </label>
                <button className="btn primary" onClick={rechercherCandidats}>Rechercher</button>
              </div>

              {candidats.length === 0 && <Empty>Lancez une recherche : seuls les profils partagés apparaissent.</Empty>}

              <div className="grid grid-2">
                {candidats.map((c) => (
                  <Card key={c.id} title={`${c.prenom} ${c.nom}`.trim() || traduire("Candidat")} sub={`${c.ville || traduire("Ville non précisée")} · ${c.categorie || traduire("Catégorie non précisée")}`}>
                    <div className="stack">
                      <div className="row">
                        {c.niveauEtudes && <Badge>{c.niveauEtudes}</Badge>}
                        <Badge tone="low">{c.anneesExperience} {traduire("an(s) d'expérience")}</Badge>
                        {c.disponibilite && <Badge tone="ok">{c.disponibilite}</Badge>}
                      </div>
                      <p className="small" style={{ margin: 0 }}>
                        {c.specialite || "Spécialité non renseignée"}
                        {c.diplome ? ` · ${c.diplome}` : ""}
                      </p>
                      <div className="chips">
                        {c.competences.slice(0, 8).map((comp) => (
                          <span className="chip" key={comp}>{comp}</span>
                        ))}
                      </div>
                      <div className="row">
                        {c.email && <span className="small muted">{c.email}</span>}
                        {c.telephone && <span className="small muted">{c.telephone}</span>}
                        <span className="spacer" />
                        <button
                          className="btn"
                          type="button"
                          disabled={chargementProfil}
                          onClick={() => void consulterProfil(c.id)}
                        >
                          {chargementProfil ? "Chargement…" : "Voir le profil"}
                        </button>
                        <button className="btn" onClick={() => setContact({ candidat: c, texte: "" })}>
                          Demander un contact
                        </button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              {contact && (
                <Card title={`${traduire("Contacter")} ${contact.candidat.prenom} ${contact.candidat.nom}`} sub="Le candidat peut accepter ou refuser.">
                  <div className="stack">
                    <textarea
                      className="input"
                      rows={4}
                      value={contact.texte}
                      onChange={(e) => setContact({ ...contact, texte: e.target.value })}
                      placeholder="Présentez le poste et votre entreprise."
                    />
                    <div className="row">
                      <button
                        className="btn primary"
                        disabled={!contact.texte.trim()}
                        onClick={async () => {
                          try {
                            await api.contacter(contact.candidat.id, contact.texte);
                            setContact(null);
                            setMessage("Demande de contact envoyée.");
                          } catch (e) {
                            setErreur(e instanceof ErreurApi ? e.message : "Envoi impossible.");
                          }
                        }}
                      >
                        Envoyer la demande
                      </button>
                      <button className="btn" onClick={() => setContact(null)}>Annuler</button>
                    </div>
                  </div>
                </Card>
              )}
            </>
          ) : null}
        </div>
      )}

      {section === "candidatures" && (
        <div className="stack">
          <Card title="Candidatures reçues" sub="Consultez les profils et CV des candidats ayant postulé." flush>
            {!verifie ? (
              <Empty>Disponible après vérification de l'entreprise.</Empty>
            ) : candidatures.length === 0 ? (
              <Empty>Aucune candidature reçue.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Candidat</th>
                      <th>Offre</th>
                      <th>Niveau</th>
                      <th>Reçue le</th>
                      <th>Profil</th>
                      <th>CV</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidatures.map((c) => (
                      <tr key={c.id}>
                        <td className="strong">{c.candidat}</td>
                        <td>{c.offre}</td>
                        <td>{c.niveauEtudes || "—"}</td>
                        <td>{new Date(c.creeLe).toLocaleDateString(localeCourante())}</td>
                        <td>
                          <button
                            className="btn"
                            type="button"
                            disabled={chargementProfil}
                            onClick={() => void consulterProfil(c.candidatId)}
                          >
                            {chargementProfil ? "Chargement…" : "Voir"}
                          </button>
                        </td>
                        <td>
                          {c.cvDisponible ? (
                            <button className="btn" type="button" onClick={() => ouvrirCv(c.candidatId)}>Ouvrir / télécharger</button>
                          ) : (
                            <span className="muted small">Aucun CV déposé</span>
                          )}
                        </td>
                        <td>
                          <select
                            className="select"
                            value={c.statut}
                            onChange={async (e) => {
                              const statut = e.target.value;
                              try {
                                await api.changerStatutCandidature(c.id, statut);
                                setCandidatures((liste) => liste.map((x) => (x.id === c.id ? { ...x, statut } : x)));
                              } catch (erreurStatut) {
                                setErreur(erreurStatut instanceof ErreurApi ? erreurStatut.message : "Mise à jour du statut impossible.");
                              }
                            }}
                          >
                            {STATUTS_CANDIDATURE.map((s) => (
                              <option key={s} value={s}>{LABELS_STATUT[s]}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

        </div>
      )}

      {section === "entreprise" && (
        <div className="stack">
        <Card title="Photo de profil" sub="JPG, PNG ou WebP, 3 Mo maximum.">
          <div className="photo-profil">
            <Avatar
              nom={entreprise?.nom || "Entreprise"}
              size={112}
              image={session?.utilisateur?.photo ? "/api/espace/photo" : undefined}
            />
            <div className="photo-profil-actions">
              <label className="btn primary">
                <Icon name="plus" size={15} />
                {session?.utilisateur?.photo ? "Remplacer la photo" : "Télécharger une photo"}
                <input
                  className="photo-profil-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void deposerPhoto(e.target.files?.[0] ?? null)}
                  disabled={photoEnvoi}
                />
              </label>
              {session?.utilisateur?.photo && (
                <button className="btn danger" onClick={retirerPhoto} disabled={photoEnvoi}>Supprimer</button>
              )}
              {photoEnvoi && <p className="small muted" role="status">Envoi en cours…</p>}
            </div>
          </div>
        </Card>
        <Card title="Fiche de l'entreprise" sub="Ces informations servent à la vérification.">
          <div className="form-2">
            <SelecteurGeographique
              idPrefix="profil-entreprise"
              provinceLabel="Province ou préfecture d’implantation"
              villeLabel="Ville ou commune d’implantation"
              province={fiche.province ?? ""}
              ville={fiche.ville ?? ""}
              required={false}
              onChange={(province, ville) => setFiche((current) => ({ ...current, province, ville }))}
            />
            {(
              [
                ["nom", "Nom de l'entreprise *"],
                ["secteur", "Secteur d'activité"],
                ["adresse", "Adresse professionnelle"],
                ["identifiantLegal", "Identifiant légal (ICE)"],
                ["representant", "Représentant"],
                ["telephone", "Téléphone professionnel"],
                ["emailPro", "Email professionnel"],
                ["siteWeb", "Site web"],
                ["taille", "Effectif"],
              ] as [string, string][]
            ).map(([cle, label]) => (
              <label className="field" key={cle}>
                <span className="field-label">{label}</span>
                <input
                  className="input"
                  value={fiche[cle] ?? ""}
                  onChange={(e) => setFiche({ ...fiche, [cle]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={enregistrerFiche}>
            Enregistrer la fiche
          </button>
        </Card>
        </div>
      )}

    </div>
    </Localiser>
  );
}
