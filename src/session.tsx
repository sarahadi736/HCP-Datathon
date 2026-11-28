import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type ReponseSession } from "./api";

interface EtatSession {
  session: ReponseSession | null;
  chargement: boolean;
  rafraichir: () => Promise<ReponseSession | null>;
  deconnexion: () => Promise<void>;
  definirSession: (s: ReponseSession | null) => void;
}

const ContexteSession = createContext<EtatSession | null>(null);

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ReponseSession | null>(null);
  const [chargement, setChargement] = useState(true);

  const rafraichir = useCallback(async () => {
    try {
      const reponse = await api.moi();
      setSession(reponse);
      return reponse;
    } catch {
      setSession({ utilisateur: null });
      return null;
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void rafraichir();
  }, [rafraichir]);

  const deconnexion = useCallback(async () => {
    await api.deconnexion();
    setSession({ utilisateur: null });
  }, []);

  const valeur = useMemo<EtatSession>(
    () => ({ session, chargement, rafraichir, deconnexion, definirSession: setSession }),
    [session, chargement, rafraichir, deconnexion],
  );

  return <ContexteSession.Provider value={valeur}>{children}</ContexteSession.Provider>;
}

export function useSession(): EtatSession {
  const contexte = useContext(ContexteSession);
  if (!contexte) throw new Error("useSession doit être utilisé dans FournisseurSession.");
  return contexte;
}
