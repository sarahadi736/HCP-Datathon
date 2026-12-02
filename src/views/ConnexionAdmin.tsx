import { useState, type FormEvent } from "react";
import { api, ErreurApi, type DefiMfa } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";
import { Localiser } from "../i18n";
import EtapeMfa from "../components/EtapeMfa";

export default function ConnexionAdmin({
  onConnecte,
}: {
  onConnecte: (role: "admin") => void;
}) {
  const { rafraichir } = useSession();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [defiMfa, setDefiMfa] = useState<DefiMfa | null>(null);
  const [oubli, setOubli] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setMessage(null);
    setEnvoi(true);
    try {
      if (oubli) {
        const resultat = await api.demanderReinitialisation(email);
        setMessage(resultat.message);
      } else {
        const resultat = await api.connexionAdmin(email, motDePasse);
        if (resultat.mfaRequired || resultat.mfaSetupRequired) {
          setDefiMfa(resultat);
          return;
        }
        if (resultat.utilisateur?.role !== "admin") throw new Error("Réponse de connexion invalide.");
        await rafraichir();
        onConnecte("admin");
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Connexion impossible, réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  async function terminerMfa(reponse: { utilisateur?: { role: string } }) {
    if (reponse.utilisateur?.role !== "admin") {
      setErreur("La réponse de vérification est invalide.");
      return;
    }
    await rafraichir();
    onConnecte("admin");
  }

  return (
    <Localiser>
    <div className="view">
      <div className="auth-admin">
        <div className="auth-admin-carte">
          <div className="auth-admin-entete">
            <span className="auth-admin-icone">
              <Icon name="shield" size={20} />
            </span>
            <div>
              <span className="auth-admin-kicker">ATNM · Administration</span>
              <h1>Console d'administration</h1>
            </div>
          </div>

          <p className="auth-admin-texte">
            Accès réservé aux administrateurs. Vous y vérifiez les entreprises et les recruteurs
            avant leur accès aux profils.
          </p>

          {defiMfa ? (
            <EtapeMfa defi={defiMfa} onComplete={(reponse) => void terminerMfa(reponse)} />
          ) : <form className="stack" onSubmit={soumettre}>
            <label className="field">
              <span className="field-label">Email administrateur</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            {!oubli && <label className="field">
              <span className="field-label">Mot de passe</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                required
              />
            </label>}

            {erreur && <p className="small error-text" role="alert">{erreur}</p>}
            {message && <p className="small" role="status">{message}</p>}

            <button className="btn primary" type="submit" disabled={envoi}>
              {envoi ? "Vérification…" : oubli ? "Envoyer le lien" : "Ouvrir le tableau de bord"}
            </button>
            <button type="button" className="auth-lien" onClick={() => { setOubli(!oubli); setErreur(null); setMessage(null); }}>
              {oubli ? "Retour à la connexion" : "Mot de passe oublié ?"}
            </button>
          </form>
          }

          <div className="auth-admin-note">
            Aucun compte administrateur ne peut être créé depuis cette page. La création est
            réservée au provisionnement serveur (<code>npm run admin:create</code>).
          </div>
        </div>
      </div>
    </div>
    </Localiser>
  );
}
