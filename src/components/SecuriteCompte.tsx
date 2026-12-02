import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ErreurApi, type DefiMfa, type SessionActive } from "../api";
import { useSession } from "../session";
import { Card } from "./ui";
import EtapeMfa from "./EtapeMfa";
import { localeCourante } from "../i18n";

export default function SecuriteCompte() {
  const { rafraichir } = useSession();
  const [sessions, setSessions] = useState<SessionActive[]>([]);
  const [mfaActive, setMfaActive] = useState(false);
  const [defi, setDefi] = useState<DefiMfa | null>(null);
  const [motDePasse, setMotDePasse] = useState("");
  const [motDePasseActuel, setMotDePasseActuel] = useState("");
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      const [securite, actives] = await Promise.all([api.securiteCompte(), api.sessionsActives()]);
      setMfaActive(securite.mfaActive);
      setSessions(actives.sessions);
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Chargement des paramètres de sécurité impossible.");
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  async function activerMfa(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setMessage(null);
    setChargement(true);
    try {
      setDefi({ mfaSetupRequired: true, ...(await api.activerMfa(motDePasse)) });
      setMotDePasse("");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible de préparer la MFA.");
    } finally {
      setChargement(false);
    }
  }

  async function changerMotDePasse(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setMessage(null);
    if (nouveauMotDePasse !== confirmation) {
      setErreur("Les deux nouveaux mots de passe ne correspondent pas.");
      return;
    }
    setChargement(true);
    try {
      await api.changerMotDePasse(motDePasseActuel, nouveauMotDePasse);
      setMotDePasseActuel("");
      setNouveauMotDePasse("");
      setConfirmation("");
      setMessage("Mot de passe modifié. Toutes les sessions ont été fermées; reconnectez-vous.");
      await rafraichir();
      window.location.assign("/");
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Modification du mot de passe impossible.");
    } finally {
      setChargement(false);
    }
  }

  async function revoquerSession(session: SessionActive) {
    setErreur(null);
    try {
      await api.revoquerSession(session.id);
      await charger();
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Révocation de la session impossible.");
    }
  }

  async function terminerDefi() {
    setDefi(null);
    setMfaActive(true);
    setMessage("La MFA est activée. Enregistrez vos codes de récupération affichés une seule fois.");
    await rafraichir();
    await charger();
  }

  return (
    <div className="stack">
      <Card title="Sécurité du compte" sub="Protégez l’accès à votre compte et à vos données.">
        <div className="stack">
          <p>La MFA ajoute un code temporaire en plus de votre mot de passe à chaque connexion.</p>
          {mfaActive ? (
            <p className="success-text" role="status">Authentification multifacteur activée.</p>
          ) : (
            <form className="stack" onSubmit={activerMfa}>
              <label className="field">
                <span className="field-label">Activer la MFA (application d’authentification)</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  required
                />
              </label>
              <button className="btn" disabled={chargement}>
                {chargement ? "Préparation…" : "Configurer la MFA"}
              </button>
            </form>
          )}
          {defi && <EtapeMfa defi={defi} onComplete={() => void terminerDefi()} />}
        </div>
      </Card>

      <Card title="Changer le mot de passe" sub="12 caractères minimum; les mots de passe compromis ou trop courants sont refusés.">
        <form className="stack" onSubmit={changerMotDePasse}>
          <label className="field">
            <span className="field-label">Mot de passe actuel</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={motDePasseActuel}
              onChange={(e) => setMotDePasseActuel(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Nouveau mot de passe</span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={nouveauMotDePasse}
              onChange={(e) => setNouveauMotDePasse(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Confirmer le nouveau mot de passe</span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              required
            />
          </label>
          <button className="btn" disabled={chargement}>Modifier le mot de passe</button>
        </form>
      </Card>

      <Card title="Sessions actives" sub="Fermez toute session que vous ne reconnaissez pas. Les sessions expirent après 7 jours.">
        <div className="stack">
          {sessions.length === 0 ? <p>Aucune session active.</p> : sessions.map((session) => (
            <div className="row" key={session.id}>
              <div>
                <strong>{session.actuelle ? "Cet appareil" : session.agent || "Navigateur inconnu"}</strong>
                <div className="small muted">
                  Ouverte le {new Date(session.creeLe).toLocaleString(localeCourante())} · expire le{" "}
                  {new Date(session.expireLe).toLocaleString(localeCourante())}
                </div>
              </div>
              {!session.actuelle && (
                <button className="btn danger" type="button" onClick={() => void revoquerSession(session)}>
                  Fermer la session
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>
      {erreur && <p className="small error-text" role="alert">{erreur}</p>}
      {message && <p className="small" role="status">{message}</p>}
    </div>
  );
}
