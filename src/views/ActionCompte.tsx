import { useState, type FormEvent } from "react";
import { api, ErreurApi } from "../api";
import { Card } from "../components/ui";
import { Localiser } from "../i18n";

export default function ActionCompte({ onConnexion }: { onConnexion: () => void }) {
  const verification = window.location.pathname === "/verify-email";
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setMessage(null);
    if (!token) {
      setErreur("Le lien est invalide ou incomplet.");
      return;
    }
    if (!verification && motDePasse !== confirmation) {
      setErreur("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setEnvoi(true);
    try {
      if (verification) {
        await api.verifierEmail(token);
        setMessage("Adresse e-mail confirmée. Vous pouvez maintenant vous connecter.");
      } else {
        await api.reinitialiserMotDePasse(token, motDePasse);
        setMessage("Mot de passe modifié. Toutes les sessions précédentes ont été fermées.");
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Cette opération est impossible. Demandez un nouveau lien.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Localiser>
      <main className="container" style={{ maxWidth: 620, paddingTop: 64 }}>
        <Card title={verification ? "Confirmer mon adresse e-mail" : "Choisir un nouveau mot de passe"}>
          <form className="stack" onSubmit={soumettre}>
            {verification ? (
              <p>Confirmez votre adresse e-mail pour activer votre compte ATNM.</p>
            ) : (
              <>
                <p>Utilisez 12 à 128 caractères. Les mots de passe courants ou présents dans des fuites sont refusés.</p>
                <label className="field">
                  <span className="field-label">Nouveau mot de passe</span>
                  <input
                    className="input"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span className="field-label">Confirmer le mot de passe</span>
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
              </>
            )}
            {erreur && <p className="small error-text" role="alert">{erreur}</p>}
            {message && <p className="small success-text" role="status">{message}</p>}
            {!message && <button className="btn primary" disabled={envoi}>
              {envoi ? "Vérification…" : verification ? "Confirmer l’adresse" : "Réinitialiser le mot de passe"}
            </button>}
            {message && <button type="button" className="btn primary" onClick={onConnexion}>Se connecter</button>}
          </form>
        </Card>
      </main>
    </Localiser>
  );
}
