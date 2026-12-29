---
name: triage-ci-failure
description: Finds out why a CI run failed and whether the PR caused it - reads the job logs and artifacts, checks the CI flake log, other runs and main, and gives each failed job a verdict and a next step (fix, rerun, merge main or open an issue). Use when a CI job or check is red, flaky, cancelled or suspiciously green, when asked whether a failure is a flake or safe to rerun, or before rerunning a job.
---

# Triage a CI Failure

Give every failed job a verdict with evidence, then a next step. Known failures are in [docs/ci-flake-log.md](../../../docs/ci-flake-log.md).

**A flake is a claim, and it needs proof.** "It's in code the PR didn't touch" and "it passed when rerun" don't prove it. A rerun hides an intermittent bug just as well.

## 1. List the failed jobs

Get the run from the PR's checks, then list its failures in every attempt:

```sh
R=webdriverio/desktop-mobile
gh api "repos/$R/actions/runs/<run>/jobs?per_page=100&filter=all" --paginate --jq '.jobs[]
  | select(.conclusion == "failure" or .conclusion == "timed_out" or .conclusion == "cancelled")
  | "attempt \(.run_attempt)  \(.id)  \(.conclusion)  \(.name)"'
```

- **`CI Summary` only repeats the others.** The jobs it needs, in `ci-status` in `ci.yml`, are the required ones. A failure in any other job doesn't block the PR, but mention it.
- **Cancelled jobs** usually mean that a newer push replaced the run. Triage the newest run instead. But a job that hits its `timeout-minutes` is also reported as `cancelled`, so check which it was:

  ```sh
  gh api "repos/$R/check-runs/<job>/annotations" --jq '.[].message'
  ```

- **Failures in several jobs may be one problem.** Group those with the same error.

## 2. Find the first error

```sh
gh api "repos/$R/actions/jobs/<job>/logs" --allow-escape-sequences | sed -E 's/^[0-9T:.-]+Z //' > <job>.log
gh api "repos/$R/actions/runs/<run>/artifacts?per_page=100" --jq '.artifacts[].name'
gh run download <run> -R $R -n <artifact> -D <folder>
```

A job's log is available once that job ends, even if the run is still going.

- Work back from the end of the log to the first thing that went wrong. Later errors often follow from it.
- Many lines that say `Error` come from tests that expect one. Look for the failed test's name, the `Failed:` line from Turborepo, or the step that failed.
- `Check Provider Results` in a Tauri job is only a summary. Find which provider's step failed.
- **For an E2E failure, always open the artifact.** The job log says what the test couldn't find, and the artifact says why: the app's and driver's logs for each worker, and on mobile a `page-source.log` of what was on the screen.

## 3. Look for it elsewhere

Check all three, comparing the **cause**, not just the job or the test's name:

1. **The flake log.** Match the signature. Statuses there can be out of date, so check the linked issue or PR.
2. **Other runs of the same job,** on `main` and on unrelated PRs. This takes about half a minute for 60 runs. GitHub sometimes returns an error for a few of them, so give the count as a minimum:

   ```sh
   gh run list -R $R --workflow ci.yml --limit 60 --json databaseId -q '.[].databaseId' > runs.txt
   cat > job-history.sh <<'SH'
   gh api "repos/webdriverio/desktop-mobile/actions/runs/$1/jobs?per_page=100&filter=all" --paginate --jq ".jobs[]
     | select(.name | contains(\"$JOB\")) | select(.conclusion != null and .conclusion != \"skipped\")
     | \"$1  attempt \(.run_attempt)  \(.conclusion)  \(((.completed_at | fromdate) - (.started_at | fromdate)) / 60 | floor)m  \(.id)  \(.name)\""
   SH
   JOB='<job name>' xargs -P 8 -n1 sh job-history.sh < runs.txt
   ```

   Leave cancelled jobs out of the count, unless they ran for as long as the job's `timeout-minutes`. Those timed out.

3. **Issues and PRs,** open and closed, for the error text.

Then read the PR's diff for a way it could cause this. A change to a shared package, a workflow or a dependency can break services outside the PR's own. It can also make CI run their tests, so old flakes show up on PRs that have nothing to do with them. CI chooses the tests from the changed files, so check which jobs ran: a service whose jobs were skipped wasn't tested.

## 4. Give a verdict

| Verdict | What proves it | Next step |
| --- | --- | --- |
| **Caused by the PR** | The diff explains the error, or it fails every time here and nowhere else | Fix it. Don't rerun |
| **`main` is broken** | The same failure on `main`, or on several PRs since the same commit | Fix `main`, then merge it into the PR |
| **Already fixed on `main`** | The fix is in `main`, but not in the commit that CI tested | Merge `main` into the PR |
| **Known flake** | The same cause as an entry in the log | Rerun it |
| **New flake** | The same cause on `main` or an unrelated PR, or both results at one commit, and a cause that isn't in the PR | Rerun it, and open an issue |
| **Fails every time, not the PR's fault** | A runner image, a service or a dependency changed | Fix or pin it. Don't rerun |
| **Not known yet** | None of the above | Say what's missing, and what would settle it |

- **A rerun tests the same commit again.** For a PR, that's its branch merged into `main` as it was when the run started, so it never picks up a later fix. Look for `Merge <branch> into <main>` in the log's checkout step.
- **The same job and the same kind of error can have different causes.** A timeout in a test that the PR added is the PR's, even if that job often times out.
- **A job that fails more than once in a row** isn't a one-off, even if it's a known flake. Look again.
- **A job that passes too fast, or with an empty log,** may have run nothing. See section C of the flake log.

## 5. Report, then act

Start with the answer: is the PR to blame, and what happens next? Then a row for each cause:

| Jobs | Cause | Verdict | Evidence | Next step |
| --- | --- | --- | --- | --- |

Link the runs. Say how often it happens, such as "at least 4 of the last 29". If it happens often, recommend a fix, not another rerun.

Rerun, push or open an issue only if you were asked to. GitHub can rerun a job only once the whole run has finished:

```sh
gh run rerun -R $R --job <job>
```

## 6. Update the flake log

Do this in a PR of its own, never in the one that failed. Collect several into one PR.

- **A new class, or a known one whose cause you found:** update its row, with the exact text to search for, the issue, and how to tell it from failures that look like it.
- **A class that's fixed:** change its status, and link the fix.
- **Each time it happened:** a row in the occurrence log. For something frequent, one row with the count is enough.
