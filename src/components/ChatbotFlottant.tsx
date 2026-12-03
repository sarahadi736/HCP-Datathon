import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  api,
  ErreurApi,
  type MessageAssistant,
  type PersonaAssistant,
  type ReponseAssistant,
} from "../api";
import { Icon } from "./Icons";
import { useAssistantSpeech } from "../hooks/useAssistantSpeech";
import { Localiser, traduire } from "../i18n";
import { useSession } from "../session";
import {
  MESSAGE_INITIAL_ADMIN,
  personaAssistantPourRole,
  SUGGESTIONS_ADMIN,
} from "../assistantPersona";

type MessageWidget = MessageAssistant & { response?: ReponseAssistant };
type LangueWidget = "fr-FR" | "es-ES" | "ar-MA" | "darija" | "en-US";

interface AlternativeVocale {
  transcript: string;
}

interface ResultatVocal {
  0: AlternativeVocale;
  length: number;
  isFinal: boolean;
}

interface EvenementVocal extends Event {
  results: ArrayLike<ResultatVocal>;
}

interface ErreurVocale extends Event {
  error: string;
}

interface ReconnaissanceVocale {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: EvenementVocal) => void) | null;
  onerror: ((event: ErreurVocale) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type ConstructeurVocal = new () => ReconnaissanceVocale;
type FenetreVocale = Window & {
  SpeechRecognition?: ConstructeurVocal;
  webkitSpeechRecognition?: ConstructeurVocal;
};

const ACCUEIL: Record<PersonaAssistant, MessageWidget> = {
  candidat: {
    role: "assistant",
    content: "Bonjour, je m'appelle Atlas, votre assistant. Je peux vous aider avec votre profil, vos compétences, les formations et les offres d'emploi.",
  },
  recruteur: {
    role: "assistant",
    content: "Bonjour, je m'appelle Atlas, votre assistant. Je peux vous aider à définir vos besoins, trouver des compétences et utiliser vos offres publiées.",
  },
  investisseur: {
    role: "assistant",
    content: "Bonjour, je m'appelle Atlas, votre assistant. Je peux vous aider à explorer les données HCP, les secteurs régionaux et les compétences disponibles.",
  },
};

const SUGGESTIONS: Record<PersonaAssistant, string[]> = {
  candidat: [
    "Je cherche un emploi",
    "Quels métiers correspondent à mes compétences ?",
    "Quelles formations existent près de chez moi ?",
    "Que disent les données HCP sur mon secteur ?",
  ],
  recruteur: [
    "Quelles compétences sont disponibles dans ma région ?",
    "Aide-moi à définir un profil pour mon recrutement.",
    "Analyse les offres publiées par mon entreprise.",
  ],
  investisseur: [
    "Quels secteurs régionaux sont les plus porteurs selon les données HCP ?",
    "Quelles compétences et formations sont disponibles dans la région ?",
    "Quels indicateurs HCP peuvent éclairer un investissement régional ?",
  ],
};

const ACCUEIL_ADMIN: MessageWidget = MESSAGE_INITIAL_ADMIN;

const PERSONAS: PersonaAssistant[] = ["candidat", "recruteur", "investisseur"];

export default function ChatbotFlottant() {
  const { session, chargement: chargementSession } = useSession();
  const [ouvert, setOuvert] = useState(false);
  const [messages, setMessages] = useState<MessageWidget[]>([]);
  const [personaChoisie, setPersonaChoisie] = useState<PersonaAssistant | null>(null);
  const [saisie, setSaisie] = useState("");
  const [chargement, setChargement] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const [modeVocal, setModeVocal] = useState(false);
  const [langue, setLangue] = useState<LangueWidget>("fr-FR");
  const [erreur, setErreur] = useState<string | null>(null);
  const reconnaissance = useRef<ReconnaissanceVocale | null>(null);
  const modeVocalActif = useRef(false);
  const attenteReponseVocale = useRef(false);
  const minuterieRelance = useRef<number | null>(null);
  const zoneMessages = useRef<HTMLDivElement | null>(null);
  const voix = useAssistantSpeech(setErreur);
  const roleConnecte = session?.utilisateur?.role;
  const personaConnectee = personaAssistantPourRole(roleConnecte);
  const persona = personaConnectee ?? personaChoisie;
  const messageInitial =
    roleConnecte === "admin" ? ACCUEIL_ADMIN : persona ? ACCUEIL[persona] : null;

  useEffect(() => {
    zoneMessages.current?.scrollTo({ top: zoneMessages.current.scrollHeight, behavior: "smooth" });
  }, [messages, chargement, ouvert]);

  useEffect(() => {
    arreterModeVocal();
    setMessages(messageInitial ? [messageInitial] : []);
    setSaisie("");
    setErreur(null);
  }, [messageInitial, persona]);

  useEffect(() => () => {
    modeVocalActif.current = false;
    if (minuterieRelance.current !== null) window.clearTimeout(minuterieRelance.current);
    reconnaissance.current?.stop();
  }, []);

  async function envoyer(texteUtilisateur: string, depuisModeVocal = false) {
    const contenu = texteUtilisateur.trim();
    if (!contenu || chargement) return;
    if (!persona) {
      setErreur("Choisissez votre profil avant de commencer la conversation.");
      return;
    }
    if (!depuisModeVocal && modeVocalActif.current) arreterModeVocal();
    const messageUtilisateur: MessageWidget = { role: "user", content: contenu };
    const conversation: MessageWidget[] = [...messages, messageUtilisateur].slice(-20);
    setMessages(conversation);
    setSaisie("");
    setErreur(null);
    setChargement(true);
    try {
      const response = await api.assistant({
        messages: conversation.map(({ role, content }) => ({ role, content })).slice(-12),
        profileDraft: {},
        diagnosticActive: false,
        assistantPersona: persona,
      });
      const messageAssistant: MessageWidget = { role: "assistant", content: response.reply, response };
      setMessages((precedents) => [...precedents, messageAssistant].slice(-20));
      if (depuisModeVocal && modeVocalActif.current) {
        void voix.parler(response.reply, response.language, langue, () => {
          if (modeVocalActif.current) {
            attenteReponseVocale.current = false;
            planifierRelanceVocale();
          }
        });
      }
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible de joindre l'assistant.");
      if (depuisModeVocal) {
        attenteReponseVocale.current = false;
        planifierRelanceVocale();
      }
    } finally {
      setChargement(false);
    }
  }

  function demarrerReconnaissance(): boolean {
    const fenetre = window as FenetreVocale;
    const Constructeur = fenetre.SpeechRecognition ?? fenetre.webkitSpeechRecognition;
    if (!Constructeur) {
      setErreur("La reconnaissance vocale n'est pas prise en charge par ce navigateur.");
      return false;
    }
    if (chargement || reconnaissance.current) return false;
    setErreur(null);
    const instance = new Constructeur();
    instance.lang = langue === "darija" ? "ar-MA" : langue;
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
      if (transcription) setSaisie(transcription.trim());
      if (finale.trim() && modeVocalActif.current && !transcriptionSoumise) {
        transcriptionSoumise = true;
        attenteReponseVocale.current = true;
        void envoyer(finale.trim(), true);
        instance.stop();
      }
    };
    instance.onerror = (event) => {
      if (event.error === "aborted" && (!modeVocalActif.current || attenteReponseVocale.current)) return;
      const erreurs: Record<string, string> = {
        "not-allowed": "L'accès au microphone est refusé.",
        "audio-capture": "Aucun microphone utilisable n'a été détecté.",
        "language-not-supported": "Cette langue n'est pas prise en charge par le navigateur.",
        "no-speech": "Aucune parole détectée. Réessayez dans un endroit moins bruyant.",
      };
      setErreur(erreurs[event.error] ?? "La dictée a échoué. Vous pouvez écrire votre message.");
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
      reconnaissance.current = null;
      setEcoute(false);
      setErreur("Impossible de démarrer le microphone. Vérifiez les autorisations du navigateur.");
      return false;
    }
  }

  function planifierRelanceVocale() {
    if (minuterieRelance.current !== null) window.clearTimeout(minuterieRelance.current);
    minuterieRelance.current = window.setTimeout(() => {
      minuterieRelance.current = null;
      if (modeVocalActif.current && !attenteReponseVocale.current) demarrerReconnaissance();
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
    modeVocalActif.current = true;
    attenteReponseVocale.current = false;
    setModeVocal(true);
    if (!demarrerReconnaissance()) {
      modeVocalActif.current = false;
      setModeVocal(false);
    }
  }

  function ecouter(texte: string, response?: ReponseAssistant) {
    if (voix.texteEnLecture === texte) {
      voix.arreter();
      return;
    }
    void voix.parler(texte, response?.language, langue);
  }

  function fermer() {
    arreterModeVocal();
    setOuvert(false);
  }

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void envoyer(saisie);
  }

  return (
    <Localiser>
    <div className="chatbot-flottant">
      {ouvert && (
        <section className="chatbot-fenetre" role="dialog" aria-label="Chatbot ATLAS">
          <header className="chatbot-entete">
            <span className="chatbot-logo">
              <img src="/images/atlas-avatar.svg" alt="" />
            </span>
            <span className="chatbot-identite">
              <strong>ATLAS</strong>
              <small>{traduire("Messages et contexte transmis à Gemini")}</small>
            </span>
            <span className="chatbot-en-ligne" role="status" aria-live="polite">
              {ecoute ? "Je vous écoute" : "Gemini"}
            </span>
            <button className="chatbot-fermer" onClick={fermer} aria-label="Fermer le chatbot">×</button>
          </header>

          <div className="chatbot-messages" ref={zoneMessages} aria-live="polite">
            {messages.map((message, index) => (
              <article
                className={`chatbot-message ${message.role === "user" ? "chatbot-message--user" : ""}`}
                key={`${index}-${message.role}`}
                dir={/[\u0600-\u06ff]/i.test(message.content) ? "rtl" : "auto"}
              >
                <p>{message.content}</p>
                {message.role === "assistant" && (
                  <>
                    <button className="chatbot-lire" onClick={() => ecouter(message.content, message.response)} aria-label={voix.texteEnLecture === message.content ? "Arrêter la lecture" : "Réécouter la réponse"} aria-pressed={voix.texteEnLecture === message.content}>
                      <Icon name="volume" size={13} />
                    </button>
                    {message.response && <References response={message.response} />}
                  </>
                )}
              </article>
            ))}
            {chargementSession && !persona && <span className="chatbot-attente" role="status">Chargement de votre espace…</span>}
            {!chargementSession && !persona && roleConnecte !== "admin" && (
              <div className="chatbot-suggestions chatbot-persona" role="group" aria-label="Choisissez votre profil">
                <p>Avant de commencer, quel est votre profil ?</p>
                {PERSONAS.map((choix) => (
                  <button key={choix} onClick={() => setPersonaChoisie(choix)}>
                    {traduire(choix === "candidat" ? "Je suis candidat(e)" : choix === "recruteur" ? "Je suis recruteur" : "Je suis investisseur")}
                  </button>
                ))}
              </div>
            )}
            {persona && messages.length === 1 && (
              <div className="chatbot-suggestions">
                {(roleConnecte === "admin" ? SUGGESTIONS_ADMIN : SUGGESTIONS[persona]).map((suggestion) => (
                  <button key={suggestion} onClick={() => void envoyer(traduire(suggestion))}>{suggestion}</button>
                ))}
              </div>
            )}
            {chargement && <span className="chatbot-attente" role="status">L'assistant répond…</span>}
          </div>

          {erreur && <p className="chatbot-erreur" role="alert">{erreur}</p>}

          {persona && <div className="chatbot-pied">
            <div className="chatbot-commandes">
              <select aria-label="Langue de dictée" value={langue} onChange={(event) => setLangue(event.target.value as LangueWidget)}>
                <option value="fr-FR">FR</option>
                <option value="es-ES">ES</option>
                <option value="ar-MA">AR</option>
                <option value="darija">Darija*</option>
                <option value="en-US">EN</option>
              </select>
              <form onSubmit={soumettre}>
                <textarea
                  value={saisie}
                  onChange={(event) => setSaisie(event.target.value)}
                  placeholder="Écrivez votre message…"
                  aria-label="Votre message"
                  rows={1}
                  maxLength={3000}
                  disabled={chargement}
                />
                <button
                  type="button"
                  className={`chatbot-parler ${modeVocal ? "is-listening" : ""}`}
                  onClick={basculerModeVocal}
                  aria-pressed={modeVocal}
                  aria-label={traduire(modeVocal ? "Arrêter la conversation vocale" : "Démarrer la conversation vocale")}
                >
                  <Icon name="mic" size={17} />
                  <span>{traduire(modeVocal ? "Arrêter" : "Parler")}</span>
                </button>
                <button type="submit" className="chatbot-envoyer" disabled={chargement || !saisie.trim()} aria-label="Envoyer le message">
                  <Icon name="arrow" size={17} />
                </button>
              </form>
            </div>
            <small className="chatbot-note">*Darija : reconnaissance variable selon le navigateur.</small>
          </div>}
        </section>
      )}
      <button
        className={`chatbot-declencheur ${ouvert ? "chatbot-declencheur--ouvert" : ""}`}
        onClick={() => setOuvert((valeur) => !valeur)}
        aria-label={ouvert ? "Fermer le chatbot ATLAS" : "Ouvrir le chatbot ATLAS"}
        aria-expanded={ouvert}
      >
        {ouvert ? <span aria-hidden="true">×</span> : <Icon name="chat" size={27} />}
      </button>
    </div>
    </Localiser>
  );
}

function References({ response }: { response: ReponseAssistant }) {
  const suggestions = [
    ...response.offers.platform.slice(0, 2).map((offre) => `${offre.titre} · ${offre.ville}`),
    ...response.professions.slice(0, 2).map((metier) => `${traduire(metier.nom)} · ${traduire(metier.secteur)}`),
    ...response.trainings.slice(0, 2).map((formation) => `${formation.organisme} · ${traduire(formation.province)}`),
    ...response.offers.market.slice(0, 2).map((offre) => `${offre.titre} · ${offre.ville} · ${offre.source}`),
  ].slice(0, 3);
  if (suggestions.length === 0) return null;
  return (
    <Localiser>
    <ul className="chatbot-references">
      {suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}
    </ul>
    </Localiser>
  );
}
