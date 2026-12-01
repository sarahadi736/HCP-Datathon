import { useEffect, useState, type FormEvent } from "react";
import { api, ErreurApi, type Role } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";
import { Localiser } from "../i18n";

type Mode = "connexion" | "inscription";

export default function ConnexionAdmin({
  onConnecte,
  onVersCandidat,
  onVersRecruteur,
}: {
  onConnecte: (role: Role) => void;
  onVersCandidat: () => void;
  onVersRecruteur: () => void;
}) {
  const { rafraichir } = useSession();
  const [mode, setMode] = useState<Mode>("connexion");
  const [initRequise, setInitRequise] = useState(false);
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  // L'administration n'a pas d'inscription publique : l'initialisation n'est
  // proposée que tant qu'aucun compte administrateur n'existe.
  useEffect(() => {
    api
      .etatAdmin()
      .then((r) => setInitRequise(r.initialisationRequise))
      .catch(() => setInitRequise(false));
  }, []);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      if (mode === "inscription" && initRequise) {
        const { utilisateur } = await api.creerAdminInitial(email, motDePasse);
        await rafraichir();
        setInitRequise(false);
        onConnecte(utilisateur.role);
      } else {
        const { utilisateur } = await api.connexion(email, motDePasse);
        await rafraichir();
        onConnecte(utilisateur.role);
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Connexion impossible, réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  const initialisation = mode === "inscription" && initRequise;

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
            {initialisation
              ? "Aucun administrateur n'existe encore. Ce premier compte ouvrira la console : vérification des recruteurs et des entreprises."
              : "Accès réservé aux administrateurs. Vous y vérifiez les entreprises et les recruteurs avant leur accès aux profils."}
          </p>

          {initRequise && (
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
                Initialisation
              </button>
            </div>
          )}

          <form className="stack" onSubmit={soumettre}>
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

            <label className="field">
              <span className="field-label">Mot de passe</span>
              <input
                className="input"
                type="password"
                autoComplete={initialisation ? "new-password" : "current-password"}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                minLength={initialisation ? 8 : undefined}
                required
              />
            </label>

            {erreur && <p className="small error-text" role="alert">{erreur}</p>}

            <button className="btn primary" type="submit" disabled={envoi}>
              {envoi
                ? "Traitement…"
                : initialisation
                  ? "Créer l'administrateur"
                  : "Ouvrir la console"}
            </button>
          </form>

          <div className="auth-admin-note">
            {initialisation ? (
              <>L'opération est journalisée et l'initialisation ne sera plus proposée ensuite.</>
            ) : (
              <>
                Aucune inscription publique. Le compte est créé par la plateforme
                (<code>npm run admin:create</code>) ou nommé par un administrateur en place.
              </>
            )}
          </div>

          <div className="auth-admin-liens">
            <button type="button" onClick={onVersCandidat}>
              Espace candidat
            </button>
            <button type="button" onClick={onVersRecruteur}>
              Espace entreprise
            </button>
          </div>
        </div>
      </div>
    </div>
    </Localiser>
  );
}
