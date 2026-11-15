// The release lock: stop pushes to the production branch from deploying.
//
//   npm run release -- status            what is tagged, what is locked
//   npm run release -- lock [branch]     edit vercel.json so pushes to the branch no longer deploy
//   npm run release -- unlock [branch]   undo that
//
// The branch defaults to master. `lock` and `unlock` only edit vercel.json:
// the change takes effect when it is committed and pushed. The whole order of
// a release is in docs/release.md.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { isLocked, setLock } from "./lib/release.mjs";

const [command = "status", branch = "master"] = process.argv.slice(2);
const read = () => JSON.parse(readFileSync("vercel.json", "utf8"));
const git = (...args) => {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

if (command === "lock" || command === "unlock") {
  const next = setLock(read(), branch, command === "lock");
  writeFileSync("vercel.json", `${JSON.stringify(next, null, 2)}\n`);
  console.log(
    command === "lock"
      ? `vercel.json now keeps pushes to "${branch}" from deploying. Commit and push it: that push, and every later one, deploys nothing.`
      : `vercel.json lets pushes to "${branch}" deploy again. Commit and push it: that push deploys.`,
  );
} else if (command === "status") {
  const tagged = git("rev-parse", "--verify", "--quiet", "submission^{commit}");
  console.log(tagged ? `Tag "submission" is commit ${tagged.slice(0, 7)}: ${git("log", "-1", "--format=%s", tagged)}` : 'There is no "submission" tag yet.');
  console.log(isLocked(read(), branch) ? `Pushes to "${branch}" do not deploy: production is locked.` : `Pushes to "${branch}" deploy: production is not locked.`);
  const head = git("rev-parse", branch);
  if (tagged && head) {
    const ahead = git("rev-list", "--count", `${tagged}..${head}`);
    console.log(ahead === "0" ? `"${branch}" is at the tagged commit.` : `"${branch}" is ${ahead} commit(s) past the tag; with the lock in, none of them is deployed.`);
  }
} else {
  console.error("Use: npm run release -- status | lock [branch] | unlock [branch]");
  process.exit(1);
}
