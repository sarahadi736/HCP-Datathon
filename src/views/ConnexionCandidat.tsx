import { useState, type FormEvent } from "react";
import { api, ErreurApi, type Role } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";
import { SelecteurGeographique } from "../components/SelecteurGeographique";
import { Localiser } from "../i18n";

type Mode = "connexion" | "inscription";

export default function ConnexionCandidat({
  onConnecte,
  onVersRecruteur,
  modeInitial = "connexion",
}: {
  onConnecte: (role: Role) => void;
  onVersRecruteur: () => void;
  modeInitial?: Mode;
}) {
  const { rafraichir } = useSession();
  const [mode, setMode] = useState<Mode>(modeInitial);
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [province, setProvince] = useState("");
  const [ville, setVille] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      if (mode === "connexion") {
        const { utilisateur } = await api.connexion(email, motDePasse);
        await rafraichir();
        onConnecte(utilisateur.role);
      } else {
        const { utilisateur } = await api.inscription({
          role: "candidat",
          email,
          motDePasse,
          prenom,
          nom,
          province,
          ville,
        });
        await rafraichir();
        onConnecte(utilisateur.role);
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Connexion impossible, réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Localiser>
    <div className="view">
      <div className="connexion">
        <div className="connexion-visuel">
          <span className="hero-kicker">Espace candidat</span>
          <h2>
            Votre expérience
            <br />
            mérite d'être vue.
          </h2>
          <p>
            Un profil simple, sans diplôme obligatoire, et des entreprises vérifiées de
            Tanger-Tétouan-Al Hoceïma.
          </p>
          <ul>
            <li>
              <Icon name="check" size={16} />
              Aucun diplôme exigé : l'expérience compte.
            </li>
            <li>
              <Icon name="check" size={16} />
              Profil invisible par défaut, partage révocable.
            </li>
            <li>
              <Icon name="check" size={16} />
              Vous ne partagez vos coordonnées qu'avec votre accord.
            </li>
          </ul>
        </div>

        <div className="connexion-carte">
          <div className="tabs">
            <button
              className={mode === "connexion" ? "active" : ""}
              onClick={() => {
                setMode("connexion");
                setErreur(null);
              }}
            >
              Connexion
            </button>
            <button
              className={mode === "inscription" ? "active" : ""}
              onClick={() => {
                setMode("inscription");
                setErreur(null);
              }}
            >
              Inscription
            </button>
          </div>

          <div>
            <h1 className="h1" style={{ fontSize: 24, marginBottom: 4 }}>
              {mode === "connexion" ? "Bon retour" : "Créer mon profil candidat"}
            </h1>
            <p className="card-sub" style={{ fontSize: 13 }}>
              {mode === "connexion"
                ? "Connectez-vous pour retrouver vos candidatures."
                : "Gratuit, sans condition de diplôme, en moins d'une minute."}
            </p>
          </div>

          <form className="stack" onSubmit={soumettre}>
            {mode === "inscription" && (
              <div className="form-2">
                <label className="field">
                  <span className="field-label">Prénom</span>
                  <input className="input" value={prenom} onChange={(e) => setPrenom(e.target.value)} required />
                </label>
                <label className="field">
                  <span className="field-label">Nom</span>
                  <input className="input" value={nom} onChange={(e) => setNom(e.target.value)} required />
                </label>
              </div>
            )}

            {mode === "inscription" && (
              <SelecteurGeographique
                idPrefix="inscription-candidat"
                provinceLabel="Province ou préfecture de résidence"
                villeLabel="Ville ou commune de résidence"
                province={province}
                ville={ville}
                onChange={(nouvelleProvince, nouvelleVille) => {
                  setProvince(nouvelleProvince);
                  setVille(nouvelleVille);
                }}
              />
            )}

            <label className="field">
              <span className="field-label">Adresse email</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Mot de passe</span>
              <input
                className="input"
                type="password"
                autoComplete={mode === "connexion" ? "current-password" : "new-password"}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                minLength={mode === "inscription" ? 8 : undefined}
                required
              />
            </label>

            {erreur && <p className="small error-text" role="alert">{erreur}</p>}

            <button className="btn primary" type="submit" disabled={envoi}>
              {envoi ? "Traitement…" : mode === "connexion" ? "Se connecter" : "Créer mon profil"}
            </button>

          </form>

          <div className="auth-liens">
            <button type="button" className="auth-lien" onClick={onVersRecruteur}>
              Vous recrutez ? <strong>Espace entreprise</strong> →
            </button>
          </div>
        </div>
      </div>
    </div>
    </Localiser>
  );
}
