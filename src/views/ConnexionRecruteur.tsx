import { useState, type FormEvent } from "react";
import { api, ErreurApi, type DefiMfa, type Role } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";
import { SelecteurGeographique } from "../components/SelecteurGeographique";
import { Localiser } from "../i18n";
import EtapeMfa from "../components/EtapeMfa";

type Mode = "connexion" | "inscription" | "oubli";

export default function ConnexionRecruteur({
  onConnecte,
  onVersCandidat,
  modeInitial = "connexion",
}: {
  onConnecte: (role: Role) => void;
  onVersCandidat: () => void;
  modeInitial?: Mode;
}) {
  const { rafraichir } = useSession();
  const [mode, setMode] = useState<Mode>(modeInitial);
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [nomEntreprise, setNomEntreprise] = useState("");
  const [representant, setRepresentant] = useState("");
  const [province, setProvince] = useState("");
  const [ville, setVille] = useState("");
  const [adresse, setAdresse] = useState("");
  const [identifiantLegal, setIdentifiantLegal] = useState("");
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
          role: "recruteur",
          email,
          motDePasse,
          nomEntreprise,
          province,
          ville,
          adresse,
          identifiantLegal,
          representant,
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
      <div className="auth-recruteur">
        <div className="auth-recruteur-head">
          <span className="hero-kicker" style={{ color: "#9fe3c9" }}>
            Espace entreprise
          </span>
          <h1>Recrutez dans le Nord du Maroc</h1>
          <p>
            Publiez vos offres, consultez les profils de la région et suivez vos candidatures.
            Votre entreprise est vérifiée avant l'ouverture de la recherche de profils.
          </p>
        </div>

        <div className="auth-recruteur-carte">
          <div className="auth-recruteur-form">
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
                Inscrire mon entreprise
              </button>
            </div>}

            {!defiMfa && <div>
              <h2 className="h1" style={{ fontSize: 22, marginBottom: 4 }}>
                {mode === "connexion" ? "Connexion entreprise" : mode === "oubli" ? "Réinitialiser mon mot de passe" : "Créer le compte de l'entreprise"}
              </h2>
              <p className="card-sub" style={{ fontSize: 13 }}>
                {mode === "connexion"
                  ? "Accédez à vos offres et à vos candidatures."
                  : mode === "oubli"
                    ? "Nous vous enverrons un lien si un compte correspond à cette adresse."
                    : "Le compte est rattaché à l'entreprise, pas à un simple profil personnel."}
              </p>
            </div>}

            {defiMfa ? (
              <EtapeMfa defi={defiMfa} onComplete={(reponse) => void terminerMfa(reponse)} />
            ) : <form className="stack" onSubmit={soumettre}>
              {mode === "inscription" && (
                <>
                  <label className="field">
                    <span className="field-label">Nom de l'entreprise</span>
                    <input
                      className="input"
                      value={nomEntreprise}
                      onChange={(e) => setNomEntreprise(e.target.value)}
                      required
                    />
                  </label>
                  <div className="form-2">
                    <label className="field">
                      <span className="field-label">Représentant</span>
                      <input
                        className="input"
                        value={representant}
                        onChange={(e) => setRepresentant(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Identifiant légal (ICE)</span>
                      <input
                        className="input"
                        value={identifiantLegal}
                        onChange={(e) => setIdentifiantLegal(e.target.value)}
                        placeholder="Facultatif à l'inscription"
                      />
                    </label>
                  </div>
                  <SelecteurGeographique
                    idPrefix="inscription-entreprise"
                    provinceLabel="Province ou préfecture d’implantation"
                    villeLabel="Ville ou commune d’implantation"
                    province={province}
                    ville={ville}
                    onChange={(nouvelleProvince, nouvelleVille) => {
                      setProvince(nouvelleProvince);
                      setVille(nouvelleVille);
                    }}
                  />
                  <label className="field">
                    <span className="field-label">Adresse professionnelle</span>
                    <input
                      className="input"
                      autoComplete="street-address"
                      value={adresse}
                      onChange={(e) => setAdresse(e.target.value)}
                    />
                  </label>
                </>
              )}

              <label className="field">
                <span className="field-label">Adresse email professionnelle</span>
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
                {envoi
                  ? "Traitement…"
                  : mode === "connexion"
                    ? "Se connecter"
                    : mode === "oubli"
                      ? "Envoyer le lien"
                      : "Créer le compte entreprise"}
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
          </div>

          <aside className="auth-recruteur-aside">
            <h3>Ce qui est demandé</h3>
            <ol>
              <li>
                <span>1</span>
                <div>
                  <strong>Un compte entreprise</strong>
                  <p>Email professionnel et mot de passe.</p>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>Une fiche vérifiable</strong>
                  <p>Nom, province, commune, ICE et représentant légal.</p>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>La validation ATNM</strong>
                  <p>L'administration vérifie l'entreprise avant l'accès aux profils.</p>
                </div>
              </li>
            </ol>
            <div className="auth-recruteur-note">
              <Icon name="shield" size={16} />
              Les candidats ne partagent leurs coordonnées qu'avec leur accord.
            </div>
          </aside>
        </div>

        <div className="auth-recruteur-liens">
          <button type="button" onClick={onVersCandidat}>
            Je cherche un emploi → <strong>Espace candidat</strong>
          </button>
        </div>
      </div>
    </div>
    </Localiser>
  );
}
