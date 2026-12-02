import { useEffect, useRef, useState } from "react";
import { api, ErreurApi, type ReponseAssistant } from "../api";

type LangueVocale = "fr-FR" | "es-ES" | "ar-MA" | "darija" | "en-US";
type LangueReponse = ReponseAssistant["language"];

interface CacheAudio {
  cle: string;
  blob: Blob;
}

export function useAssistantSpeech(
  signalerErreur: (message: string) => void,
) {
  const [texteEnLecture, setTexteEnLecture] = useState<string | null>(null);
  const [texteEnPreparation, setTexteEnPreparation] = useState<string | null>(null);
  const identifiant = useRef(0);
  const lecteur = useRef<HTMLAudioElement | null>(null);
  const urlAudio = useRef<string | null>(null);
  const cacheAudio = useRef<CacheAudio | null>(null);
  const erreurCourante = useRef(signalerErreur);
  erreurCourante.current = signalerErreur;

  function libererAudio() {
    if (lecteur.current) {
      lecteur.current.onended = null;
      lecteur.current.onerror = null;
      lecteur.current.pause();
      lecteur.current = null;
    }
    if (urlAudio.current) {
      URL.revokeObjectURL(urlAudio.current);
      urlAudio.current = null;
    }
    window.speechSynthesis?.cancel();
  }

  function arreter() {
    identifiant.current += 1;
    libererAudio();
    setTexteEnLecture(null);
    setTexteEnPreparation(null);
  }

  useEffect(() => () => {
    identifiant.current += 1;
    libererAudio();
  }, []);

  async function parler(
    contenu: string,
    langueReponse: LangueReponse | undefined,
    langueSelectionnee: LangueVocale,
    apresLecture?: () => void,
  ) {
    const langueGemini =
      langueReponse === "darija"
        ? "darija"
                  : langueReponse === "es"
                  ? "es"
        : langueReponse === "ar"
          ? "ar"
          : langueReponse === "fr"
            ? "fr"
            : langueSelectionnee === "darija"
              ? "darija"
                  : langueSelectionnee === "es-ES"
                  ? "es"
              : langueSelectionnee === "ar-MA"
                ? "ar"
                : langueSelectionnee === "fr-FR"
                  ? "fr"
                  : null;

    const idLecture = ++identifiant.current;
    libererAudio();
    setTexteEnLecture(contenu);
    setTexteEnPreparation(langueGemini ? contenu : null);

    const terminer = () => {
      if (identifiant.current !== idLecture) return;
      identifiant.current += 1;
      if (lecteur.current) {
        lecteur.current.onended = null;
        lecteur.current.onerror = null;
        lecteur.current = null;
      }
      if (urlAudio.current) {
        URL.revokeObjectURL(urlAudio.current);
        urlAudio.current = null;
      }
      setTexteEnLecture(null);
      setTexteEnPreparation(null);
      apresLecture?.();
    };

    const echouer = (message: string) => {
      if (identifiant.current !== idLecture) return;
      terminer();
      erreurCourante.current(message);
    };

    if (!langueGemini) {
      if (!("speechSynthesis" in window)) {
        echouer("La lecture vocale n'est pas prise en charge par ce navigateur.");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(contenu);
      utterance.lang = langueSelectionnee;
      utterance.onend = terminer;
      utterance.onerror = (event) => {
        if (event.error !== "canceled") echouer("La lecture vocale a échoué. Vous pouvez poursuivre par écrit.");
      };
      setTexteEnPreparation(null);
      window.speechSynthesis.speak(utterance);
      return;
    }

    const cleCache = `${langueGemini}:${contenu}`;
    try {
      const blob = cacheAudio.current?.cle === cleCache
        ? cacheAudio.current.blob
        : await api.assistantAudio({ text: contenu, language: langueGemini });
      if (identifiant.current !== idLecture) return;
      cacheAudio.current = { cle: cleCache, blob };
      const source = URL.createObjectURL(blob);
      urlAudio.current = source;
      const audio = new Audio(source);
      lecteur.current = audio;
      audio.onended = terminer;
      audio.onerror = () => echouer("La lecture de l'audio Gemini a échoué.");
      setTexteEnPreparation(null);
      await audio.play();
    } catch (e) {
      echouer(e instanceof ErreurApi ? e.message : "Impossible de générer ou lire la voix Gemini.");
    }
  }

  return {
    texteEnLecture,
    texteEnPreparation,
    parler,
    arreter,
  };
}
