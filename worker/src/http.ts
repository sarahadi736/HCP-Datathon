/** Utilitaires HTTP partagés par les routes du Worker ATNM. */

export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ASSETS: Fetcher;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_TTS_MODEL?: string;
  ASSISTANT_RATE_LIMITER: RateLimit;
  AUTH_RATE_LIMITER: RateLimit;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  MFA_ENCRYPTION_KEY?: string;
  ENV?: string;
  APP_ORIGIN?: string;
}

export const maintenant = (): string => new Date().toISOString();
export const identifiant = (): string => crypto.randomUUID();

export function json(data: unknown, init: ResponseInit = {}): Response {
  const entetes = new Headers(init.headers);
  entetes.set("content-type", "application/json; charset=utf-8");
  entetes.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers: entetes });
}

export function erreur(statut: number, message: string, details?: unknown): Response {
  return json({ erreur: message, details: details ?? null }, { status: statut });
}

export async function lireCorps<T = Record<string, unknown>>(req: Request): Promise<T> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new ErreurApi(415, "Corps JSON attendu.");
  }
  try {
    return (await req.json()) as T;
  } catch {
    throw new ErreurApi(400, "JSON invalide.");
  }
}

export class ErreurApi extends Error {
  constructor(
    public statut: number,
    message: string,
    public details: unknown = null,
  ) {
    super(message);
  }
}

export const texte = (valeur: unknown, max = 300): string =>
  typeof valeur === "string" ? valeur.trim().slice(0, max) : "";

export const emailValide = (valeur: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(valeur) && valeur.length <= 190;

export const booleen = (valeur: unknown, defaut = false): boolean =>
  typeof valeur === "boolean" ? valeur : typeof valeur === "number" ? valeur !== 0 : defaut;

export const entier = (valeur: unknown, min: number, max: number, defaut = 0): number => {
  const n = typeof valeur === "number" ? valeur : Number.parseInt(String(valeur ?? ""), 10);
  if (!Number.isFinite(n)) return defaut;
  return Math.min(max, Math.max(min, Math.trunc(n)));
};

export const listeTexte = (valeur: unknown, max = 40, maxLongueur = 80): string[] => {
  if (!Array.isArray(valeur)) return [];
  const vus = new Set<string>();
  for (const item of valeur) {
    const t = texte(item, maxLongueur);
    if (t) vus.add(t);
    if (vus.size >= max) break;
  }
  return [...vus];
};

export function lireListeJson<T>(brut: unknown, defaut: T[] = []): T[] {
  if (typeof brut !== "string") return defaut;
  try {
    const parse = JSON.parse(brut) as unknown;
    return Array.isArray(parse) ? (parse as T[]) : defaut;
  } catch {
    return defaut;
  }
}

/** Cookie de session : HttpOnly, SameSite=Lax, Secure hors développement local. */
export function cookieSession(jeton: string, maxAgeSecondes: number, secure: boolean): string {
  const parties = [
    `atnm_session=${jeton}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSecondes}`,
  ];
  if (secure) parties.push("Secure");
  return parties.join("; ");
}

export function cookieSupprime(): string {
  return "atnm_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
}

export function lireCookie(req: Request, nom: string): string | null {
  const brut = req.headers.get("cookie");
  if (!brut) return null;
  for (const morceau of brut.split(";")) {
    const [cle, ...reste] = morceau.trim().split("=");
    if (cle === nom) return decodeURIComponent(reste.join("="));
  }
  return null;
}

/** Refuse les mutations venues d'une autre origine (protection CSRF complémentaire au SameSite). */
export function origineAutorisee(req: Request, env: Env): boolean {
  const origine = req.headers.get("origin");
  if (!origine) return true; // requêtes same-origin sans Origin (formulaires, curl)
  const autorisees = new Set<string>();
  if (env.APP_ORIGIN) autorisees.add(env.APP_ORIGIN.replace(/\/$/, ""));
  const hote = req.headers.get("host");
  if (hote) {
    autorisees.add(`https://${hote}`);
    autorisees.add(`http://${hote}`);
  }
  return autorisees.has(origine.replace(/\/$/, ""));
}

export const estLocal = (req: Request): boolean => {
  const hote = (req.headers.get("host") ?? "").split(":")[0];
  return hote === "localhost" || hote === "127.0.0.1" || hote === "0.0.0.0";
};
