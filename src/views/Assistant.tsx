import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ErreurApi, type BrouillonAssistant, type MessageAssistant, type PersonaAssistant, type ReponseAssistant } from "../api";
import { useSession } from "../session";
import { Icon } from "../components/Icons";
import { useAssistantSpeech } from "../hooks/useAssistantSpeech";
import { Localiser, traduire } from "../i18n";
import { MESSAGE_INITIAL_ADMIN, personaAssistantPourRole } from "../assistantPersona";

type MessageAffiche = MessageAssistant & {
  result?: ReponseAssistant;
  language?: ReponseAssistant["language"];
};
type LangueVocale = "fr-FR" | "ar-MA" | "darija" | "en-US";

interface AlternativeVocale {
  transcript: string;
}

interface ResultatVocal {
  0: AlternativeVocale;
  length: number;
  isFinal: boolean;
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

const MESSAGE_INITIAL: Record<PersonaAssistant, MessageAffiche> = {
  candidat: {
    role: "assistant",
    content: "Bonjour ! Je suis votre assistant candidat. Je peux vous aider avec votre profil, vos compétences, les formations et les offres d'emploi.",
  },
  recruteur: {
    role: "assistant",
    content: "Bonjour ! Je suis votre assistant recruteur. Je peux vous aider à définir vos besoins, trouver des compétences et utiliser vos offres publiées.",
  },
  investisseur: {
    role: "assistant",
    content: "Bonjour ! Je suis votre assistant investisseur. Je peux vous aider à explorer les données HCP, les secteurs régionaux et les compétences disponibles.",
  },
};

const MESSAGE_ADMIN: MessageAffiche = MESSAGE_INITIAL_ADMIN;

const PERSONAS: PersonaAssistant[] = ["candidat", "recruteur", "investisseur"];
const BROUILLON_VIDE: BrouillonAssistant = {};
const ACTIONS: Record<PersonaAssistant, { titre: string; description: string; question: string }[]> = {
  candidat: [
    { titre: "Rechercher un emploi", description: "Offres ATNM et annonces du marché", question: "Aide-moi à rechercher des offres d'emploi qui correspondent à mon profil." },
    { titre: "Explorer métiers & formations", description: "Référentiels régionaux disponibles", question: "Aide-moi à explorer les métiers et formations qui pourraient me convenir." },
  ],
  recruteur: [
    { titre: "Évaluer les compétences locales", description: "Métiers et profils disponibles dans la région", question: "Quelles compétences et quels profils sont disponibles dans ma région pour mes besoins de recrutement ?" },
    { titre: "Analyser mes offres", description: "Conseils à partir de mes offres publiées", question: "Analyse les offres publiées par mon entreprise et aide-moi à les améliorer." },
    { titre: "Comprendre le marché régional", description: "Données HCP et besoins de recrutement", question: "Que disent les données HCP sur le marché du travail régional et mes besoins de recrutement ?" },
  ],
  investisseur: [
    { titre: "Explorer les secteurs régionaux", description: "Activités et indicateurs publics HCP", question: "Quels secteurs régionaux présentent des opportunités selon les données HCP disponibles ?" },
    { titre: "Analyser les données HCP", description: "Indicateurs, territoires et limites des données", question: "Quels indicateurs HCP peuvent éclairer un investissement dans la région ?" },
    { titre: "Repérer les compétences disponibles", description: "Métiers et réseau de formation régional", question: "Quelles compétences et formations sont disponibles dans les secteurs régionaux ?" },
  ],
};

function urlExterneSecurisee(valeur: string): string | null {
  try {
    const url = new URL(valeur);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export default function Assistant({ onConnexion }: { onConnexion: () => void }) {
  const { session, chargement: chargementSession, rafraichir } = useSession();
  const [messages, setMessages] = useState<MessageAffiche[]>([]);
  const [personaChoisie, setPersonaChoisie] = useState<PersonaAssistant | null>(null);
  const [brouillon, setBrouillon] = useState<BrouillonAssistant>(BROUILLON_VIDE);
  const [saisie, setSaisie] = useState("");
  const [consentement, setConsentement] = useState(false);
  const [diagnosticActif, setDiagnosticActif] = useState(false);
  const [pretAConfirmer, setPretAConfirmer] = useState(false);
  const [langueVocale, setLangueVocale] = useState<LangueVocale>("fr-FR");
  const [modeVocal, setModeVocal] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [messageProfil, setMessageProfil] = useState<string | null>(null);
  const reconnaissance = useRef<ReconnaissanceVocale | null>(null);
  const modeVocalActif = useRef(false);
  const attenteReponseVocale = useRef(false);
  const minuterieRelance = useRef<number | null>(null);
  const demarrerReconnaissanceRef = useRef<() => boolean>(() => false);
  const zoneMessages = useRef<HTMLDivElement | null>(null);
  const profilCandidat = session?.utilisateur?.role === "candidat" ? session.profil : null;
  const roleConnecte = session?.utilisateur?.role;
  const personaConnectee = personaAssistantPourRole(roleConnecte);
  const persona = personaConnectee ?? personaChoisie;
  const messageInitial =
    roleConnecte === "admin" ? MESSAGE_ADMIN : persona ? MESSAGE_INITIAL[persona] : null;
  const voix = useAssistantSpeech(consentement, (message) => {
    setErreur(message);
    if (modeVocalActif.current) {
      modeVocalActif.current = false;
      attenteReponseVocale.current = false;
      setModeVocal(false);
      if (minuterieRelance.current !== null) {
        window.clearTimeout(minuterieRelance.current);
        minuterieRelance.current = null;
      }
      reconnaissance.current?.stop();
      reconnaissance.current = null;
      setEcoute(false);
    }
  });
  const parle = voix.texteEnLecture !== null && voix.texteEnPreparation === null;
  const preparationVoix = voix.texteEnPreparation !== null;
  const texteEnLecture = voix.texteEnLecture ?? "";

  useEffect(() => {
    arreterModeVocal();
    setMessages(messageInitial ? [messageInitial] : []);
    setBrouillon(BROUILLON_VIDE);
    setSaisie("");
    setConsentement(false);
    setDiagnosticActif(false);
    setPretAConfirmer(false);
    setErreur(null);
    setMessageProfil(null);
  }, [messageInitial, persona]);

  useEffect(() => {
    zoneMessages.current?.scrollTo({ top: zoneMessages.current.scrollHeight, behavior: "smooth" });
  }, [messages, envoi]);

  useEffect(() => () => {
    modeVocalActif.current = false;
    if (minuterieRelance.current !== null) window.clearTimeout(minuterieRelance.current);
    reconnaissance.current?.stop();
  }, []);

  async function envoyer(
    texteUtilisateur: string,
    diagnosticEnCours = diagnosticActif,
    depuisModeVocal = false,
  ) {
    const contenu = texteUtilisateur.trim();
    if (!contenu || envoi) return;
    if (!persona) {
      setErreur("Choisissez votre profil avant de commencer la conversation.");
      return;
    }
    if (!depuisModeVocal) {
      if (modeVocalActif.current) arreterModeVocal();
      else if (reconnaissance.current) {
        reconnaissance.current.stop();
        reconnaissance.current = null;
        setEcoute(false);
      }
    }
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
        assistantPersona: persona,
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
      if (depuisModeVocal && modeVocalActif.current) {
        lireALaVoix(resultat.reply, resultat.language, true);
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible de joindre l'assistant.");
      if (depuisModeVocal) {
        attenteReponseVocale.current = false;
        planifierRelanceVocale();
      }
    } finally {
      setEnvoi(false);
    }
  }

  function demarrerDiagnostic() {
    if (persona !== "candidat") return;
    setDiagnosticActif(true);
    setPretAConfirmer(false);
    void envoyer("Je souhaite faire un diagnostic professionnel. Pose-moi les questions une par une.", true);
  }

  function demarrerReconnaissance(): boolean {
    if (!consentement) {
      setErreur("Acceptez les conditions avant d'utiliser la reconnaissance vocale.");
      return false;
    }
    const fenetre = window as FenetreVocale;
    const Constructeur = fenetre.SpeechRecognition ?? fenetre.webkitSpeechRecognition;
    if (!Constructeur) {
      setErreur("La reconnaissance vocale n'est pas prise en charge par ce navigateur. Vous pouvez écrire votre message.");
      return false;
    }
    if (envoi || reconnaissance.current) return false;
    setErreur(null);
    const instance = new Constructeur();
    instance.lang = langueVocale === "darija" ? "ar-MA" : langueVocale;
    instance.interimResults = true;
    instance.maxAlternatives = 1;
    let transcriptionSoumise = false;
    instance.onresult = (event) => {
      let finale = "";
      let intermediaire = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const resultat = event.results[index];
        const segment = resultat?.[0]?.transcript ?? "";
        if (resultat?.isFinal) finale += `${segment} `;
        else intermediaire += `${segment} `;
      }
      const transcription = `${finale}${intermediaire}`.trim();
      if (transcription) setSaisie(transcription);
      if (finale.trim() && modeVocalActif.current && !transcriptionSoumise) {
        transcriptionSoumise = true;
        attenteReponseVocale.current = true;
        void envoyer(finale.trim(), diagnosticActif, true);
        instance.stop();
      }
    };
    instance.onerror = (event) => {
      if (event.error === "aborted" && (!modeVocalActif.current || attenteReponseVocale.current)) return;
      const messagesErreur: Record<string, string> = {
        "not-allowed": "L'accès au microphone est refusé. Autorisez-le dans les paramètres du navigateur.",
        "audio-capture": "Aucun microphone utilisable n'a été détecté.",
        "no-speech": "Aucune parole détectée. Réessayez dans un endroit moins bruyant.",
        "language-not-supported": "Cette langue n'est pas prise en charge par la reconnaissance vocale de votre navigateur.",
      };
      setErreur(messagesErreur[event.error] ?? "La reconnaissance vocale a échoué. Vous pouvez écrire votre message.");
      if (modeVocalActif.current) arreterModeVocal();
    };
    instance.onend = () => {
      setEcoute(false);
      reconnaissance.current = null;
      if (modeVocalActif.current && !attenteReponseVocale.current) planifierRelanceVocale();
    };
    reconnaissance.current = instance;
    setEcoute(true);
    try {
      instance.start();
      return true;
    } catch {
      setEcoute(false);
      reconnaissance.current = null;
      setErreur("Impossible de démarrer le microphone. Vérifiez les autorisations du navigateur.");
      return false;
    }
  }

  demarrerReconnaissanceRef.current = demarrerReconnaissance;

  function planifierRelanceVocale() {
    if (minuterieRelance.current !== null) window.clearTimeout(minuterieRelance.current);
    minuterieRelance.current = window.setTimeout(() => {
      minuterieRelance.current = null;
      if (modeVocalActif.current && !attenteReponseVocale.current) {
        demarrerReconnaissanceRef.current();
      }
    }, 350);
  }

  function arreterModeVocal() {
    modeVocalActif.current = false;
    attenteReponseVocale.current = false;
    setModeVocal(false);
    if (minuterieRelance.current !== null) {
      window.clearTimeout(minuterieRelance.current);
      minuterieRelance.current = null;
    }
    reconnaissance.current?.stop();
    reconnaissance.current = null;
    setEcoute(false);
    voix.arreter();
  }

  function basculerModeVocal() {
    if (modeVocalActif.current) {
      arreterModeVocal();
      return;
    }
    if (!consentement) {
      setErreur("Acceptez d'abord les conditions d'envoi avant de démarrer le mode vocal.");
      return;
    }
    modeVocalActif.current = true;
    attenteReponseVocale.current = false;
    setModeVocal(true);
    if (!demarrerReconnaissance()) {
      modeVocalActif.current = false;
      setModeVocal(false);
    }
  }

  function lireALaVoix(texte: string, langue?: ReponseAssistant["language"], reprendreEcoute = false) {
    void voix.parler(texte, langue, langueVocale, reprendreEcoute
      ? () => {
        if (modeVocalActif.current) {
          attenteReponseVocale.current = false;
          planifierRelanceVocale();
        }
      }
      : undefined);
  }

  function basculerLecture(texte: string, langue?: ReponseAssistant["language"]) {
    if (voix.texteEnLecture === texte) {
      voix.arreter();
      return;
    }
    lireALaVoix(texte, langue);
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
    arreterModeVocal();
    setMessages(messageInitial ? [messageInitial] : []);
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
    <Localiser>
    <section className="assistant-page">
      <header className="assistant-heading">
        <div className="assistant-mark">
          <img src="/images/atlas-avatar.svg" alt="" />
        </div>
        <div>
          <p className="eyebrow">ATNM · ORIENTATION & EMPLOI</p>
          <h1 className="h1">ATLAS</h1>
          <p className="small muted">Métiers, formations régionales et offres disponibles, à partir des données ATNM.</p>
        </div>
        <button className="btn assistant-reset" onClick={reinitialiser}>
          Nouvelle conversation
        </button>
      </header>

      {!persona && chargementSession && (
        <p className="small muted" role="status">Chargement de votre espace…</p>
      )}

      {!persona && !chargementSession && roleConnecte !== "admin" && (
        <section className="card assistant-role-chooser">
          <div className="card-head">
            <div className="card-title">Avant de commencer, quel est votre profil ?</div>
          </div>
          <div className="card-body">
            <p className="small muted">Choisissez votre profil pour personnaliser les réponses de l'assistant.</p>
            <div className="assistant-actions">
              {PERSONAS.map((choix) => (
                <button className="assistant-action" key={choix} onClick={() => setPersonaChoisie(choix)}>
                  <Icon name={choix === "candidat" ? "user" : choix === "recruteur" ? "briefcase" : "chart"} size={20} />
                  <span>
                    <strong>{traduire(choix === "candidat" ? "Je suis candidat(e)" : choix === "recruteur" ? "Je suis recruteur" : "Je suis investisseur")}</strong>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {persona && <div className="assistant-grid">
        <aside className="card assistant-tools">
          <div className="card-head">
            <div className="card-title">Comment puis-je aider ?</div>
          </div>
          <div className="card-body">
            <div className="assistant-actions">
              {persona === "candidat" && (
                <button className="assistant-action" onClick={demarrerDiagnostic} disabled={envoi}>
                  <Icon name="user" size={20} />
                  <span><strong>Créer mon profil</strong><small>Diagnostic, une question à la fois</small></span>
                </button>
              )}
              {ACTIONS[persona].map((action) => (
                <button className="assistant-action" key={action.titre} onClick={() => void envoyer(traduire(action.question))} disabled={envoi}>
                  <Icon name="chart" size={20} />
                  <span><strong>{traduire(action.titre)}</strong><small>{traduire(action.description)}</small></span>
                </button>
              ))}
            </div>
            <label className="field assistant-language">
              <span className="field-label">Langue vocale</span>
              <select className="select" value={langueVocale} onChange={(event) => setLangueVocale(event.target.value as LangueVocale)} disabled={modeVocal}>
                <option value="fr-FR">Français</option>
                <option value="ar-MA">Arabe (Maroc)</option>
                <option value="darija">Darija (essai via arabe marocain)</option>
                <option value="en-US">Anglais</option>
              </select>
            </label>
            <p className="assistant-note">La reconnaissance de la Darija dépend du navigateur. Les réponses arabes et darija sont lues par Gemini. Vous pouvez arrêter le mode vocal et écrire à tout moment.</p>
            {persona === "candidat" && (
              <button className="btn assistant-reset" onClick={onConnexion} disabled={Boolean(profilCandidat)}>
                {profilCandidat ? "Compte candidat connecté" : "Connexion candidat pour enregistrer"}
              </button>
            )}
          </div>
        </aside>

        <section className="card assistant-chat" aria-label="Conversation avec l'assistant">
          <div className="assistant-chat-head">
            <div>
              <strong>Conversation</strong>
              <div className="small muted">Réponses générées par Gemini avec les références ATNM disponibles.</div>
            </div>
            <span className={`assistant-status ${ecoute ? "assistant-status--listening" : parle ? "assistant-status--speaking" : ""}`} role="status" aria-live="polite">
              <span /> {ecoute ? "Je vous écoute" : preparationVoix ? "Préparation de la voix" : parle ? "L'assistant parle" : modeVocal ? "Mode vocal activé" : "Prêt"}
            </span>
          </div>

          <div className="assistant-consent">
            <input
              id="assistant-consent-gemini"
              type="checkbox"
              checked={consentement}
              onChange={(event) => {
                const accepte = event.target.checked;
                setConsentement(accepte);
                if (!accepte) {
                  arreterModeVocal();
                  reconnaissance.current?.stop();
                  reconnaissance.current = null;
                  setEcoute(false);
                }
              }}
            />
            <div className="assistant-consent-copy">
              <label htmlFor="assistant-consent-gemini">
                J'accepte l'envoi de mes messages, des données territoriales publiques HCP et des informations de diagnostic à Gemini. Si je suis connecté comme recruteur, la fiche synthétique de mon entreprise, ses offres publiées et le nombre agrégé de candidatures peuvent aussi être transmis.
              </label>
              <details className="assistant-consent-details">
                <summary>En savoir plus sur les données</summary>
                <p>
                  Le texte des réponses est aussi envoyé à Gemini pour la synthèse vocale en arabe ou darija.
                  Pour la reconnaissance vocale, le navigateur peut transmettre l'audio à son service.
                  Avec l'offre gratuite, Google peut utiliser les contenus envoyés à Gemini pour améliorer
                  ses produits. ATNM ne stocke pas l'historique de cette conversation.
                </p>
              </details>
            </div>
          </div>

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
                    <button className="assistant-speak" onClick={() => basculerLecture(message.content, message.language)} aria-pressed={texteEnLecture === message.content}>
                      <Icon name="volume" size={14} /> {texteEnLecture === message.content ? preparationVoix ? "Préparation…" : "Arrêter la lecture" : "Réécouter"}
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
              className={`btn assistant-voice-toggle ${modeVocal ? "danger" : ""}`}
              type="button"
              onClick={basculerModeVocal}
              aria-pressed={modeVocal}
              aria-label={modeVocal ? "Arrêter la conversation vocale" : "Démarrer la conversation vocale"}
            >
              <Icon name="mic" size={16} /> {modeVocal ? "Arrêter le mode vocal" : "Parler"}
            </button>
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
              disabled={modeVocal}
            >
              <Icon name="mic" size={16} /> {ecoute ? "Arrêter" : "Dicter"}
            </button>
            <button className="btn primary" type="submit" disabled={envoi || !saisie.trim()}>
              Envoyer
            </button>
          </form>
          <p className="assistant-footnote">Les conversations ne sont pas enregistrées par ATNM. Les recommandations d'offres du marché peuvent être périmées.</p>
        </section>
      </div>}
    </section>
    </Localiser>
  );
}

function References({ result }: { result: ReponseAssistant }) {
  const hasReferences = result.offers.market.length + result.offers.platform.length + result.professions.length + result.trainings.length > 0;
  if (!hasReferences) return null;
  return (
    <Localiser>
    <div className="assistant-results">
      {result.professions.length > 0 && (
        <div className="assistant-result-group">
          <strong>Métiers du référentiel</strong>
          {result.professions.map((metier) => (
            <div className="assistant-result" key={metier.code}>
              <strong>{metier.nom}</strong>
              <span>{traduire(metier.secteur)} · {traduire(metier.famille)} · {traduire(metier.niveau)}</span>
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
              <span>{traduire(formation.type)} · {traduire(formation.province)}</span>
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
    </Localiser>
  );
}
