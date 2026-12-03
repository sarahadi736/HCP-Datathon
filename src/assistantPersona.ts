import type { MessageAssistant, PersonaAssistant, Role } from "./api";

export const PERSONA_ADMIN: PersonaAssistant = "investisseur";

export const MESSAGE_INITIAL_ADMIN: MessageAssistant = {
  role: "assistant",
  content:
    "Bonjour, je m'appelle Atlas, votre assistant. Je peux vous aider à explorer les données territoriales, les secteurs régionaux, les métiers, les formations et les offres disponibles.",
};

export const SUGGESTIONS_ADMIN = [
  "Quelles tendances ressortent des données régionales disponibles ?",
  "Quelles compétences et formations sont disponibles dans la région ?",
  "Quels indicateurs permettent de comprendre l'emploi régional ?",
];

export function personaAssistantPourRole(role: Role | null | undefined): PersonaAssistant | null {
  if (role === "candidat" || role === "recruteur") return role;
  return role === "admin" ? PERSONA_ADMIN : null;
}
