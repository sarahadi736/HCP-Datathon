import { useCallback, useEffect, useState } from "react";
import { api, ErreurApi, type CompteAdmin, type Entreprise, type Role } from "../api";
import { useSession } from "../session";
import { Badge, Card, Empty, Kpi } from "../components/ui";
import { Avatar, Icon } from "../components/Icons";
import { Localiser, localeCourante, traduire } from "../i18n";

type EntrepriseAdmin = Entreprise & { email: string; creeLe: string };
type RoleModifiable = Exclude<Role, "admin">;

const LABELS_ROLE: Record<Role, string> = {
  candidat: "Candidat",
  recruteur: "Recruteur",
  admin: "Administrateur",
};

export default function EspaceAdmin() {
  const { session, rafraichir } = useSession();
  const [entreprises, setEntreprises] = useState<EntrepriseAdmin[]>([]);
  const [comptes, setComptes] = useState<CompteAdmin[]>([]);
  const [rechercheCompte, setRechercheCompte] = useState("");
  const [rolesChoisis, setRolesChoisis] = useState<Record<string, RoleModifiable>>({});
  const [stats, setStats] = useState<{
    comptes: Record<string, number>;
    offres: Record<string, number>;
    entreprises: Record<string, number>;
    candidatures: number;
  } | null>(null);
  const [filtre, setFiltre] = useState("en_attente");
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [motifs, setMotifs] = useState<Record<string, string>>({});
  const [photoEnvoi, setPhotoEnvoi] = useState(false);

  const charger = useCallback(async () => {
    try {
      const [liste, statistiques, utilisateurs] = await Promise.all([
        api.entreprisesAdmin(filtre),
        api.statistiquesAdmin(),
        api.utilisateursAdmin(rechercheCompte),
      ]);
      setEntreprises(liste.entreprises);
      setStats(statistiques);
      setComptes(utilisateurs.utilisateurs);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Chargement impossible.");
    }
  }, [filtre, rechercheCompte]);

  useEffect(() => {
    void charger();
  }, [charger]);

  async function appliquerRole(compte: CompteAdmin, role: RoleModifiable) {
    setErreur(null);
    try {
      await api.changerRole(compte.id, role);
      setMessage(`${traduire("Rôle de")} ${compte.email}: ${traduire(LABELS_ROLE[role]).toLocaleLowerCase(localeCourante())}.`);
      await charger();
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Changement de rôle impossible.");
    }
  }

  async function decider(id: string, statut: "verifiee" | "refusee") {
    setErreur(null);
    try {
      await api.verifierEntreprise(id, statut, motifs[id] ?? "");
      setMessage(statut === "verifiee" ? "Entreprise vérifiée." : "Entreprise refusée.");
      await charger();
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Action impossible.");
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

  return (
    <Localiser>
    <div className="view">
      <div className="space-greeting">
        <Avatar
          nom="Administration ATNM"
          size={54}
          image={session?.utilisateur?.photo ? "/api/espace/photo" : undefined}
        />
        <div>
          <h1>Recruteurs et vérification</h1>
          <p>
            Consultez les comptes recruteurs, vérifiez l'identité de l'entreprise, puis autorisez la
            publication des offres.
          </p>
        </div>
      </div>

      {message && <p className="small" role="status">{message}</p>}
      {erreur && <p className="small error-text" role="alert">{erreur}</p>}

      <Card title="Photo de profil" sub="JPG, PNG ou WebP, 3 Mo maximum.">
        <div className="photo-profil">
          <Avatar
            nom="Administration ATNM"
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

      <div className="grid grid-4">
        <Kpi label="Comptes" value={`${Object.values(stats?.comptes ?? {}).reduce((a, b) => a + b, 0)}`} foot={`${stats?.comptes.recruteur ?? 0} ${traduire("recruteurs")} · ${stats?.comptes.candidat ?? 0} ${traduire("candidats")}`} />
        <Kpi label="Entreprises vérifiées" value={`${stats?.entreprises.verifiee ?? 0}`} foot={`${stats?.entreprises.en_attente ?? 0} ${traduire("en attente")}`} />
        <Kpi label="Offres publiées" value={`${stats?.offres.publiee ?? 0}`} foot={`${stats?.offres.cloturee ?? 0} ${traduire("clôturée(s)")}`} />
        <Kpi label="Candidatures" value={`${stats?.candidatures ?? 0}`} foot="Toutes offres confondues" />
      </div>

      <div className="row">
        {[
          ["en_attente", "En attente"],
          ["verifiee", "Vérifiées"],
          ["refusee", "Refusées"],
          ["", "Toutes"],
        ].map(([cle, label]) => (
          <button key={cle || "toutes"} className={`chip ${filtre === cle ? "active" : ""}`} onClick={() => setFiltre(cle)}>
            {label}
          </button>
        ))}
      </div>

      <Card title="Entreprises et recruteurs" sub="Vérifier l'identifiant légal et le représentant avant validation." flush>
        {entreprises.length === 0 ? (
          <Empty>Aucune entreprise dans cette catégorie.</Empty>
        ) : (
          <div className="stack" style={{ padding: 16 }}>
            {entreprises.map((e) => (
              <div key={e.id} className="exp-card">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div>
                    <div className="strong">{e.nom}</div>
                    <div className="small muted">
                      {e.secteur || "Secteur non précisé"} · {e.ville || "Ville non précisée"} · {e.email}
                    </div>
                  </div>
                  <Badge tone={e.statut === "verifiee" ? "ok" : e.statut === "refusee" ? "critical" : "warn"}>
                    {e.statut === "verifiee" ? "Vérifiée" : e.statut === "refusee" ? "Refusée" : "En attente"}
                  </Badge>
                </div>
                <div className="form-2" style={{ marginTop: 10 }}>
                  <div className="small"><span className="muted">ICE :</span> {e.identifiantLegal || "—"}</div>
                  <div className="small"><span className="muted">Représentant :</span> {e.representant || "—"}</div>
                  <div className="small"><span className="muted">Téléphone :</span> {e.telephone || "—"}</div>
                  <div className="small"><span className="muted">Inscrite le :</span> {new Date(e.creeLe).toLocaleDateString(localeCourante())}</div>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <input
                    className="input grow"
                    placeholder="Motif (obligatoire en cas de refus)"
                    value={motifs[e.id] ?? ""}
                    onChange={(ev) => setMotifs({ ...motifs, [e.id]: ev.target.value })}
                  />
                  <button className="btn primary" onClick={() => decider(e.id, "verifiee")}>Vérifier</button>
                  <button className="btn danger" onClick={() => decider(e.id, "refusee")}>Refuser</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Comptes de la plateforme"
        sub="Les comptes administrateur sont gérés par provisionnement serveur ; les changements de rôle des autres comptes sont journalisés."
        flush
      >
        <div style={{ padding: 16 }}>
          <div className="row" style={{ marginBottom: 10 }}>
            <input
              className="input grow"
              placeholder="Rechercher un email…"
              value={rechercheCompte}
              onChange={(e) => setRechercheCompte(e.target.value)}
            />
            <button className="btn" onClick={() => void charger()}>Rechercher</button>
          </div>
          {comptes.length === 0 ? (
            <Empty>Aucun compte.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Rôle actuel</th>
                    <th>Inscrit le</th>
                    <th>Nouveau rôle</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {comptes.map((c) => {
                    const choisi = rolesChoisis[c.id] ?? c.role;
                    const soiMeme = c.id === session?.utilisateur?.id;
                    return (
                      <tr key={c.id}>
                        <td className="strong">
                          {c.email}
                          {soiMeme && <span className="small muted"> (vous)</span>}
                        </td>
                        <td>
                          <Badge tone={c.role === "admin" ? "ok" : "neutral"}>{LABELS_ROLE[c.role]}</Badge>
                        </td>
                        <td className="nowrap">{new Date(c.creeLe).toLocaleDateString(localeCourante())}</td>
                        <td>
                          {c.role === "admin" ? (
                            <span className="small muted">Provisionnement serveur uniquement</span>
                          ) : (
                            <select
                              className="select"
                              value={choisi}
                              disabled={soiMeme}
                              onChange={(e) =>
                                setRolesChoisis({
                                  ...rolesChoisis,
                                  [c.id]: e.target.value as RoleModifiable,
                                })
                              }
                            >
                              {(["candidat", "recruteur"] as const).map((r) => (
                                <option key={r} value={r}>{LABELS_ROLE[r]}</option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td>
                          <button
                            className="btn"
                            disabled={soiMeme || c.role === "admin" || choisi === c.role}
                            onClick={() => void appliquerRole(c, choisi)}
                          >
                            Appliquer
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

    </div>
    </Localiser>
  );
}
