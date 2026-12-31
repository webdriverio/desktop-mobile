---
name: file-upstream-gap
description: Handles a feature or fix that's blocked by something outside this repo, such as a framework, driver, browser engine or CI image - proves the cause is upstream, looks for an existing report, drafts a new one with a minimal repro, and sets up our issue and a test that notices the fix. Also checks whether existing blocks have been fixed. Use when a feature "needs an upstream fix", when writing or updating an upstream issue, when a test of broken upstream behaviour starts to fail, when a dependency bump may unblock something, or before calling anything blocked in a plan, audit or release.
---

# File an Upstream Gap

A block needs three things: a report upstream, an open issue here, and a test that fails when the fix arrives. To check blocks we already have, go to [step 5](#5-check-for-a-fix).

**Don't post anything outside this repo until the user has read the exact text and said yes.** That covers issues, comments, PRs and chat messages. The user's name is on it, and they'll have to answer the replies.

## 1. Prove it's upstream

- **Reproduce it without our code:** a small app on the framework alone, or a direct call to the driver. It's the first thing a maintainer asks for. If you can't, you don't yet know that it's upstream.
- **Try their newest release,** and read the code on their default branch. It may be fixed already.
- **Find the line that causes it.** Read their source at the version we use, and link to that tag or commit, since links to a branch drift.
- **Find the right project.** The fault may be a layer below the one you see: Dioxus and Tauri use wry and tao, which use WebKit or WebView2, and an Appium driver uses WebDriverAgent or UiAutomator2.
- **Check that it isn't deliberate.** A security restriction, for example, won't be reverted. Ask for a supported way to do what we need instead.

If our code can work around it cleanly, do that as well. Mark the line `// Workaround for owner/repo#N; drop once a fix lands`.

## 2. Look for an existing report

Search open and closed issues **and PRs,** for the symptom, the function names and the error text.

| What you find | What to do |
| --- | --- |
| Open, same cause | Use it. Comment only if you have something new, such as a smaller repro, the cause, or another platform or version |
| Closed as fixed | Find the release that has it, then go to [step 5](#5-check-for-a-fix) |
| Closed as a duplicate | Follow it to the other issue, which may still be open |
| Declined | Read why. Don't send the same change again: look for another route, or treat it as permanent |
| Nothing | Write one |

## 3. Draft the report

Read the project's contributing guide, issue template and any AI policy **now**, since they change. Some projects close PRs that look generated, don't allow AI-written replies to reviewers, or prefer issues to PRs. Tell the user what applies. If a project wants AI use disclosed, the user decides what to say.

Keep it short. Our reports that were fixed within a day, such as tauri-apps/tauri#16214, gave the exact cause and a repro that anyone could run. Include only:

1. What goes wrong, in a sentence that makes sense to someone who has never heard of our services.
2. The smallest repro, as code or commands that you have run, with what you expected and what you got. If it can be a test in their suite, better still.
3. Versions and platforms, including the ones where it works.
4. The cause, with links to the source, and a fix if it's small.
5. For a feature: what a test tool needs, and what we do without it. State it as one maintainer to another, not as a request for permission.

- **One issue per fix,** so that each can be closed. For three or more in one project, add a short umbrella issue that links them, including those other people opened.
- **Send a PR** only if it's small, the project takes them, and the user wants to see it through review.
- **If there's no public tracker,** say so in our issue, with where else to report it. CrabNebula's macOS driver is closed source, and its support is on Discord.
- Leave out local paths, private details and `@` mentions.

## 4. Set up our side

**The issue.** Search first, and add to one that covers it. Otherwise open one, labelled `status:blocked` and with its `scope:`. Keep it open until everything it lists is done. It needs:

- what a user can't do, and on which platforms, providers or versions
- the cause, and each upstream issue as `owner/repo#N` or a full link, since the command in step 5 misses a bare `#N`; or "not reported yet"
- **when it's fixed:** every test to flip, and every workaround, guard, CI exclusion and docs line to remove, by file

**The test.** Assert today's broken behaviour, only where it's broken, in a job that CI requires:

```ts
// WebKitWebDriver sends a shadow root as an element reference (#1052). When WebKit fixes that, this check
// fails: drop the Linux branch then, and close the issue.
if (process.platform === 'linux') {
  expect(result).toEqual(anElementReference());
  return;
}
```

- **Don't skip the test or exclude the suite.** Nobody is told when the fix arrives.
- Assert the exact wrong result, not that something fails. A loose check goes red for other reasons, or never.
- If it's a race, or the app can't start, no test can do this. Say so in the issue, with the command to run by hand after each bump of that dependency.

**The service.** Throw a clear error if the feature can't work, and list it in the README with the issue.

## 5. Check for a fix

Do this when a test from step 4 fails, when the dependency is bumped, and before an audit, a plan or a 1.0 release. This lists every upstream issue that our blocked issues and our code mention, but not those only in Markdown files:

```sh
R=webdriverio/desktop-mobile
{
  gh issue list -R $R --label status:blocked --limit 100 --json body,comments --jq '.[] | .body, .comments[].body'
  git grep -hIE '#[0-9]|/(issues|pull)/[0-9]' -- ':!*.md' ':!*lock*'
} | sed -E 's,github\.com/([^/]+/[^/]+)/(issues|pull)/,\1#,g' |
  grep -oE '[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+#[0-9]+' | grep -v "^$R#" | sort -u |
  xargs -P 8 -I{} sh -c 'gh api "repos/${1%#*}/issues/${1#*#}" --jq "[.state, (.closed_at // \"-\")[0:10], \"$1\", .title] | @tsv"' _ {} | sort
```

Some are only background. `git grep` the number of a closed one to see whether anything waits on it.

**Closed doesn't mean fixed for us.** For each closed one that something waits on:

1. Find the first release with the fix, and compare it with the version our fixtures use.
2. Read the change. It may fix part of what we need, or a different case.
3. Run the test, or the suite that was left out. For a race, run it several times with retries off (`--specFileRetries 0 --mochaOpts.retries 0`). If it runs in CI, check whether recent jobs still needed their retries.

| Result | Next step |
| --- | --- |
| Fixed | Do the "when it's fixed" list in one PR, and close our issue if nothing is left |
| Partly fixed | Do what you can, and update our issue. If what's left has no open report, go back to step 2 |
| Fixed, but our packages support versions without it | Keep the workaround until the oldest supported version has the fix, and say so next to it |
| Declined | Record why, take "once it's fixed" out of the docs, and find another route |
| Still open | Nothing. Don't ask for news unless you have some |

## 6. Report

Tell the user the cause and how you proved it, what already exists upstream, and what changed or needs changing here. Then give the full text of anything to post, and where it would go, and ask.
