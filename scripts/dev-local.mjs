import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const config = "worker/wrangler.jsonc";
const wrangler = resolve(root, "node_modules/wrangler/bin/wrangler.js");
const vite = resolve(root, "node_modules/vite/bin/vite.js");
const devVars = resolve(root, "worker/.dev.vars");

function hasGeminiKey() {
  if (!existsSync(devVars)) return false;
  return readFileSync(devVars, "utf8")
    .split(/\r?\n/)
    .some((line) => {
      const match = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.*?)\s*$/);
      if (!match) return false;
      const value = match[1];
      const quoted =
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"));
      return quoted ? value.slice(1, -1).trim().length > 0 : value.length > 0;
    });
}

function runOnce(script, args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: root,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`${script} a échoué (${signal ?? `code ${code}`}).`));
    });
  });
}

async function main() {
  if (!hasGeminiKey()) {
    throw new Error(
      "GEMINI_API_KEY est absent ou vide dans worker/.dev.vars. " +
        "Obtenez le fichier de configuration confidentiel auprès de l'organisateur; " +
        "ne placez jamais la clé dans le dépôt.",
    );
  }
  if (!existsSync(wrangler) || !existsSync(vite)) {
    throw new Error("Dépendances absentes. Exécutez d'abord npm ci.");
  }

  console.log("Application des migrations D1 locales...");
  await runOnce(wrangler, [
    "d1",
    "migrations",
    "apply",
    "atnm",
    "--local",
    "--config",
    config,
  ]);

  const children = [];
  let stopping = false;
  const stop = (exitCode = 0) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = exitCode;
    for (const child of children) child.kill();
  };

  process.on("SIGINT", () => stop(0));
  process.on("SIGTERM", () => stop(0));

  const start = (script, args) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: root,
      stdio: "inherit",
    });
    children.push(child);
    child.once("error", (error) => {
      console.error(`Impossible de démarrer ${script}: ${error.message}`);
      stop(1);
    });
    child.once("exit", (code, signal) => {
      if (!stopping) {
        console.error(`${script} s'est arrêté (${signal ?? `code ${code}`}).`);
        stop(code ?? 1);
      }
    });
  };

  console.log("Lancement de l'API (8787) et de l'interface (3000). Ctrl+C pour arrêter.");
  start(wrangler, ["dev", "--config", config, "--port", "8787", "--local"]);
  start(vite, ["--host", "0.0.0.0", "--port", "3000"]);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
