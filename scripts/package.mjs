import { cp, mkdir, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const out = "dist/packages/Duel.mcaddon";

await mkdir("dist/packages", { recursive: true });
await cp("manifest.json", "dist/behavior_packs/duel/manifest.json");
await rm(out, { force: true });
await execFileAsync("zip", ["-qr", "../packages/Duel.mcaddon", "duel"], {
  cwd: "dist/behavior_packs"
});
console.log(`Created ${out}`);
