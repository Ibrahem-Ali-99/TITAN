import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, "..");
const work = path.join(webDir, ".showcase");
const fixtures = path.join(here, "fixtures");
const basePath = process.env.SHOWCASE_BASE_PATH ?? "/TITAN";

function die(message) {
  console.error(`showcase: ${message}`);
  process.exit(1);
}

for (const required of ["snapshot.json", "manifest.json", "event-replay.jsonl"]) {
  if (!fs.existsSync(path.join(fixtures, required))) {
    die(`missing ${required}; run uv run python scripts/record_showcase_snapshot.py first`);
  }
}

fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });

for (const item of [
  "src",
  "public",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "next-env.d.ts",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "components.json",
]) {
  const from = path.join(webDir, item);
  if (fs.existsSync(from)) {
    fs.cpSync(from, path.join(work, item), { recursive: true });
  }
}

fs.symlinkSync(path.join(webDir, "node_modules"), path.join(work, "node_modules"), "junction");

const removeIfExists = (target) => {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
};
removeIfExists(path.join(work, "src", "app", "api"));
removeIfExists(path.join(work, "src", "app", "auth"));
removeIfExists(path.join(work, "src", "proxy.ts"));

fs.mkdirSync(path.join(work, "public", "showcase"), { recursive: true });
for (const file of ["snapshot.json", "manifest.json", "event-replay.jsonl", "api-manifest.json"]) {
  fs.copyFileSync(path.join(fixtures, file), path.join(work, "public", "showcase", file));
}

const manifest = JSON.parse(fs.readFileSync(path.join(fixtures, "manifest.json"), "utf8"));

fs.writeFileSync(
  path.join(work, "next.config.ts"),
  `import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: ${JSON.stringify(basePath)},
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  cacheComponents: false,
  partialPrefetching: false,
};
export default nextConfig;
`,
);

const env = {
  ...process.env,
  NEXT_PUBLIC_SHOWCASE_MODE: "replay",
  NEXT_PUBLIC_SHOWCASE_BASE_PATH: basePath,
  NEXT_PUBLIC_SHOWCASE_RECORDED_AT: manifest.recorded_at,
  NEXT_TELEMETRY_DISABLED: "1",
};

const next = path.join(webDir, "node_modules", "next", "dist", "bin", "next");
const result = spawnSync(process.execPath, [next, "build"], { cwd: work, env, stdio: "inherit" });
if (result.status !== 0) {
  die("next build failed");
}

flattenSegments(path.join(work, "out"));
const repoSegment = basePath.replace(/^\//, "");
const ghPages = path.join(work, "gh-pages", repoSegment);
fs.mkdirSync(path.dirname(ghPages), { recursive: true });
fs.cpSync(path.join(work, "out"), ghPages, { recursive: true });
console.log(`showcase: static site at ${ghPages} (serve parent gh-pages for /${repoSegment}/)`);

function flattenSegments(root) {
  let written = 0;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith("__next.")) {
        const walk = (sub, parts) => {
          for (const e of fs.readdirSync(sub, { withFileTypes: true })) {
            const p = path.join(sub, e.name);
            if (e.isDirectory()) walk(p, [...parts, e.name]);
            else {
              fs.copyFileSync(p, path.join(dir, [entry.name, ...parts, e.name].join(".")));
              written += 1;
            }
          }
        };
        walk(full, []);
      } else {
        visit(full);
      }
    }
  };
  visit(root);
  const pages = fs.readdirSync(root, { recursive: true }).filter((f) => String(f).endsWith("index.html")).length;
  console.log(`showcase: flattened ${written} segment payloads across ${pages} html entrypoints`);
}