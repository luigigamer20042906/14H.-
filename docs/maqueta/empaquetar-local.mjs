import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Un script clásico permite usar texturas WebGL al abrir index.html desde el ZIP.
const folder = fileURLToPath(new URL("../../assets/recorrido/", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "14h-local-"));
const textures = { barrio: "barrio", embalse: "embalse", red: "red", cierre: "red-luminarias" };
const inline = async (file) => "data:image/webp;base64," + await readFile(join(folder, file), "base64");

try {
  const assets = Object.fromEntries(await Promise.all(Object.entries(textures).map(
    async ([scene, file]) => [scene, {
      image: await inline(file + ".webp"),
      depth: await inline(`profundidad/${file}.webp`),
    }],
  )));
  const entry = join(temporary, "entrada.mjs");
  await writeFile(entry, `
    import { createPhotoRenderer } from ${JSON.stringify(join(folder, "foto-3d.js"))};
    const assets = ${JSON.stringify(assets)};
    export function createLocalRenderer(options) {
      return createPhotoRenderer({ ...options, assets });
    }
  `);
  const bundle = join(folder, "foto-3d-local.js");
  const options = [
    entry, "--bundle", "--format=iife", "--global-name=Recorrido14H", "--minify",
    "--legal-comments=inline", `--outfile=${bundle}`,
    "--banner:js=/* Generado por docs/maqueta/empaquetar-local.mjs. */",
  ];
  const esbuild = process.env.ESBUILD;
  const args = esbuild ? options : ["--yes", "esbuild@0.25.12", ...options];
  execFileSync(esbuild || "npx", args, { stdio: "inherit" });
  const code = await readFile(bundle, "utf8");
  await writeFile(bundle, code.replace(/[ \t]+$/gm, "").replace(/^[ \t]+/gm, (indent) => indent.replace(/\t/g, "  ")));
} finally {
  await rm(temporary, { force: true, recursive: true });
}
