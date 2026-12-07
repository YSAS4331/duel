import { cp, mkdir, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const out = "dist/packages/Duel.mcaddon";

await mkdir("dist/packages", { recursive: true });
await mkdir("dist/behavior_packs/duel", { recursive: true });
await mkdir("dist/resource_packs/duel", { recursive: true });
await cp("behavior_pack", "dist/behavior_packs/duel", { recursive: true });
await cp("resource_pack", "dist/resource_packs/duel", { recursive: true });
await cp("manifest.json", "dist/behavior_packs/duel/manifest.json");

await rm(out, { force: true });
await rm("dist/packages/Duel_BP.mcpack", { force: true });
await rm("dist/packages/Duel_RP.mcpack", { force: true });

await execFileAsync("zip", ["-qr", "../../packages/Duel_BP.mcpack", "."], {
  cwd: "dist/behavior_packs/duel"
});
await execFileAsync("zip", ["-qr", "../../packages/Duel_RP.mcpack", "."], {
  cwd: "dist/resource_packs/duel"
});
await execFileAsync("zip", ["-q", "Duel.mcaddon", "Duel_BP.mcpack", "Duel_RP.mcpack"], {
  cwd: "dist/packages"
});
console.log(`Created ${out} with Behavior Pack and Resource Pack`);
