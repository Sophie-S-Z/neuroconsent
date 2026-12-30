// Writes schema/neural-consent.schema.json from the Zod schema, for editor completion.
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { Manifest } from "../src/manifest.ts";

const schema = {
  ...z.toJSONSchema(Manifest, { io: "input" }),
  $id: "https://raw.githubusercontent.com/Sophie-S-Z/neuroconsent/main/schema/neural-consent.schema.json",
  title: "neural-consent.yaml",
};
writeFileSync("schema/neural-consent.schema.json", `${JSON.stringify(schema, null, 2)}\n`);
