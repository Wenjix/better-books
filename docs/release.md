# Releasing

The competition forbids changes after the deadline. So the judged address must show one known commit, and a later push, by accident or not, must not be able to change it. This is the order that gets there.

## 1. Before the last push

```bash
npm test
npm run typecheck
npm run check:content     # fails if a real picture has no credit, a note no source, a file is missing
npm run build             # prints the bundle report; fails if the splat renderer is in the first bundle
```

Read the build's report. The first bundle should be the book and nothing else; the splat renderer belongs under "fetched only when asked for".

## 2. Deploy production

Merge to `master`. Vercel builds it as production, which reads and writes the `competition` circle. Check the address answers from that circle:

```bash
curl -si https://<production address>/api/plates/hess/count | grep -i x-marks-circle
# x-marks-circle: competition
```

Never post a test mark to this address. Test on a preview, which uses the `dev` circle.

## 3. Bake the fallback (optional)

If readers have left marks and you want them shown even when the service is slow:

```bash
npm run snapshot -- https://<production address>
```

Commit `public/marks-snapshot.json` and merge it. A production build refuses a snapshot from any circle but `competition`.

## 4. Tag the commit

When production shows the commit you mean to be judged on:

```bash
git checkout master && git pull
git tag -a submission -m "The Borodino Plate, as submitted"
git push origin submission
git rev-parse submission     # record this in the submission form
```

## 5. Lock production to it

```bash
npm run release -- lock
git add vercel.json
git commit -m "chore: lock production to the submission tag"
git push origin master
```

`lock` adds this to `vercel.json`:

```json
"git": { "deploymentEnabled": { "master": false } }
```

Vercel reads that setting from the commit being pushed, so the push that carries the lock is itself not deployed, and nor is any push to `master` after it. Production stays on the deployment made in step 2. Pushes to other branches still make previews.

Check it:

```bash
npm run release -- status
# Tag "submission" is commit abc1234: ...
# Pushes to "master" do not deploy: production is locked.
# "master" is 1 commit(s) past the tag; with the lock in, none of them is deployed.
```

and in the Vercel dashboard, under Deployments, the newest production deployment should still be the one from step 2.

This was rehearsed on a branch, not on production: with `"m6-hardening": false` in `vercel.json`, a push to that branch made no deployment; with it removed, the next push made one.

## 6. Until judging ends

The build and the marks service must stay up until 2026-12-11.

- Leave the lock in.
- Do not delete either Blob store or change `MARKS_SALT`: readers' three-mark limits and the marks themselves depend on them.
- The Hobby plan allows 2,000 Blob uploads a month across the account. Each plate takes at most 25 writes a day; past that the service answers 429 and marks stay on readers' devices. To allow more, set `MARKS_DAILY_BUDGET` on a plan that has the room. An environment variable only takes effect on a new deployment, which the lock prevents: if it must change, redeploy the tagged commit by hand (`vercel deploy --prod` from a checkout of `submission`).

## Unlocking

```bash
npm run release -- unlock
git add vercel.json && git commit -m "chore: unlock production" && git push origin master
```

That push deploys.

## A second lock, by hand

If you would rather not rely on a file in the repository: Vercel dashboard, the project, Settings, Git, and disconnect the repository. Nothing then deploys from any push until it is connected again.
