import { copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(projectRoot, "dist");
const outputRelativeToRoot = relative(projectRoot, outputDirectory);

if (
  outputRelativeToRoot === "" ||
  outputRelativeToRoot === ".." ||
  outputRelativeToRoot.startsWith(`..${sep}`)
) {
  throw new Error("Vercel output directory must be a child of the repository root.");
}

const files = [
  ["legacy/index.html", "index.html"],
  ["legacy/login.html", "login.html"],
  ["legacy/admin_dashboard.html", "admin_dashboard.html"],
  ["legacy/maintenance_dashboard.html", "maintenance_dashboard.html"],
  ["legacy/users.html", "users.html"],
  ["legacy/css/glass_auth.css", "css/glass_auth.css"],
  ["legacy/css/glass_dashboard.css", "css/glass_dashboard.css"],
  ["legacy/js/login.js", "js/login.js"],
  ["legacy/js/supabase_auth.js", "js/supabase_auth.js"],
  ["legacy/js/supabase_client.js", "js/supabase_client.js"],
  ["legacy/js/supabase_config.js", "js/supabase_config.js"],
  ["legacy/js/admin_dashboard.js", "js/admin_dashboard.js"],
  ["legacy/js/maintenance_dashboard.js", "js/maintenance_dashboard.js"],
  ["legacy/js/users.js", "js/users.js"],
  ["assets/logo.png", "assets/logo.png"],
];

await rm(outputDirectory, { recursive: true, force: true });

for (const [sourcePath, outputPath] of files) {
  const source = resolve(projectRoot, sourcePath);
  const destination = resolve(outputDirectory, outputPath);
  const destinationRelativeToOutput = relative(outputDirectory, destination);

  if (
    destinationRelativeToOutput === ".." ||
    destinationRelativeToOutput.startsWith(`..${sep}`)
  ) {
    throw new Error(`Build output path escapes dist: ${outputPath}`);
  }

  await mkdir(dirname(destination), { recursive: true });
  await copyFile(source, destination);
}

console.log(`Created static Vercel site in ${outputDirectory} (${files.length} files).`);
