import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ErreurApi, type BrouillonAssistant, type MessageAssistant, type ReponseAssistant } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";

type MessageAffiche = MessageAssistant & {
  result?: ReponseAssistant;
  language?: ReponseAssistant["language"];
};
type LangueVocale = "fr-FR" | "ar-MA" | "darija";

interface AlternativeVocale {
  transcript: string;
}

interface ResultatVocal {
  0: AlternativeVocale;
  length: number;
}

interface EvenementResultatVocal extends Event {
  results: ArrayLike<ResultatVocal>;
}

interface EvenementErreurVocale extends Event {
  error: string;
}

interface ReconnaissanceVocale {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: EvenementResultatVocal) => void) | null;
  onerror: ((event: EvenementErreurVocale) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type ConstructeurReconnaissance = new () => ReconnaissanceVocale;
type FenetreVocale = Window & {
  SpeechRecognition?: ConstructeurReconnaissance;
  webkitSpeechRecognition?: ConstructeurReconnaissance;
};

const MESSAGE_INITIAL: MessageAffiche = {
  role: "assistant",
  content: "Bonjour ! Je peux vous aider à explorer les métiers, les formations et les offres disponibles dans la région. Vous pouvez aussi lancer un diagnostic professionnel.",
};

const BROUILLON_VIDE: BrouillonAssistant = {};

function urlExterneSecurisee(valeur: string): string | null {
  try {
    const url = new URL(valeur);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export default function Assistant({ onConnexion }: { onConnexion: () => void }) {
  const { session, rafraichir } = useSession();
  const [messages, setMessages] = useState<MessageAffiche[]>([MESSAGE_INITIAL]);
  const [brouillon, setBrouillon] = useState<BrouillonAssistant>(BROUILLON_VIDE);
  const [saisie, setSaisie] = useState("");
  const [consentement, setConsentement] = useState(false);
  const [diagnosticActif, setDiagnosticActif] = useState(false);
  const [pretAConfirmer, setPretAConfirmer] = useState(false);
  const [langueVocale, setLangueVocale] = useState<LangueVocale>("fr-FR");
  const [envoi, setEnvoi] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [messageProfil, setMessageProfil] = useState<string | null>(null);
  const reconnaissance = useRef<ReconnaissanceVocale | null>(null);
  const zoneMessages = useRef<HTMLDivElement | null>(null);
  const profilCandidat = session?.utilisateur?.role === "candidat" ? session.profil : null;

  useEffect(() => {
    zoneMessages.current?.scrollTo({ top: zoneMessages.current.scrollHeight, behavior: "smooth" });
  }, [messages, envoi]);

  useEffect(() => () => {
    reconnaissance.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  async function envoyer(texteUtilisateur: string, diagnosticEnCours = diagnosticActif) {
    const contenu = texteUtilisateur.trim();
    if (!contenu || envoi) return;
    if (!consentement) {
      setErreur("Cochez d'abord votre accord pour envoyer les messages à Gemini.");
      return;
    }

    const messageUtilisateur: MessageAffiche = { role: "user", content: contenu };
    const conversation: MessageAffiche[] = [...messages, messageUtilisateur].slice(-40);
    setMessages(conversation);
    setSaisie("");
    setErreur(null);
    setMessageProfil(null);
    setPretAConfirmer(false);
    setEnvoi(true);
    try {
      const resultat = await api.assistant({
        messages: conversation.map(({ role, content }) => ({ role, content })).slice(-20),
        profileDraft: brouillon,
        diagnosticActive: diagnosticEnCours,
        consentGemini: true,
      });
      setBrouillon((actuel) => ({ ...actuel, ...resultat.draft, ...resultat.profilePatch }));
      setPretAConfirmer(resultat.readyForConfirmation);
      const messageAssistant: MessageAffiche = {
        role: "assistant",
        content: resultat.reply,
        result: resultat,
        language: resultat.language,
      };
      setMessages((actuels) => [...actuels, messageAssistant].slice(-40));
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible de joindre l'assistant.");
    } finally {
      setEnvoi(false);
    }
  }

  function demarrerDiagnostic() {
    setDiagnosticActif(true);
    setPretAConfirmer(false);
    void envoyer("Je souhaite faire un diagnostic professionnel. Pose-moi les questions une par une.", true);
  }

  function demarrerReconnaissance() {
    const fenetre = window as FenetreVocale;
    const Constructeur = fenetre.SpeechRecognition ?? fenetre.webkitSpeechRecognition;
    if (!Constructeur) {
      setErreur("La reconnaissance vocale n'est pas prise en charge par ce navigateur. Vous pouvez écrire votre message.");
      return;
    }
    setErreur(null);
    const instance = new Constructeur();
    instance.lang = langueVocale === "darija" ? "ar-MA" : langueVocale;
    instance.interimResults = true;
    instance.maxAlternatives = 1;
    instance.onresult = (event) => {
      let transcription = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const resultat = event.results[index];
        if (resultat?.[0]?.transcript) transcription += resultat[0].transcript;
      }
      if (transcription) setSaisie(transcription.trim());
    };
    instance.onerror = (event) => {
      const messagesErreur: Record<string, string> = {
        "not-allowed": "L'accès au microphone est refusé. Autorisez-le dans les paramètres du navigateur.",
        "audio-capture": "Aucun microphone utilisable n'a été détecté.",
        "no-speech": "Aucune parole détectée. Réessayez dans un endroit moins bruyant.",
        "language-not-supported": "Cette langue n'est pas prise en charge par la reconnaissance vocale de votre navigateur.",
      };
      setErreur(messagesErreur[event.error] ?? "La reconnaissance vocale a échoué. Vous pouvez écrire votre message.");
    };
    instance.onend = () => {
      setEcoute(false);
      reconnaissance.current = null;
    };
    reconnaissance.current = instance;
    setEcoute(true);
    try {
      instance.start();
    } catch {
      setEcoute(false);
      reconnaissance.current = null;
      setErreur("Impossible de démarrer le microphone. Vérifiez les autorisations du navigateur.");
    }
  }

  function basculerLecture(texte: string, langue?: ReponseAssistant["language"]) {
    if (!("speechSynthesis" in window)) {
      setErreur("La lecture vocale n'est pas prise en charge par ce navigateur.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(texte);
    utterance.lang = langue === "ar" || langue === "darija"
      ? "ar-MA"
      : langueVocale === "darija" ? "ar-MA" : langueVocale;
    window.speechSynthesis.speak(utterance);
  }

  async function enregistrerProfil() {
    if (!profilCandidat) {
      setMessageProfil("Connectez-vous à un compte candidat pour enregistrer ce diagnostic.");
      return;
    }
    setEnregistrement(true);
    setErreur(null);
    setMessageProfil(null);
    try {
      await api.majProfil({ ...profilCandidat, ...brouillon });
      await rafraichir();
      setMessageProfil("Diagnostic confirmé et enregistré dans votre profil candidat.");
      setPretAConfirmer(false);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "L'enregistrement du profil a échoué.");
    } finally {
      setEnregistrement(false);
    }
  }

  function reinitialiser() {
    reconnaissance.current?.stop();
    window.speechSynthesis?.cancel();
    setMessages([MESSAGE_INITIAL]);
    setBrouillon(BROUILLON_VIDE);
    setSaisie("");
    setConsentement(false);
    setDiagnosticActif(false);
    setPretAConfirmer(false);
    setErreur(null);
    setMessageProfil(null);
  }

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void envoyer(saisie);
  }

  return (
    <section className="assistant-page">
      <header className="assistant-heading">
        <div className="assistant-mark"><Icon name="sparkles" size={25} /></div>
        <div>
          <p className="eyebrow">ATNM · ORIENTATION & EMPLOI</p>
          <h1 className="h1">Assistant professionnel</h1>
          <p className="small muted">Métiers, formations régionales et offres disponibles, à partir des données ATNM.</p>
        </div>
        <button className="btn assistant-reset" onClick={reinitialiser}>
          Nouvelle conversation
        </button>
      </header>

      <div className="assistant-grid">
        <aside className="card assistant-tools">
          <div className="card-head">
            <div className="card-title">Comment puis-je aider ?</div>
          </div>
          <div className="card-body">
            <div className="assistant-actions">
              <button className="assistant-action" onClick={demarrerDiagnostic} disabled={envoi}>
                <Icon name="user" size={20} />
                <span><strong>Créer mon profil</strong><small>Diagnostic, une question à la fois</small></span>
              </button>
              <button className="assistant-action" onClick={() => void envoyer("Aide-moi à rechercher des offres d'emploi qui correspondent à mon profil.")} disabled={envoi}>
                <Icon name="search" size={20} />
                <span><strong>Rechercher un emploi</strong><small>Offres ATNM et annonces du marché</small></span>
              </button>
              <button className="assistant-action" onClick={() => void envoyer("Aide-moi à explorer les métiers et formations qui pourraient me convenir.")} disabled={envoi}>
                <Icon name="chart" size={20} />
                <span><strong>Explorer métiers & formations</strong><small>Référentiels régionaux disponibles</small></span>
              </button>
            </div>
            <label className="field assistant-language">
              <span className="field-label">Langue de dictée</span>
              <select className="select" value={langueVocale} onChange={(event) => setLangueVocale(event.target.value as LangueVocale)}>
                <option value="fr-FR">Français</option>
                <option value="ar-MA">Arabe (Maroc)</option>
                <option value="darija">Darija (essai via arabe marocain)</option>
              </select>
            </label>
            <p className="assistant-note">La reconnaissance de la darija dépend du navigateur et n'est pas garantie. La saisie écrite reste toujours disponible.</p>
            <button className="btn assistant-reset" onClick={onConnexion} disabled={Boolean(profilCandidat)}>
              {profilCandidat ? "Compte candidat connecté" : "Connexion candidat pour enregistrer"}
            </button>
          </div>
        </aside>

        <section className="card assistant-chat" aria-label="Conversation avec l'assistant">
          <div className="assistant-chat-head">
            <div>
              <strong>Conversation</strong>
              <div className="small muted">Réponses générées par Gemini avec les références ATNM disponibles.</div>
            </div>
            <span className="assistant-status"><span /> Prêt</span>
          </div>

          <label className="assistant-consent">
            <input type="checkbox" checked={consentement} onChange={(event) => setConsentement(event.target.checked)} />
            <span>J'accepte que mes messages et les informations de diagnostic partagées ici soient envoyés à Gemini pour générer les réponses. Avec l'offre gratuite, Google peut utiliser ces contenus pour améliorer ses produits. ATNM ne stocke pas l'historique de cette conversation.</span>
          </label>

          <div className="assistant-messages" ref={zoneMessages} aria-live="polite">
            {messages.map((message, index) => (
              <article
                className={`assistant-message ${message.role === "user" ? "assistant-message--user" : ""}`}
                key={`${index}-${message.role}`}
                dir={/[\u0600-\u06ff]/i.test(message.content) ? "rtl" : "auto"}
              >
                <p>{message.content}</p>
                {message.role === "assistant" && (
                  <>
                    <button className="assistant-speak" onClick={() => basculerLecture(message.content, message.language)}>
                      <Icon name="volume" size={14} /> Écouter
                    </button>
                    {message.result && <References result={message.result} />}
                  </>
                )}
              </article>
            ))}
            {envoi && <div className="assistant-thinking" role="status">L'assistant réfléchit…</div>}
          </div>

          {diagnosticActif && (
            <div className="assistant-draft">
              <strong>Informations du diagnostic</strong>
              {Object.entries(brouillon).filter(([, value]) => value !== undefined && value !== "").length === 0
                ? <span className="small muted">Les éléments confirmés apparaîtront ici.</span>
                : <span className="small muted">{brouillon.ville || "Ville à préciser"} · {brouillon.situationProfessionnelle || "Situation à préciser"} · {brouillon.niveauEtudes || "Études à préciser"}</span>}
              {pretAConfirmer && (
                <button className="btn primary" onClick={() => void enregistrerProfil()} disabled={enregistrement}>
                  {enregistrement ? "Enregistrement…" : "Confirmer et enregistrer dans mon profil"}
                </button>
              )}
              {messageProfil && (
                <p className="small" role="status">
                  {messageProfil}
                  {!profilCandidat && <>{" "}<button className="assistant-inline-button" onClick={onConnexion}>Se connecter</button></>}
                </p>
              )}
            </div>
          )}

          {erreur && <p className="assistant-error" role="alert">{erreur}</p>}
          <form className="assistant-composer" onSubmit={soumettre}>
            <textarea
              className="input assistant-input"
              rows={2}
              value={saisie}
              onChange={(event) => setSaisie(event.target.value)}
              placeholder="Écrivez votre message…"
              aria-label="Votre message"
              maxLength={3000}
              disabled={envoi}
            />
            <button
              className={`btn ${ecoute ? "danger" : ""}`}
              type="button"
              onClick={() => {
                if (ecoute) {
                  reconnaissance.current?.stop();
                  setEcoute(false);
                } else {
                  demarrerReconnaissance();
                }
              }}
              aria-label={ecoute ? "Arrêter la dictée" : "Dicter un message"}
              title={ecoute ? "Arrêter la dictée" : "Dicter un message"}
            >
              <Icon name="mic" size={16} /> {ecoute ? "Arrêter" : "Dicter"}
            </button>
            <button className="btn primary" type="submit" disabled={envoi || !saisie.trim()}>
              Envoyer
            </button>
          </form>
          <p className="assistant-footnote">Les conversations ne sont pas enregistrées par ATNM. Les recommandations d'offres du marché peuvent être périmées.</p>
        </section>
      </div>
    </section>
  );
}

function References({ result }: { result: ReponseAssistant }) {
  const hasReferences = result.offers.market.length + result.offers.platform.length + result.professions.length + result.trainings.length > 0;
  if (!hasReferences) return null;
  return (
    <div className="assistant-results">
      {result.professions.length > 0 && (
        <div className="assistant-result-group">
          <strong>Métiers du référentiel</strong>
          {result.professions.map((metier) => (
            <div className="assistant-result" key={metier.code}>
              <strong>{metier.nom}</strong>
              <span>{metier.secteur} · {metier.famille} · {metier.niveau}</span>
              {metier.description && <small>{metier.description}</small>}
            </div>
          ))}
        </div>
      )}
      {result.trainings.length > 0 && (
        <div className="assistant-result-group">
          <strong>Formations recensées</strong>
          {result.trainings.map((formation) => (
            <div className="assistant-result" key={formation.code}>
              <strong>{formation.organisme}</strong>
              <span>{formation.type} · {formation.province}</span>
            </div>
          ))}
        </div>
      )}
      {result.offers.platform.length > 0 && (
        <div className="assistant-result-group">
          <strong>Offres ATNM publiées</strong>
          {result.offers.platform.map((offre) => (
            <div className="assistant-result" key={offre.id}>
              <strong>{offre.titre}</strong>
              <span>{offre.entreprise} · {offre.ville} · {offre.typeContrat}</span>
            </div>
          ))}
        </div>
      )}
      {result.offers.market.length > 0 && (
        <div className="assistant-result-group">
          <strong>Annonces du marché (instantané)</strong>
          {result.offers.market.map((offre) => {
            const href = urlExterneSecurisee(offre.url);
            return (
              <div className="assistant-result" key={offre.id}>
                {href
                  ? <a href={href} target="_blank" rel="noopener noreferrer"><strong>{offre.titre}</strong></a>
                  : <strong>{offre.titre}</strong>}
                <span>{offre.entreprise} · {offre.ville} · {offre.source}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
