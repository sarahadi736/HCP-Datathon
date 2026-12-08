import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outputDirectory = resolve(root, "artifacts");
const outputFile = resolve(outputDirectory, "ATNM-jury.zip");

function git(args, options = {}) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    ...options,
  }).trim();
}

const changes = git(["status", "--porcelain", "--untracked-files=normal"]);
if (changes) {
  throw new Error(
    "Le dépôt contient des changements non commités. Committez les fichiers à distribuer avant de créer l'archive.",
  );
}

const trackedFiles = git(["ls-tree", "-r", "--name-only", "HEAD"]).split(/\r?\n/);
const secretFiles = trackedFiles.filter((file) => {
  const name = file.split("/").pop();
  return (
    (name === ".dev.vars" || (name.startsWith(".dev.vars.") && name !== ".dev.vars.example")) ||
    (name === ".env" || (name.startsWith(".env.") && name !== ".env.example")) ||
    /\.(pem|key)$/i.test(name)
  );
});
if (secretFiles.length > 0) {
  throw new Error("Des fichiers potentiellement secrets sont suivis par Git; archive annulée.");
}

mkdirSync(outputDirectory, { recursive: true });
execFileSync(
  "git",
  ["archive", "--format=zip", `--output=${outputFile}`, "HEAD"],
  { cwd: root, stdio: "inherit" },
);
writeFileSync(resolve(outputDirectory, "README-secret.txt"), [
  "ATNM - configuration confidentielle pour la démonstration",
  "",
  "Cette archive ne contient aucune clé API.",
  "Transmettez séparément worker/.dev.vars par un canal chiffré autorisé.",
  "Transmettez son mot de passe par un canal distinct si le fichier est chiffré.",
  "",
].join("\n"), { flag: "w" });

console.log(`Archive créée : ${outputFile}`);
console.log("Le secret worker/.dev.vars n'a pas été inclus.");
