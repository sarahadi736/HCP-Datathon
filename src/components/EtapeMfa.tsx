import { useState, type FormEvent } from "react";
import { api, ErreurApi, type DefiMfa, type ReponseAuth } from "../api";

export default function EtapeMfa({
  defi,
  onComplete,
}: {
  defi: DefiMfa;
  onComplete: (reponse: ReponseAuth) => void;
}) {
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [reponse, setReponse] = useState<ReponseAuth | null>(null);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      const resultat = defi.mfaSetupRequired
        ? await api.confirmerActivationMfa(defi.setupToken ?? "", code.trim())
        : await api.verifierConnexionMfa(defi.challengeToken ?? "", code.trim());
      if (resultat.codesRecuperation?.length) setReponse(resultat);
      else onComplete(resultat);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Vérification impossible. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  if (reponse?.codesRecuperation) {
    return (
      <section className="card">
        <div className="card-body stack">
          <h2 className="h1">Enregistrez vos codes de récupération</h2>
          <p>Chaque code ne peut servir qu’une fois. Conservez-les hors de cet appareil : ils ne seront plus affichés.</p>
          <pre className="mfa-recovery-codes">{reponse.codesRecuperation.join("\n")}</pre>
          <button className="btn primary" type="button" onClick={() => onComplete(reponse)}>
            J’ai enregistré mes codes
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <form className="card-body stack" onSubmit={soumettre}>
        <h2 className="h1">{defi.mfaSetupRequired ? "Sécurisez votre compte avec la MFA" : "Vérification en deux étapes"}</h2>
        {defi.mfaSetupRequired ? (
          <>
            <p>Dans votre application d’authentification, ajoutez ce compte avec la clé ou l’URI :</p>
            <label className="field">
              <span className="field-label">Clé de configuration</span>
              <input className="input" readOnly value={defi.secret ?? ""} />
            </label>
            <p className="small muted" style={{ overflowWrap: "anywhere" }}>{defi.otpauthUri}</p>
          </>
        ) : (
          <p>Saisissez le code à 6 chiffres de votre application, ou un code de récupération.</p>
        )}
        <label className="field">
          <span className="field-label">Code de vérification</span>
          <input
            className="input"
            autoComplete="one-time-code"
            inputMode="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            maxLength={24}
          />
        </label>
        {erreur && <p className="small error-text" role="alert">{erreur}</p>}
        <button className="btn primary" disabled={envoi}>
          {envoi ? "Vérification…" : defi.mfaSetupRequired ? "Activer la MFA" : "Vérifier"}
        </button>
      </form>
    </section>
  );
}
