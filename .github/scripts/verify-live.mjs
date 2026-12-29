// Waits until the live site serves exactly the files in this checkout.
//   node .github/scripts/verify-live.mjs [timeout-seconds]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const SITE = "https://parabfarmskarjat.in";
const deadline = Date.now() + Number(process.argv[2] ?? 600) * 1000;
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

// Read committed content from git so Windows line endings do not matter. Pages does not publish dotfiles.
let pending = execFileSync(
  "git",
  ["ls-files", "-z", "index.html", "css", "js", "fonts", "images", "videos"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter((f) => f && !f.split("/").some((part) => part.startsWith(".")))
  .map((file) => ({
    file,
    hash: sha256(execFileSync("git", ["show", `HEAD:${file}`], { maxBuffer: 200 * 1024 * 1024 })),
  }));
const total = pending.length;

async function problem({ file, hash }) {
  try {
    const res = await fetch(`${SITE}/${encodeURI(file)}?check=${Date.now()}`, {
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return `HTTP ${res.status}`;
    return sha256(Buffer.from(await res.arrayBuffer())) === hash ? null : "differs from this commit";
  } catch (e) {
    return e.message;
  }
}

for (;;) {
  const results = await Promise.all(pending.map(async (p) => ({ ...p, why: await problem(p) })));
  pending = results.filter((r) => r.why);
  if (!pending.length) {
    console.log(`${SITE} is serving this release (${total} files match).`);
    break;
  }
  if (Date.now() + 15_000 > deadline) {
    for (const p of pending) {
      console.log(`${process.env.GITHUB_ACTIONS ? "::error::" : "FAIL  "}${p.file}: ${p.why}`);
    }
    process.exit(1);
  }
  console.log(`Waiting for GitHub Pages: ${pending.length} of ${total} files not live yet.`);
  await new Promise((r) => setTimeout(r, 15_000));
}
