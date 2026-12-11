import { readFile, writeFile } from "node:fs/promises";

const output = new URL("../src/PMIntelligent.API/Contracts/ApiContracts.g.cs", import.meta.url);
const source = await readFile(output, "utf8");

// System.Text.Json uses JsonStringEnumMemberName for wire values.
await writeFile(
  output,
  source
    .replace(/[ \t]+$/gm, "")
    .replaceAll(
      "System.Runtime.Serialization.EnumMember(Value = ",
      "System.Text.Json.Serialization.JsonStringEnumMemberName(",
    ),
);
