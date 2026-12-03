import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ErreurApi, type Offre } from "../api";
import {
  estNouvelleOffre,
  offresActives,
  offresArchivees,
  type Dataset,
  type OffreMarche,
  type OffresMarche,
} from "../data";
import { fr } from "../data";
import { useSession } from "../session";
import { Badge, Card, Empty } from "../components/ui";
import { SelecteurGeographique } from "../components/SelecteurGeographique";
import { localeCourante, Localiser, traduire } from "../i18n";
import { normaliserNomGeographique, resoudreLocalisation } from "../../shared/geographie";

const TYPES_CONTRAT = ["CDI", "CDD", "Stage", "Alternance", "Freelance"];
const MAX_AFFICHEES = 200;

type Onglet = "marche" | "plateforme";

function urlExterneSecurisee(valeur: string): string | null {
  try {
    const url = new URL(valeur);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export default function Offres({
  data,
  offresMarche,
  onConnexion,
}: {
  data: Dataset;
  offresMarche: OffresMarche | null;
  onConnexion: () => void;
}) {
  const [onglet, setOnglet] = useState<Onglet>(
    offresMarche && offresMarche.offres.length > 0 ? "marche" : "plateforme",
  );
  const totalOffresMarche = offresMarche ? offresActives(offresMarche).length : 0;

  return (
    <Localiser>
    <div className="view">
      <div className="view-head">
        <p className="eyebrow">Marché du travail</p>
        <h1 className="h1">Offres d'emploi, de stage et d'alternance</h1>
        <p className="lede">
          Deux sources distinctes : les offres collectées sur ReKrute.com et Emploi.ma, affichées
          avec leur lien d'origine, et les offres publiées par les entreprises vérifiées de la
          plateforme.
        </p>
      </div>

      <div className="tabs" role="tablist" aria-label="Sources des offres">
        <button
          role="tab"
          aria-selected={onglet === "marche"}
          className={onglet === "marche" ? "active" : ""}
          onClick={() => setOnglet("marche")}
        >
          Offres du marché{offresMarche ? ` (${fr.format(totalOffresMarche)})` : ""}
        </button>
        <button
          role="tab"
          aria-selected={onglet === "plateforme"}
          className={onglet === "plateforme" ? "active" : ""}
          onClick={() => setOnglet("plateforme")}
        >
          Offres de la plateforme
        </button>
      </div>

      <div style={{ marginTop: 18 }}>
        {onglet === "marche" ? (
          <Marche data={data} offresMarche={offresMarche} />
        ) : (
          <Plateforme data={data} onConnexion={onConnexion} />
        )}
      </div>
    </div>
    </Localiser>
  );
}

function Marche({ data, offresMarche }: { data: Dataset; offresMarche: OffresMarche | null }) {
  const [q, setQ] = useState("");
  const [ville, setVille] = useState("");
  const [source, setSource] = useState("");
  const [selection, setSelection] = useState<OffreMarche | null>(null);

  const offres = offresMarche ? offresActives(offresMarche) : [];
  const archivees = offresMarche ? offresArchivees(offresMarche) : [];
  const urlSelection = selection ? urlExterneSecurisee(selection.url) : null;

  const villes = useMemo(() => {
    const compte = new Map<string, { cle: string; libelle: string; nb: number }>();
    for (const offre of offres) {
      const villeBrute = offre.ville.trim();
      if (!villeBrute) continue;

      const villeCanonique = resoudreLocalisation(offre.province, villeBrute)?.ville;
      const libelle = villeCanonique ?? villeBrute;
      const cle = normaliserNomGeographique(libelle);
      if (!cle) continue;

      const groupe = compte.get(cle);
      if (groupe) {
        groupe.nb += 1;
        if (villeCanonique) groupe.libelle = villeCanonique;
      } else {
        compte.set(cle, { cle, libelle, nb: 1 });
      }
    }

    return [...compte.values()]
      .sort((a, b) => b.nb - a.nb || a.libelle.localeCompare(b.libelle, "fr"));
  }, [offres]);
  const sources = useMemo(() => {
    const compte = new Map<string, number>();
    for (const offre of offres) compte.set(offre.source, (compte.get(offre.source) ?? 0) + 1);
    return [...compte.entries()]
      .map(([libelle, nb]) => ({ libelle, nb }))
      .sort((a, b) => b.nb - a.nb || a.libelle.localeCompare(b.libelle, "fr"));
  }, [offres]);

  const filtrees = useMemo(() => {
    const terme = q.trim().toLowerCase();
    return offres.filter((o) => {
      if (ville && normaliserNomGeographique(o.ville) !== ville) return false;
      if (source && o.source !== source) return false;
      if (!terme) return true;
      return (
        o.titre.toLowerCase().includes(terme) ||
        o.entreprise.toLowerCase().includes(terme) ||
        o.ville.toLowerCase().includes(terme) ||
        o.province.toLowerCase().includes(terme)
      );
    });
  }, [offres, q, ville, source]);

  const affichees = filtrees.slice(0, MAX_AFFICHEES);
  const entreprises = useMemo(
    () => new Set(offres.map((o) => o.entreprise).filter(Boolean)).size,
    [offres],
  );
  const nouvelles = offres.filter((offre) =>
    estNouvelleOffre(offre, offresMarche?.meta.collecte_le ?? ""),
  ).length;

  if (!offresMarche || (offres.length === 0 && archivees.length === 0)) {
    return (
      <Localiser>
      <Card title="Collecte du marché" sub="ReKrute.com et Emploi.ma">
        <Empty>
          Aucune collecte n'est encore importée. Déposez le fichier{" "}
          <code>offres_TTA_finales.csv</code> dans <code>data_raw/</code>, puis lancez{" "}
          <code>npm run data:offres</code> : les offres de la région apparaîtront ici avec leur
          source et leur lien d'origine.
        </Empty>
      </Card>
      </Localiser>
    );
  }

  return (
    <Localiser>
    <div className="stack">
      <div className="grid grid-4">
        <div className="card kpi">
          <div className="kpi-label">{traduire("Total des offres actives")}</div>
          <div className="kpi-value">{fr.format(offres.length)}</div>
          <div className="kpi-foot">
            {traduire("Mise à jour le")} {offresMarche.meta.collecte_le}
            {nouvelles > 0
              ? ` · ${nouvelles} ${traduire(nouvelles > 1 ? "nouvelles" : "nouvelle")}`
              : ""}
          </div>
          <div className="kpi-foot">
            {fr.format(archivees.length)} {traduire("annonces archivées ou à vérifier")}
          </div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Entreprises citées</div>
          <div className="kpi-value">{fr.format(entreprises)}</div>
          <div className="kpi-foot">Renseignées dans l'annonce (surtout ReKrute)</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Villes couvertes</div>
          <div className="kpi-value">{fr.format(villes.length)}</div>
          <div className="kpi-foot">{data.meta.region}</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Sources</div>
          <div className="kpi-value">{sources.length}</div>
          <div className="kpi-foot">{sources.map((s) => s.libelle).join(" · ")}</div>
        </div>
      </div>

      <div className="toolbar">
        <label className="field" style={{ flex: "1 1 240px" }}>
          <span className="field-label">Recherche</span>
          <input
            className="input"
            placeholder="Métier, entreprise, ville…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">Ville</span>
          <select className="select" value={ville} onChange={(e) => setVille(e.target.value)}>
            <option value="">Toutes</option>
            {villes.map((v) => (
              <option key={v.cle} value={v.cle}>
                {v.libelle} ({v.nb})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Source</span>
          <select className="select" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Toutes</option>
            {sources.map((s) => (
              <option key={s.libelle} value={s.libelle}>
                {s.libelle} ({s.nb})
              </option>
            ))}
          </select>
        </label>
        <Badge tone="neutral">
          {fr.format(filtrees.length)} {traduire(filtrees.length === 1 ? "offre" : "offres")}
        </Badge>
      </div>

      <div className="grid grid-main" style={{ alignItems: "start" }}>
        <Card
          title={`${fr.format(filtrees.length)} ${traduire(filtrees.length === 1 ? "offre" : "offres")}`}
          sub={
            filtrees.length > MAX_AFFICHEES
              ? `Affichage des ${MAX_AFFICHEES} premières · affinez la recherche`
              : "Cliquez pour afficher le détail."
          }
          flush
        >
          {filtrees.length === 0 && (
            <Empty>Aucune offre collectée ne correspond à ces critères.</Empty>
          )}
          <div className="list">
            {affichees.map((o) => (
              <button
                key={o.id}
                className={`list-item ${selection?.id === o.id ? "selected" : ""}`}
                onClick={() => setSelection(o)}
              >
                <span className="li-main">
                  <span className="li-title">
                    {o.titre} <Badge tone="low">{o.source}</Badge>
                    <Badge tone={estNouvelleOffre(o, offresMarche.meta.collecte_le) ? "ok" : "neutral"}>
                      {traduire(estNouvelleOffre(o, offresMarche.meta.collecte_le) ? "Nouvelle" : "Déjà connue")}
                    </Badge>
                  </span>
                  <span className="li-sub">
                    {o.entreprise || "Entreprise non précisée"} · {o.ville || "Ville non précisée"}
                    {o.province && o.province !== o.ville ? ` · ${o.province}` : ""}
                    {" · "}{traduire("Publication :")} {o.date_publication || traduire("Date non précisée")}
                  </span>
                </span>
                <span className="li-sub nowrap">
                  {o.origine === "collecte" ? "auto" : "import"}
                </span>
              </button>
            ))}
          </div>
        </Card>

        <Card title={selection ? selection.titre : "Détail de l'offre collectée"}>
          {!selection && <Empty>Sélectionnez une offre dans la liste.</Empty>}
          {selection && (
            <div className="stack">
              <div className="row">
                <Badge tone="low">{selection.source}</Badge>
                <Badge tone={estNouvelleOffre(selection, offresMarche.meta.collecte_le) ? "ok" : "neutral"}>
                  {traduire(estNouvelleOffre(selection, offresMarche.meta.collecte_le) ? "Nouvelle" : "Déjà connue")}
                </Badge>
                {selection.ville && <Badge>{selection.ville}</Badge>}
                {selection.province && <Badge>{selection.province}</Badge>}
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                <strong>{selection.entreprise || "Entreprise non précisée"}</strong>
                {selection.region ? ` · ${selection.region}` : ""}
              </p>
              <p className="small" style={{ margin: 0 }}>
                Référence de collecte : <code>{selection.id}</code>
              </p>
              <p className="small" style={{ margin: 0 }}>
                {traduire("Publication :")} {selection.date_publication || traduire("Date non précisée")}
              </p>
              {urlSelection && (
                <a className="btn primary" href={urlSelection} target="_blank" rel="noopener noreferrer">
                  Voir l'annonce d'origine
                </a>
              )}
            </div>
          )}
        </Card>
      </div>

      {archivees.length > 0 && (
        <Card
          title={`${fr.format(archivees.length)} ${traduire("annonces archivées ou à vérifier")}`}
          sub={traduire("Ces annonces sont conservées, mais exclues du total actif.")}
          flush
        >
          <div className="list">
            {archivees.slice(0, MAX_AFFICHEES).map((offre) => {
              const url = urlExterneSecurisee(offre.url);
              return (
                <div key={offre.id} className="list-item">
                  <span className="li-main">
                    <span className="li-title">
                      {offre.titre} <Badge tone="warn">{traduire("À vérifier")}</Badge>
                      <Badge tone="low">{offre.source}</Badge>
                    </span>
                    <span className="li-sub">
                      {offre.entreprise || "Entreprise non précisée"} · {offre.ville || "Ville non précisée"}
                      {" · "}{traduire("Publication :")} {offre.date_publication || traduire("Date non précisée")}
                    </span>
                  </span>
                  {url && (
                    <a className="li-sub nowrap" href={url} target="_blank" rel="noopener noreferrer">
                      {traduire("Voir la source")}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

    </div>
    </Localiser>
  );
}

function Plateforme({ data, onConnexion }: { data: Dataset; onConnexion: () => void }) {
  const { session } = useSession();
  const [offres, setOffres] = useState<Offre[]>([]);
  const [chargement, setChargement] = useState(true);
  const [q, setQ] = useState("");
  const [ville, setVille] = useState("");
  const [province, setProvince] = useState("");
  const [secteur, setSecteur] = useState("");
  const [type, setType] = useState("");
  const [selection, setSelection] = useState<Offre | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [dejaPostule, setDejaPostule] = useState(false);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const { offres: liste } = await api.offres({ q, ville, province, secteur, type });
      setOffres(liste);
      setSelection((actuelle) => (actuelle ? liste.find((o) => o.id === actuelle.id) ?? null : null));
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible de charger les offres.");
    } finally {
      setChargement(false);
    }
  }, [q, ville, province, secteur, type]);

  useEffect(() => {
    void charger();
  }, [charger]);

  useEffect(() => {
    if (!selection) {
      setDejaPostule(false);
      return;
    }
    let actif = true;
    api
      .offre(selection.id)
      .then((r) => {
        if (actif) setDejaPostule(!!r.candidature);
      })
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [selection]);

  const nomSecteur = (code: string) => data.secteurs.find((s) => s.code === code)?.nom ?? code;

  async function postuler() {
    if (!selection) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await api.postuler(selection.id, message);
      setDejaPostule(true);
      setConfirmation("Votre candidature a été transmise à l'entreprise.");
      setMessage("");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Envoi impossible.");
    } finally {
      setEnvoi(false);
    }
  }

  const estCandidat = session?.utilisateur?.role === "candidat";

  return (
    <Localiser>
    <div className="stack">
      <div className="toolbar">
        <label className="field" style={{ flex: "1 1 240px" }}>
          <span className="field-label">Recherche</span>
          <input
            className="input"
            placeholder="Métier, compétence, mot-clé…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <SelecteurGeographique
          idPrefix="filtre-offres"
          provinceLabel="Province ou préfecture"
          villeLabel="Ville ou commune"
          province={province}
          ville={ville}
          required={false}
          onChange={(nouvelleProvince, nouvelleVille) => {
            setProvince(nouvelleProvince);
            setVille(nouvelleVille);
          }}
        />
        <label className="field">
          <span className="field-label">Secteur</span>
          <select className="select" value={secteur} onChange={(e) => setSecteur(e.target.value)}>
            <option value="">Tous</option>
            {data.secteurs.map((s) => (
              <option key={s.code} value={s.code}>
                {s.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Contrat</span>
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Tous</option>
            {TYPES_CONTRAT.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      {erreur && <p className="small error-text" role="alert">{erreur}</p>}

      <div className="grid grid-main" style={{ alignItems: "start" }}>
        <Card
          title={`${offres.length} ${traduire(offres.length === 1 ? "offre" : "offres")}`}
          sub="Publiées par les entreprises vérifiées. Cliquez pour afficher le détail."
          flush
        >
          {chargement && <Empty>Chargement des offres…</Empty>}
          {!chargement && offres.length === 0 && (
            <Empty>
              Aucune offre ne correspond à ces critères. Les entreprises vérifiées n'ont pas encore
              publié dans ce périmètre.
            </Empty>
          )}
          <div className="list">
            {offres.map((o) => (
              <button
                key={o.id}
                className={`list-item ${selection?.id === o.id ? "selected" : ""}`}
                onClick={() => {
                  setSelection(o);
                  setConfirmation(null);
                }}
              >
                <span className="li-main">
                  <span className="li-title">
                    {o.titre} <Badge tone="low">{o.typeContrat}</Badge>
                  </span>
                  <span className="li-sub">
                    {o.entreprise?.nom ?? "Entreprise"} · {o.ville || "Ville non précisée"}
                    {o.secteur ? ` · ${nomSecteur(o.secteur)}` : ""}
                  </span>
                </span>
                <span className="li-sub nowrap">{new Date(o.creeLe).toLocaleDateString(localeCourante())}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card title={selection ? selection.titre : "Détail de l'offre"}>
          {!selection && <Empty>Sélectionnez une offre dans la liste.</Empty>}
          {selection && (
            <div className="stack">
              <div className="row">
                <Badge tone="low">{selection.typeContrat}</Badge>
                {selection.ville && <Badge>{selection.ville}</Badge>}
                {selection.niveauRequis && <Badge>{selection.niveauRequis}</Badge>}
                {selection.experienceMin > 0 && <Badge>{selection.experienceMin} an(s)</Badge>}
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                <strong>{selection.entreprise?.nom}</strong>
                {selection.entreprise?.secteur ? ` · ${nomSecteur(selection.entreprise.secteur)}` : ""}
              </p>
              <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{selection.description || "Pas de description."}</p>

              {selection.competences.length > 0 && (
                <div>
                  <p className="field-label">Compétences attendues</p>
                  <div className="chips">
                    {selection.competences.map((c) => (
                      <span className="chip" key={c}>
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selection.salaire && (
                <p className="small" style={{ margin: 0 }}>
                  Rémunération indiquée : <strong>{selection.salaire}</strong>
                </p>
              )}

              {confirmation && <p className="small muted" role="status">{confirmation}</p>}

              {!estCandidat && (
                <div className="stack">
                  {!session?.utilisateur && (
                    <button className="btn primary" onClick={onConnexion}>
                      Se connecter
                    </button>
                  )}
                </div>
              )}

              {estCandidat && dejaPostule && (
                <p className="small muted" role="status">Vous avez déjà postulé à cette offre.</p>
              )}

              {estCandidat && !dejaPostule && (
                <div className="stack">
                  <label className="field">
                    <span className="field-label">Message à l'entreprise (facultatif)</span>
                    <textarea
                      className="input"
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Précisez ce qui motive votre candidature."
                    />
                  </label>
                  <button className="btn primary" onClick={postuler} disabled={envoi}>
                    {envoi ? "Envoi…" : "Postuler à cette offre"}
                  </button>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
    </Localiser>
  );
}
