/**
 * The release lock, as a change to vercel.json.
 *
 * Vercel reads `git.deploymentEnabled` from the commit that is pushed: a
 * branch set to false there is not deployed. Locking the production branch
 * this way means a later push, by accident or not, cannot change what the
 * judged address serves. The deployment that was live when the lock went in
 * stays live.
 */

/** A copy of the configuration with deployments for `branch` switched off (`locked`) or back on. */
export function setLock(config, branch, locked) {
  const enabled = config.git?.deploymentEnabled;
  if (enabled === false) {
    throw new Error("deploymentEnabled is false for every branch: change it by hand, this command only knows one branch");
  }
  const branches = { ...(typeof enabled === "object" && enabled !== null ? enabled : {}) };
  if (locked) branches[branch] = false;
  else delete branches[branch];

  const { git, ...rest } = config;
  const { deploymentEnabled: _dropped, ...otherGit } = git ?? {};
  const nextGit = Object.keys(branches).length > 0 ? { ...otherGit, deploymentEnabled: branches } : otherGit;
  return Object.keys(nextGit).length > 0 ? { ...rest, git: nextGit } : rest;
}

/** Whether pushes to `branch` are kept from deploying. */
export function isLocked(config, branch) {
  const enabled = config.git?.deploymentEnabled;
  if (enabled === false) return true;
  return typeof enabled === "object" && enabled !== null && enabled[branch] === false;
}
