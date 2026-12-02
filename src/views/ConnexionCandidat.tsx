import { useState, type FormEvent } from "react";
import { api, ErreurApi, type DefiMfa, type Role } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";
import { SelecteurGeographique } from "../components/SelecteurGeographique";
import { Localiser } from "../i18n";
import EtapeMfa from "../components/EtapeMfa";

type Mode = "connexion" | "inscription" | "oubli";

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
  const [message, setMessage] = useState<string | null>(null);
  const [defiMfa, setDefiMfa] = useState<DefiMfa | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setMessage(null);
    setEnvoi(true);
    try {
      if (mode === "oubli") {
        const resultat = await api.demanderReinitialisation(email);
        setMessage(resultat.message);
      } else if (mode === "connexion") {
        const resultat = await api.connexion(email, motDePasse);
        if (resultat.mfaRequired || resultat.mfaSetupRequired) {
          setDefiMfa(resultat);
          return;
        }
        if (!resultat.utilisateur) throw new Error("Réponse de connexion invalide.");
        await rafraichir();
        onConnecte(resultat.utilisateur.role);
      } else {
        await api.inscription({
          role: "candidat",
          email,
          motDePasse,
          prenom,
          nom,
          province,
          ville,
        });
        setMessage("Compte créé. Consultez votre e-mail et confirmez votre adresse avant de vous connecter.");
        setMode("connexion");
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Connexion impossible, réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  async function renvoyerVerification() {
    setErreur(null);
    setMessage(null);
    try {
      const resultat = await api.renvoyerVerification(email);
      setMessage(resultat.message);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible d’envoyer le lien.");
    }
  }

  async function terminerMfa(reponse: { utilisateur?: { role: Role } }) {
    if (!reponse.utilisateur) {
      setErreur("La réponse de vérification est invalide.");
      return;
    }
    await rafraichir();
    onConnecte(reponse.utilisateur.role);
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
          {!defiMfa && mode !== "oubli" && <div className="tabs">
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
          </div>}

          {!defiMfa && <div>
            <h1 className="h1" style={{ fontSize: 24, marginBottom: 4 }}>
              {mode === "connexion" ? "Bon retour" : mode === "oubli" ? "Réinitialiser mon mot de passe" : "Créer mon profil candidat"}
            </h1>
            <p className="card-sub" style={{ fontSize: 13 }}>
              {mode === "connexion"
                ? "Connectez-vous pour retrouver vos candidatures."
                : mode === "oubli"
                  ? "Nous vous enverrons un lien si un compte correspond à cette adresse."
                  : "Gratuit, sans condition de diplôme, en moins d'une minute."}
            </p>
          </div>}

          {defiMfa ? (
            <EtapeMfa defi={defiMfa} onComplete={(reponse) => void terminerMfa(reponse)} />
          ) : <form className="stack" onSubmit={soumettre}>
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

            {mode !== "oubli" && <label className="field">
              <span className="field-label">Mot de passe</span>
              <input
                className="input"
                type="password"
                autoComplete={mode === "connexion" ? "current-password" : "new-password"}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                minLength={mode === "inscription" ? 12 : undefined}
                maxLength={mode === "inscription" ? 128 : undefined}
                required
              />
            </label>}

            {erreur && <p className="small error-text" role="alert">{erreur}</p>}
            {message && <p className="small" role="status">{message}</p>}

            <button className="btn primary" type="submit" disabled={envoi}>
              {envoi ? "Traitement…" : mode === "connexion" ? "Se connecter" : mode === "oubli" ? "Envoyer le lien" : "Créer mon profil"}
            </button>
            {mode === "connexion" && (
              <>
                <button type="button" className="auth-lien" onClick={() => { setMode("oubli"); setErreur(null); setMessage(null); }}>
                  Mot de passe oublié ?
                </button>
                {erreur && <button type="button" className="auth-lien" onClick={() => void renvoyerVerification()}>
                  Renvoyer le lien de vérification
                </button>}
              </>
            )}
            {mode === "oubli" && <button type="button" className="auth-lien" onClick={() => { setMode("connexion"); setErreur(null); setMessage(null); }}>
              Retour à la connexion
            </button>}
          </form>}

          {!defiMfa && <div className="auth-liens">
            <button type="button" className="auth-lien" onClick={onVersRecruteur}>
              Vous recrutez ? <strong>Espace entreprise</strong> →
            </button>
          </div>}
        </div>
      </div>
    </div>
    </Localiser>
  );
}
