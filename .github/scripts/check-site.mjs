// Checks the static site before a merge. No dependencies; run from the repository root:
//   node .github/scripts/check-site.mjs [base-ref]
// With a base ref, also rejects oversized files added or changed since that ref.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const DOMAIN = "parabfarmskarjat.in";
const MAX_MB = 5;
const errors = [];

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);

// Compare with git's file list, not the disk alone: GitHub Pages is case-sensitive, Windows is not.
const files = new Set(
  git("ls-files", "-z", "--cached", "--others", "--exclude-standard").filter((f) => existsSync(f)),
);

// Returns the repository path of a local reference, or null if it is external, missing or a bare #anchor.
function resolveLocal(ref, from) {
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return null;
  const clean = decodeURIComponent(ref.split(/[?#]/)[0]);
  if (!clean) return null;
  const file = clean.startsWith("/")
    ? path.posix.normalize(clean.slice(1)) || "index.html"
    : path.posix.join(path.posix.dirname(from), clean);
  if (files.has(file)) return file;
  errors.push(`${from}: "${ref}" does not exist (names are case-sensitive)`);
  return null;
}

// CNAME keeps the custom domain connected.
const cname = existsSync("CNAME") ? readFileSync("CNAME", "utf8").trim() : "(missing)";
if (cname !== DOMAIN) errors.push(`CNAME: expected ${DOMAIN}, found ${cname}`);

// index.html: local files, #anchors and duplicate ids.
const html = readFileSync("index.html", "utf8").replace(/<!--[\s\S]*?-->/g, "");
const attr = (name) =>
  [...html.matchAll(new RegExp(`\\s(?:${name})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "gi"))].map((m) =>
    (m[1] ?? m[2]).trim(),
  );

const ids = attr("id");
for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) {
  errors.push(`index.html: id "${id}" is used more than once`);
}

const loaded = new Set();
for (const ref of attr("src|href|poster")) {
  const anchor = ref.match(/^(?:index\.html)?#(.+)$/);
  if (anchor && !ids.includes(anchor[1])) errors.push(`index.html: no element has the id "${anchor[1]}"`);
  const file = resolveLocal(ref, "index.html");
  if (file) loaded.add(file);
}

// Files the page loads: url() targets in CSS, syntax in JavaScript.
for (const file of loaded) {
  if (file.endsWith(".css")) {
    const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi)) {
      resolveLocal((m[1] ?? m[2] ?? m[3]).trim(), file);
    }
  } else if (file.endsWith(".js")) {
    try {
      new vm.Script(readFileSync(file, "utf8"), { filename: file });
    } catch (e) {
      errors.push(`${file}: ${e.message}`);
    }
  }
}

const base = process.argv[2];
if (base) {
  for (const file of git("diff", "-z", "--name-only", "--diff-filter=d", base, "--")) {
    const mb = existsSync(file) ? statSync(file).size / 1024 / 1024 : 0;
    if (mb > MAX_MB) errors.push(`${file}: ${mb.toFixed(1)} MB, the limit is ${MAX_MB} MB. Compress it first`);
  }
}

if (errors.length) {
  for (const e of errors) console.log(process.env.GITHUB_ACTIONS ? `::error::${e}` : `FAIL  ${e}`);
  process.exit(1);
}
console.log(`Site checks passed (${loaded.size} local files referenced by index.html).`);
