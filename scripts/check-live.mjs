// Does the page being served at the live site match mirror-lab.html in this repo, byte for byte?
// Usage: node scripts/check-live.mjs [url]     (default: https://universalnaturalintelligence.com/mirror-lab)
// Exit 0 if identical, 1 if different or unreachable. Reads one public page; sends nothing.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const url = process.argv[2] ?? "https://universalnaturalintelligence.com/mirror-lab";
const sha = (b) => createHash("sha256").update(b).digest("hex");
// git stores the page with LF line endings and the site serves it that way; normalise a Windows checkout the same way.
const local = Buffer.from(readFileSync(new URL("../mirror-lab.html", import.meta.url), "utf8").replace(/\r\n/g, "\n"), "utf8");
try {
  const res = await fetch(url, { headers: { "accept-encoding": "identity" } });
  const live = Buffer.from(await res.arrayBuffer());
  console.log(`live  ${res.status} ${live.length} bytes sha256 ${sha(live)}`);
  console.log(`local     ${local.length} bytes sha256 ${sha(local)}`);
  console.log(sha(live) === sha(local) ? "MATCH: the live page is this repo's mirror-lab.html" : "DIFFERENT: the live page is not this repo's mirror-lab.html");
  process.exitCode = sha(live) === sha(local) ? 0 : 1;   // set, don't exit(): exit() while the socket closes trips a libuv assertion on Windows
} catch (e) {
  console.error("could not fetch", url, String(e));
  process.exitCode = 1;
}
