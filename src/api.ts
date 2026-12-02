/** Client de l'API ATNM : appels typés, cookies de session inclus, erreurs lisibles. */

export type Role = "candidat" | "recruteur" | "admin";

export interface Utilisateur {
  id: string;
  email: string;
  role: Role;
  cree_le: string;
  photo: boolean;
}

export interface Experience {
  poste: string;
  organisation: string;
  debut: string;
  fin: string;
  description: string;
}

export interface Langue {
  langue: string;
  niveau: string;
}

export interface ProfilCandidat {
  id: string;
  prenom: string;
  nom: string;
  email?: string;
  telephone?: string;
  ville: string;
  province: string;
  situationProfessionnelle: string;
  categorie: string;
  niveauEtudes: string;
  diplome: string;
  specialite: string;
  anneesExperience: number;
  experiences: Experience[];
  competences: string[];
  langues: Langue[];
  typesEmploi: string[];
  secteurs: string[];
  preferencesProfessionnelles: string;
  disponibilite: string;
  cv: { nom: string; type: string; taille: number } | null;
  photo: { nom: string; type: string; taille: number } | null;
  partage: { profil: boolean; email: boolean; telephone: boolean; photo: boolean };
  consentementLe: string | null;
  majLe: string;
}

export interface Entreprise {
  id: string;
  nom: string;
  secteur: string;
  ville: string;
  province: string;
  adresse: string;
  identifiantLegal: string;
  representant: string;
  telephone: string;
  emailPro: string;
  siteWeb: string;
  taille: string;
  statut: "en_attente" | "verifiee" | "refusee";
  motif: string;
  verifieLe: string | null;
}

export interface Offre {
  id: string;
  titre: string;
  description: string;
  typeContrat: string;
  secteur: string;
  metierCode: string;
  ville: string;
  province: string;
  niveauRequis: string;
  experienceMin: number;
  competences: string[];
  salaire: string;
  places: number;
  statut: "brouillon" | "publiee" | "cloturee";
  creeLe: string;
  expireLe: string | null;
  entreprise?: { id: string; nom: string; ville: string; secteur: string };
  nbCandidatures?: number;
}

export interface CandidatureRecue {
  id: string;
  offreId: string;
  offre: string;
  candidatId: string;
  candidat: string;
  niveauEtudes: string;
  competences: string[];
  cvDisponible: boolean;
  message: string;
  statut: string;
  creeLe: string;
}

export interface CandidatureEnvoyee {
  id: string;
  offreId: string;
  titre: string;
  ville: string;
  typeContrat: string;
  entreprise: string;
  statut: string;
  message: string;
  creeLe: string;
  majLe: string;
}

export interface Notification {
  id: string;
  type: string;
  titre: string;
  message: string;
  section: string;
  url: string;
  creeLe: string;
  lueLe: string | null;
}

export interface Contact {
  id: string;
  entreprise: string;
  message: string;
  statut: string;
  creeLe: string;
}

export interface MessageAssistant {
  role: "user" | "assistant";
  content: string;
}

export type PersonaAssistant = "candidat" | "recruteur" | "investisseur";

export interface BrouillonAssistant {
  ville?: string;
  province?: string;
  situationProfessionnelle?: string;
  anneesExperience?: number;
  competences?: string[];
  niveauEtudes?: string;
  diplome?: string;
  categorie?: string;
  specialite?: string;
  preferencesProfessionnelles?: string;
  typesEmploi?: string[];
  secteurs?: string[];
  disponibilite?: string;
}

export interface OffreMarcheAssistant {
  id: string;
  titre: string;
  entreprise: string;
  ville: string;
  province: string;
  source: string;
  url: string;
}

export interface OffrePlateformeAssistant {
  id: string;
  titre: string;
  entreprise: string;
  ville: string;
  province: string;
  secteur: string;
  typeContrat: string;
  niveauRequis: string;
  competences: string[];
}

export interface ReponseAssistant {
  reply: string;
  intent: "profile" | "offers" | "professions" | "training" | "enterprise" | "orientation" | "help" | "other";
  language: "fr" | "ar" | "darija" | "other";
  profilePatch: BrouillonAssistant;
  draft: BrouillonAssistant;
  readyForConfirmation: boolean;
  nextField: string | null;
  offers: {
    market: OffreMarcheAssistant[];
    platform: OffrePlateformeAssistant[];
  };
  professions: {
    code: string;
    nom: string;
    secteur: string;
    famille: string;
    niveau: string;
    description: string;
    competences: string[];
  }[];
  trainings: { code: string; organisme: string; type: string; province: string }[];
}

export interface ReponseSession {
  utilisateur: Utilisateur | null;
  profil?: ProfilCandidat | null;
  entreprise?: Entreprise | null;
}

export interface SessionActive {
  id: string;
  creeLe: string;
  expireLe: string;
  agent: string;
  actuelle: boolean;
}

export interface DefiMfa {
  mfaRequired?: boolean;
  mfaSetupRequired?: boolean;
  challengeToken?: string;
  setupToken?: string;
  secret?: string;
  otpauthUri?: string;
}

export interface ReponseAuth extends DefiMfa {
  utilisateur?: Utilisateur;
  verificationRequired?: boolean;
  codesRecuperation?: string[];
}

export interface CelluleAgregat {
  cle: string;
  n: number;
}

export interface CompteAdmin {
  id: string;
  email: string;
  role: Role;
  creeLe: string;
  derniereConnexion: string | null;
  actif: boolean;
}

export class ErreurApi extends Error {
  constructor(
    message: string,
    public statut: number,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ErreurApi";
  }
}

async function requete<T>(chemin: string, init: RequestInit = {}): Promise<T> {
  const entetes = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !entetes.has("content-type")) {
    entetes.set("content-type", "application/json");
  }
  const reponse = await fetch(chemin, { credentials: "include", ...init, headers: entetes });
  const brut = await reponse.text();
  let donnees: unknown = null;
  if (brut) {
    try {
      donnees = JSON.parse(brut);
    } catch {
      donnees = null;
    }
  }
  if (!reponse.ok) {
    const message =
      (donnees as { erreur?: string } | null)?.erreur ?? `Erreur ${reponse.status} (${reponse.statusText})`;
    throw new ErreurApi(message, reponse.status, (donnees as { details?: unknown } | null)?.details);
  }
  return donnees as T;
}

async function requeteAudio(chemin: string, init: RequestInit = {}): Promise<Blob> {
  const entetes = new Headers(init.headers);
  if (init.body && !entetes.has("content-type")) entetes.set("content-type", "application/json");
  const reponse = await fetch(chemin, { credentials: "include", ...init, headers: entetes });
  if (!reponse.ok) {
    const brut = await reponse.text();
    let donnees: { erreur?: string } | null = null;
    if (brut) {
      try {
        donnees = JSON.parse(brut) as { erreur?: string };
      } catch {
        donnees = null;
      }
    }
    throw new ErreurApi(
      donnees?.erreur ?? `Erreur ${reponse.status} (${reponse.statusText})`,
      reponse.status,
    );
  }
  if (!(reponse.headers.get("content-type") ?? "").startsWith("audio/")) {
    throw new ErreurApi("La réponse du service vocal n'est pas un fichier audio.", 502);
  }
  return reponse.blob();
}

export const api = {
  moi: () => requete<ReponseSession>("/api/auth/moi"),
  envoyerPhoto: (fichier: File) => {
    const form = new FormData();
    form.append("photo", fichier);
    return requete<{ ok: true }>("/api/espace/photo", { method: "POST", body: form });
  },
  supprimerPhoto: () => requete<{ ok: true }>("/api/espace/photo", { method: "DELETE" }),

  connexion: (email: string, motDePasse: string) =>
    requete<ReponseAuth>("/api/auth/connexion", {
      method: "POST",
      body: JSON.stringify({ email, motDePasse }),
    }),
  connexionAdmin: (email: string, motDePasse: string) =>
    requete<ReponseAuth>(
      "/api/auth/connexion-admin",
      {
        method: "POST",
        body: JSON.stringify({ email, motDePasse }),
      },
    ),

  inscription: (charge: Record<string, unknown>) =>
    requete<ReponseAuth>("/api/auth/inscription", {
      method: "POST",
      body: JSON.stringify(charge),
    }),

  deconnexion: () => requete<{ ok: true }>("/api/auth/deconnexion", { method: "POST" }),
  verifierEmail: (token: string) =>
    requete<{ ok: true }>("/api/auth/verifier-email", { method: "POST", body: JSON.stringify({ token }) }),
  renvoyerVerification: (email: string) =>
    requete<{ ok: true; message: string }>("/api/auth/renvoyer-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  demanderReinitialisation: (email: string) =>
    requete<{ ok: true; message: string }>("/api/auth/mot-de-passe-oublie", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  reinitialiserMotDePasse: (token: string, nouveauMotDePasse: string) =>
    requete<{ ok: true }>("/api/auth/reinitialiser-mot-de-passe", {
      method: "POST",
      body: JSON.stringify({ token, nouveauMotDePasse }),
    }),
  securiteCompte: () =>
    requete<{ emailVerifieLe: string | null; mfaActive: boolean }>("/api/auth/securite"),
  sessionsActives: () => requete<{ sessions: SessionActive[] }>("/api/auth/sessions"),
  revoquerSession: (id: string) =>
    requete<{ ok: true }>(`/api/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  changerMotDePasse: (motDePasseActuel: string, nouveauMotDePasse: string) =>
    requete<{ ok: true }>("/api/auth/changer-mot-de-passe", {
      method: "POST",
      body: JSON.stringify({ motDePasseActuel, nouveauMotDePasse }),
    }),
  activerMfa: (motDePasse: string) =>
    requete<{ setupToken: string; secret: string; otpauthUri: string }>("/api/auth/mfa/activer", {
      method: "POST",
      body: JSON.stringify({ motDePasse }),
    }),
  confirmerActivationMfa: (setupToken: string, code: string) =>
    requete<ReponseAuth>("/api/auth/mfa/confirmer-activation", {
      method: "POST",
      body: JSON.stringify({ setupToken, code }),
    }),
  verifierConnexionMfa: (challengeToken: string, code: string) =>
    requete<ReponseAuth>("/api/auth/mfa/verifier-connexion", {
      method: "POST",
      body: JSON.stringify({ challengeToken, code }),
    }),
  notifications: () =>
    requete<{ notifications: Notification[]; nonLues: number }>("/api/notifications"),
  marquerNotificationLue: (id: string) =>
    requete<{ ok: true }>(`/api/notifications/${id}`, { method: "PATCH" }),
  marquerNotificationsLues: () =>
    requete<{ ok: true }>("/api/notifications/lues", { method: "PATCH" }),

  assistant: (charge: {
    messages: MessageAssistant[];
    profileDraft: BrouillonAssistant;
    diagnosticActive: boolean;
    consentGemini: boolean;
    assistantPersona: PersonaAssistant;
  }) =>
    requete<ReponseAssistant>("/api/assistant/message", {
      method: "POST",
      body: JSON.stringify(charge),
    }),
  assistantAudio: (charge: { text: string; language: "ar" | "darija"; consentGemini: boolean }) =>
    requeteAudio("/api/assistant/speech", {
      method: "POST",
      body: JSON.stringify(charge),
    }),

  /* candidat */
  profil: () => requete<{ profil: ProfilCandidat }>("/api/candidat/profil"),
  majProfil: (profil: Record<string, unknown>) =>
    requete<{ profil: ProfilCandidat }>("/api/candidat/profil", {
      method: "PUT",
      body: JSON.stringify(profil),
    }),
  envoyerCv: (fichier: File) => {
    const form = new FormData();
    form.append("cv", fichier);
    return requete<{ ok: true }>("/api/candidat/cv", { method: "POST", body: form });
  },
  recupererCv: async (candidatId?: string): Promise<Blob> => {
    const chemin = candidatId
      ? `/api/candidat/cv?candidat=${encodeURIComponent(candidatId)}`
      : "/api/candidat/cv";
    const reponse = await fetch(chemin, { credentials: "include" });
    if (!reponse.ok) {
      const brut = await reponse.text();
      let donnees: { erreur?: string } | null = null;
      if (brut) {
        try {
          donnees = JSON.parse(brut) as { erreur?: string };
        } catch {
          donnees = null;
        }
      }
      throw new ErreurApi(donnees?.erreur ?? `Erreur ${reponse.status} (${reponse.statusText})`, reponse.status);
    }

    const contentType = (reponse.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const pdf = contentType === "application/pdf";
    const docx = contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (!pdf && !docx) {
      throw new ErreurApi("Le fichier reçu n'est ni un PDF ni un DOCX.", 502);
    }
    const fichier = await reponse.blob();
    if (fichier.size === 0) throw new ErreurApi("Le fichier reçu est vide.", 502);
    const signature = new Uint8Array(await fichier.slice(0, 4).arrayBuffer());
    const signatureValide = pdf
      ? signature[0] === 0x25 && signature[1] === 0x50 && signature[2] === 0x44 && signature[3] === 0x46
      : signature[0] === 0x50 && signature[1] === 0x4b && signature[2] === 0x03 && signature[3] === 0x04;
    if (!signatureValide) {
      throw new ErreurApi("Le contenu du CV ne correspond pas à son format.", 502);
    }
    return new Blob([fichier], { type: contentType });
  },
  supprimerCv: () => requete<{ ok: true }>("/api/candidat/cv", { method: "DELETE" }),
  envoyerPhotoCandidat: (fichier: File) => {
    const form = new FormData();
    form.append("photo", fichier);
    return requete<{ ok: true }>("/api/candidat/photo", { method: "POST", body: form });
  },
  supprimerPhotoCandidat: () => requete<{ ok: true }>("/api/candidat/photo", { method: "DELETE" }),
  supprimerCompte: () => requete<{ ok: true }>("/api/candidat/compte", { method: "DELETE" }),
  mesCandidatures: () => requete<{ candidatures: CandidatureEnvoyee[] }>("/api/candidat/candidatures"),
  mesContacts: () => requete<{ contacts: Contact[] }>("/api/candidat/contacts"),
  repondreContact: (id: string, statut: "acceptee" | "refusee") =>
    requete<{ ok: true }>(`/api/candidat/contacts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ statut }),
    }),

  /* offres */
  offres: (filtres: { q?: string; ville?: string; province?: string; secteur?: string; type?: string } = {}) => {
    const params = new URLSearchParams();
    for (const [cle, valeur] of Object.entries(filtres)) if (valeur) params.set(cle, valeur);
    const suite = params.toString();
    return requete<{ offres: Offre[]; total: number }>(`/api/offres${suite ? `?${suite}` : ""}`);
  },
  offre: (id: string) =>
    requete<{ offre: Offre; candidature: { id: string; statut: string } | null }>(`/api/offres/${id}`),
  postuler: (offreId: string, message: string) =>
    requete<{ ok: true }>("/api/candidat/candidatures", {
      method: "POST",
      body: JSON.stringify({ offreId, message }),
    }),

  /* recruteur */
  entreprise: () => requete<{ entreprise: Entreprise }>("/api/recruteur/entreprise"),
  majEntreprise: (entreprise: Record<string, unknown>) =>
    requete<{ entreprise: Entreprise }>("/api/recruteur/entreprise", {
      method: "PUT",
      body: JSON.stringify(entreprise),
    }),
  mesOffres: () => requete<{ offres: Offre[] }>("/api/recruteur/offres"),
  creerOffre: (offre: Record<string, unknown>) =>
    requete<{ ok: true; id: string }>("/api/recruteur/offres", {
      method: "POST",
      body: JSON.stringify(offre),
    }),
  changerStatutOffre: (id: string, statut: string) =>
    requete<{ ok: true }>(`/api/recruteur/offres/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ statut }),
    }),
  candidats: (filtres: Record<string, string> = {}) => {
    const params = new URLSearchParams();
    for (const [cle, valeur] of Object.entries(filtres)) if (valeur) params.set(cle, valeur);
    const suite = params.toString();
    return requete<{ candidats: ProfilCandidat[] }>(`/api/recruteur/candidats${suite ? `?${suite}` : ""}`);
  },
  candidat: (id: string) => requete<{ candidat: ProfilCandidat; aPostule: boolean }>(`/api/recruteur/candidats/${id}`),
  contacter: (candidatId: string, message: string) =>
    requete<{ ok: true }>("/api/recruteur/contacts", {
      method: "POST",
      body: JSON.stringify({ candidatId, message }),
    }),
  candidaturesRecues: () => requete<{ candidatures: CandidatureRecue[] }>("/api/recruteur/candidatures"),
  changerStatutCandidature: (id: string, statut: string) =>
    requete<{ ok: true }>(`/api/recruteur/candidatures/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ statut }),
    }),
  tableauDeBord: () =>
    requete<{
      offres: { total: number; publiees: number; cloturees: number };
      candidatures: Record<string, number>;
      contacts: Record<string, number>;
    }>("/api/recruteur/tableau-de-bord"),

  /* administration */
  entreprisesAdmin: (statut = "") =>
    requete<{ entreprises: (Entreprise & { email: string; creeLe: string })[] }>(
      `/api/admin/entreprises${statut ? `?statut=${statut}` : ""}`,
    ),
  verifierEntreprise: (id: string, statut: "verifiee" | "refusee" | "en_attente", motif = "") =>
    requete<{ ok: true }>(`/api/admin/entreprises/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ statut, motif }),
    }),
  statistiquesAdmin: () =>
    requete<{
      comptes: Record<string, number>;
      offres: Record<string, number>;
      entreprises: Record<string, number>;
      candidatures: number;
    }>("/api/admin/statistiques"),
  utilisateursAdmin: (q = "") =>
    requete<{ utilisateurs: CompteAdmin[] }>(
      `/api/admin/utilisateurs${q ? `?q=${encodeURIComponent(q)}` : ""}`,
    ),
  changerRole: (id: string, role: Exclude<Role, "admin">) =>
    requete<{ ok: true; role: Role }>(`/api/admin/utilisateurs/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
};
