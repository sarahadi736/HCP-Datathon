import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  api,
  ErreurApi,
  type MessageAssistant,
  type ReponseAssistant,
} from "../api";
import { Icon } from "./Icons";

type MessageWidget = MessageAssistant & { response?: ReponseAssistant };
type LangueWidget = "fr-FR" | "ar-MA" | "darija";

interface AlternativeVocale {
  transcript: string;
}

interface ResultatVocal {
  0: AlternativeVocale;
  length: number;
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

const ACCUEIL: MessageWidget = {
  role: "assistant",
  content: "Bonjour ! Je peux vous aider à trouver un métier, une formation ou une offre dans la région.",
};

const SUGGESTIONS = [
  "Je cherche un emploi",
  "Quels métiers correspondent à mes compétences ?",
  "Quelles formations existent près de chez moi ?",
];

export default function ChatbotFlottant() {
  const [ouvert, setOuvert] = useState(false);
  const [messages, setMessages] = useState<MessageWidget[]>([ACCUEIL]);
  const [saisie, setSaisie] = useState("");
  const [consentement, setConsentement] = useState(false);
  const [chargement, setChargement] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const [lecture, setLecture] = useState(false);
  const [texteLu, setTexteLu] = useState("");
  const [langue, setLangue] = useState<LangueWidget>("fr-FR");
  const [erreur, setErreur] = useState<string | null>(null);
  const reconnaissance = useRef<ReconnaissanceVocale | null>(null);
  const identifiantLecture = useRef(0);
  const zoneMessages = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    zoneMessages.current?.scrollTo({ top: zoneMessages.current.scrollHeight, behavior: "smooth" });
  }, [messages, chargement, ouvert]);

  useEffect(() => () => {
    reconnaissance.current?.stop();
    identifiantLecture.current += 1;
    window.speechSynthesis?.cancel();
  }, []);

  async function envoyer(texteUtilisateur: string) {
    const contenu = texteUtilisateur.trim();
    if (!contenu || chargement) return;
    if (!consentement) {
      setErreur("Acceptez d'abord l'envoi des messages à Gemini.");
      return;
    }

    const messageUtilisateur: MessageWidget = { role: "user", content: contenu };
    const conversation: MessageWidget[] = [...messages, messageUtilisateur].slice(-20);
    setMessages(conversation);
    setSaisie("");
    setErreur(null);
    setChargement(true);
    try {
      const response = await api.assistant({
        messages: conversation.map(({ role, content }) => ({ role, content })),
        profileDraft: {},
        diagnosticActive: false,
        consentGemini: true,
      });
      const messageAssistant: MessageWidget = { role: "assistant", content: response.reply, response };
      setMessages((precedents) => [...precedents, messageAssistant].slice(-20));
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : "Impossible de joindre l'assistant.");
    } finally {
      setChargement(false);
    }
  }

  function demarrerDictee() {
    if (!consentement) {
      setErreur("Acceptez les conditions avant d'utiliser la reconnaissance vocale.");
      return;
    }
    const fenetre = window as FenetreVocale;
    const Constructeur = fenetre.SpeechRecognition ?? fenetre.webkitSpeechRecognition;
    if (!Constructeur) {
      setErreur("La dictée n'est pas prise en charge par ce navigateur.");
      return;
    }
    const instance = new Constructeur();
    instance.lang = langue === "darija" ? "ar-MA" : langue;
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
      const erreurs: Record<string, string> = {
        "not-allowed": "L'accès au microphone est refusé.",
        "audio-capture": "Aucun microphone utilisable n'a été détecté.",
        "language-not-supported": "Cette langue n'est pas prise en charge par le navigateur.",
      };
      setErreur(erreurs[event.error] ?? "La dictée a échoué. Vous pouvez écrire votre message.");
    };
    instance.onend = () => {
      setEcoute(false);
      reconnaissance.current = null;
    };
    reconnaissance.current = instance;
    setErreur(null);
    setEcoute(true);
    try {
      instance.start();
    } catch {
      reconnaissance.current = null;
      setEcoute(false);
      setErreur("Impossible de démarrer le microphone. Vérifiez les autorisations du navigateur.");
    }
  }

  function ecouter(texte: string, response?: ReponseAssistant) {
    if (!("speechSynthesis" in window)) {
      setErreur("La lecture vocale n'est pas prise en charge par ce navigateur.");
      return;
    }
    if (lecture && texteLu === texte) {
      identifiantLecture.current += 1;
      window.speechSynthesis.cancel();
      setLecture(false);
      setTexteLu("");
      return;
    }
    const idLecture = ++identifiantLecture.current;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(texte);
    utterance.lang = response?.language === "ar" || response?.language === "darija" ? "ar-MA" : langue;
    utterance.onend = () => {
      if (identifiantLecture.current !== idLecture) return;
      setLecture(false);
      setTexteLu("");
    };
    utterance.onerror = (event) => {
      if (identifiantLecture.current !== idLecture || event.error === "canceled") return;
      setLecture(false);
      setTexteLu("");
      setErreur("La lecture vocale a échoué. Vous pouvez lire la réponse ou écrire votre message.");
    };
    setLecture(true);
    setTexteLu(texte);
    window.speechSynthesis.speak(utterance);
  }

  function fermer() {
    reconnaissance.current?.stop();
    window.speechSynthesis?.cancel();
    setEcoute(false);
    setOuvert(false);
  }

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void envoyer(saisie);
  }

  return (
    <div className="chatbot-flottant">
      {ouvert && (
        <section className="chatbot-fenetre" role="dialog" aria-label="Chatbot ATNM">
          <header className="chatbot-entete">
            <span className="chatbot-logo"><Icon name="sparkles" size={18} /></span>
            <span className="chatbot-identite">
              <strong>Assistant ATNM</strong>
              <small>Orientation et emploi · IA</small>
            </span>
            <span className="chatbot-en-ligne">Gemini</span>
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
                    <button className="chatbot-lire" onClick={() => ecouter(message.content, message.response)} aria-label={lecture && texteLu === message.content ? "Arrêter la lecture" : "Réécouter la réponse"} aria-pressed={lecture && texteLu === message.content}>
                      <Icon name="volume" size={13} />
                    </button>
                    {message.response && <References response={message.response} />}
                  </>
                )}
              </article>
            ))}
            {messages.length === 1 && (
              <div className="chatbot-suggestions">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} onClick={() => void envoyer(suggestion)}>{suggestion}</button>
                ))}
              </div>
            )}
            {chargement && <span className="chatbot-attente" role="status">L'assistant répond…</span>}
          </div>

          {erreur && <p className="chatbot-erreur" role="alert">{erreur}</p>}

          <div className="chatbot-pied">
            <label className="chatbot-consentement">
              <input
                type="checkbox"
                checked={consentement}
                onChange={(event) => {
                  setConsentement(event.target.checked);
                  setErreur(null);
                  if (!event.target.checked) {
                    reconnaissance.current?.stop();
                    reconnaissance.current = null;
                    window.speechSynthesis?.cancel();
                    identifiantLecture.current += 1;
                    setEcoute(false);
                    setLecture(false);
                    setTexteLu("");
                  }
                }}
              />
              <span>J'accepte l'envoi de mes messages à Gemini. Pour la dictée, le navigateur peut transmettre l'audio à son service de reconnaissance. Avec l'offre gratuite, Google peut utiliser les contenus envoyés à Gemini pour améliorer ses produits. ATNM ne conserve pas cette conversation.</span>
            </label>
            <div className="chatbot-commandes">
              <select aria-label="Langue de dictée" value={langue} onChange={(event) => setLangue(event.target.value as LangueWidget)}>
                <option value="fr-FR">FR</option>
                <option value="ar-MA">AR</option>
                <option value="darija">Darija*</option>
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
                <button type="button" className={ecoute ? "is-listening" : ""} onClick={() => {
                  if (ecoute) {
                    reconnaissance.current?.stop();
                    setEcoute(false);
                  } else {
                    demarrerDictee();
                  }
                }} aria-label={ecoute ? "Arrêter la dictée" : "Dicter"}>
                  <Icon name="mic" size={17} />
                </button>
                <button type="submit" className="chatbot-envoyer" disabled={chargement || !saisie.trim()} aria-label="Envoyer le message">
                  <Icon name="arrow" size={17} />
                </button>
              </form>
            </div>
            <small className="chatbot-note">*Darija : reconnaissance variable selon le navigateur.</small>
          </div>
        </section>
      )}
      <button
        className={`chatbot-declencheur ${ouvert ? "chatbot-declencheur--ouvert" : ""}`}
        onClick={() => setOuvert((valeur) => !valeur)}
        aria-label={ouvert ? "Fermer le chatbot ATNM" : "Ouvrir le chatbot ATNM"}
        aria-expanded={ouvert}
      >
        {ouvert ? <span aria-hidden="true">×</span> : <Icon name="chat" size={27} />}
      </button>
    </div>
  );
}

function References({ response }: { response: ReponseAssistant }) {
  const suggestions = [
    ...response.offers.platform.slice(0, 2).map((offre) => `${offre.titre} · ${offre.ville}`),
    ...response.professions.slice(0, 2).map((metier) => `${metier.nom} · ${metier.secteur}`),
    ...response.trainings.slice(0, 2).map((formation) => `${formation.organisme} · ${formation.province}`),
    ...response.offers.market.slice(0, 2).map((offre) => `${offre.titre} · ${offre.ville} · ${offre.source}`),
  ].slice(0, 3);
  if (suggestions.length === 0) return null;
  return (
    <ul className="chatbot-references">
      {suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}
    </ul>
  );
}
