// Marks tools as live in the registry: node scripts/set-live.mjs age bmi ...
import { readFileSync, writeFileSync } from "node:fs";
const file = new URL("../src/tools/registry.ts", import.meta.url);
let src = readFileSync(file, "utf8");
for (const id of process.argv.slice(2)) {
  const re = new RegExp(`(id: "${id}",[\\s\\S]*?status: )"soon"`);
  if (!re.test(src)) throw new Error(`not found or already live: ${id}`);
  src = src.replace(re, '$1"live"');
}
writeFileSync(file, src);
