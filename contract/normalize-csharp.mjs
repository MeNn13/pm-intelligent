import { readFile, writeFile } from "node:fs/promises";

const output = new URL("../src/PMIntelligent.API/Contracts/ApiContracts.g.cs", import.meta.url);
const source = await readFile(output, "utf8");

// NSwag's C# template adds indentation to empty lines.
await writeFile(output, source.replace(/[ \t]+$/gm, ""));
