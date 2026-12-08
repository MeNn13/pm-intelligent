import { readFileSync } from "node:fs";

const manifestPath = new URL("./dist/.vite/manifest.json", import.meta.url);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const initialFiles = new Set();

function collectInitialFiles(entry) {
  const { file, imports = [] } = manifest[entry];

  if (initialFiles.has(file)) {
    return;
  }

  initialFiles.add(file);

  for (const dependency of imports) {
    collectInitialFiles(dependency);
  }
}

for (const [entry, chunk] of Object.entries(manifest)) {
  if (chunk.isEntry) {
    collectInitialFiles(entry);
  }
}

export default [
  {
    name: "Initial JavaScript",
    path: [...initialFiles].filter((file) => file.endsWith(".js")).map((file) => `dist/${file}`),
    limit: "69875 B",
  },
];
