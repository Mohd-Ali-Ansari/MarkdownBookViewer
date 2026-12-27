import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = path.resolve(import.meta.dirname, "..");
const pkgPath = path.join(rootDir, "package.json");
const noBump = process.argv.includes("--no-bump");

const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
if (!noBump) {
  const parts = String(pkg.version || "1.0.0").split(".").map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  pkg.version = parts.slice(0, 3).join(".");
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf-8");
  console.log(`[build-update] Bumped version to ${pkg.version}`);
} else {
  console.log(`[build-update] Keeping version ${pkg.version}`);
}

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const builderCmd =
  process.platform === "win32"
    ? path.join(rootDir, "node_modules", ".bin", "electron-builder.cmd")
    : path.join(rootDir, "node_modules", ".bin", "electron-builder");

console.log("[build-update] Building renderer + electron...");
execSync(`${npmCmd} run build`, { cwd: rootDir, stdio: "inherit" });

console.log("[build-update] Packaging Windows one-click NSIS installer...");
execSync(`"${builderCmd}" --win nsis`, { cwd: rootDir, stdio: "inherit" });

const expectedExe = path.join(rootDir, "release", `Markdown Book Viewer Setup ${pkg.version}.exe`);
if (fs.existsSync(expectedExe)) {
  console.log(`[build-update] New installer ready: ${expectedExe}`);
} else {
  console.log(`[build-update] Build complete. Check ${path.join(rootDir, "release")}`);
}
