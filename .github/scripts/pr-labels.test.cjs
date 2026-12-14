const test = require("node:test");
const assert = require("node:assert/strict");
const { refreshReadiness, labelStale } = require("./pr-labels.cjs");
const { clearReadyLabel, reportCiResult } = require("./ci-report.cjs");

function review(state, oid = "new", login = "reviewer") {
  return { state, commit: { oid }, author: { login, __typename: "User" } };
}

function fixture() {
  const pr = {
    number: 7,
    base: { ref: "main" },
    state: "open",
    mergeable: true,
    draft: false,
    user: { login: "author" },
    head: { sha: "new", ref: "topic", repo: { id: 1, full_name: "fork/repo" } },
    labels: [{ name: "unrelated" }],
  };
  const run = {
    run_number: 1,
    head_repository: { id: 1 },
    head_branch: "topic",
    pull_requests: [],
    conclusion: "success",
  };
  const state = { reviews: [], decision: null, runs: [run] };
  const github = {
    graphql: async (_, { after }) => ({
      repository: {
        pullRequest: {
          headRefOid: pr.head.sha,
          reviewDecision: state.decision,
          latestOpinionatedReviews: {
            nodes: state.reviews.slice(Number(after), Number(after) + 1),
            pageInfo: {
              hasNextPage: Number(after) + 1 < state.reviews.length,
              endCursor: String(Number(after) + 1),
            },
          },
        },
      },
    }),
    rest: {
      pulls: { get: async () => ({ data: structuredClone(pr) }) },
      actions: {
        listJobsForWorkflowRun: async () => ({ data: { jobs: state.jobs } }),
        listWorkflowRuns: async ({ head_sha, workflow_id, event }) => {
          assert.equal(workflow_id, "validate.yml");
          if (event === "workflow_dispatch")
            return { data: { workflow_runs: state.manual ?? [] } };
          assert.equal(head_sha, pr.head.sha);
          return { data: { workflow_runs: state.runs } };
        },
      },
      issues: {
        getLabel: async () => {},
        addLabels: async ({ labels }) =>
          pr.labels.push(...labels.map((name) => ({ name }))),
        removeLabel: async ({ name }) => {
          pr.labels = pr.labels.filter((label) => label.name !== name);
        },
      },
    },
  };
  const args = {
    github,
    core: { info() {} },
    context: { repo: { owner: "org", repo: "repo" } },
    number: pr.number,
  };
  const expectLabels = (...expected) =>
    assert.deepEqual(
      pr.labels.map((l) => l.name).sort(),
      ["unrelated", ...expected].sort(),
    );
  return {
    pr,
    state,
    run,
    args,
    expectLabels,
    refresh: async (...expected) => {
      await refreshReadiness(args);
      expectLabels(...expected);
    },
  };
}

test("change requests survive failed revisions, then return to review until reapproved", async () => {
  const { pr, state, run, args, refresh, expectLabels } = fixture();
  await refresh("ready for review");
  state.reviews = [review("APPROVED")];
  await refresh("ready to merge");
  state.reviews = [review("CHANGES_REQUESTED")];
  await refresh("revision requested");
  pr.head.sha = "revision";
  await clearReadyLabel({
    ...args,
    headSha: "revision",
    headRepo: "fork/repo",
    prNumber: 7,
  });
  expectLabels("revision requested");
  run.conclusion = "failure";
  await refresh("revision requested");
  run.conclusion = "success";
  await refresh("ready for review");
  state.reviews.push(review("APPROVED", "revision", "other"));
  await refresh("ready for review");
  state.reviews = [review("APPROVED", "revision")];
  await refresh("ready to merge");
  pr.head.sha = "later";
  await clearReadyLabel({
    ...args,
    headSha: "later",
    headRepo: "fork/repo",
    prNumber: 7,
  });
  expectLabels();
  await refresh("ready for review");
});

test("only current human approvals count, respecting review rules and dismissals", async () => {
  const { state, refresh } = fixture();
  const bot = review("APPROVED");
  bot.author.__typename = "Bot";
  state.reviews = [
    bot,
    review("APPROVED", "new", "author"),
    review("COMMENTED"),
    review("DISMISSED"),
    review("APPROVED", "old"),
  ];
  await refresh("ready for review");
  state.reviews = [review("APPROVED")];
  state.decision = "REVIEW_REQUIRED";
  await refresh("ready for review");
  state.decision = "APPROVED";
  await refresh("ready to merge");
  state.reviews.push(review("CHANGES_REQUESTED", "new", "second"));
  await refresh("revision requested");
  state.reviews.pop();
  await refresh("ready to merge");
});

test("stale, draft, conflicting and unknown PRs cannot be ready to merge", async () => {
  const { pr, state, refresh, args, expectLabels } = fixture();
  state.reviews = [review("APPROVED")];
  await refresh("ready to merge");
  pr.mergeable = false;
  await refresh("merge conflict");
  pr.mergeable = null;
  await refreshReadiness({ ...args, pr });
  expectLabels("merge conflict");
  pr.mergeable = true;
  pr.draft = true;
  await refresh();
  pr.draft = false;
  await refresh("ready to merge");
  const now = Date.now();
  const cutoff = now - 21 * 86400000;
  pr.created_at = new Date(cutoff - 1).toISOString();
  args.github.paginate = async (_, options) => {
    assert.equal(options.base, "main");
    assert.equal(options.state, "open");
    return [
      pr,
      { number: 8, labels: [], created_at: new Date(cutoff).toISOString() },
      {
        number: 9,
        labels: [{ name: "Stale" }],
        created_at: new Date(now).toISOString(),
      },
    ];
  };
  assert.deepEqual(await labelStale(args, now), [8]);
  state.reviews = [review("CHANGES_REQUESTED")];
  await refresh("stale");
});

test("a missing or pending CI run cannot borrow another PR's success", async () => {
  const { state, run, refresh } = fixture();
  state.runs = [
    { ...run, pull_requests: [{ number: 4 }] },
    { ...run, head_branch: "other" },
  ];
  await refresh();
  state.runs.push({ ...run, conclusion: null }, run);
  await refresh();
  state.runs = [run];
  await refresh("ready for review");
  await refresh("ready for review");
});

test("late CI events cannot overwrite a newer head", async () => {
  const { args, refresh, expectLabels } = fixture();
  await refresh("ready for review");
  const old = { ...args, headSha: "old", headRepo: "fork/repo", prNumber: 7 };
  await clearReadyLabel(old);
  await reportCiResult({ ...old, rejected: true });
  expectLabels("ready for review");
});

test("manual validation applies only to the exact PR head until superseded", async () => {
  const { state, run, refresh } = fixture();
  state.runs = [];
  state.manual = [
    {
      display_title: "Validate PR 7 against main",
      run_number: 2,
      conclusion: "success",
    },
  ];
  state.jobs = [{ name: "validate PR 7 at old" }];
  await refresh();
  state.jobs = [{ name: "validate PR 7 at new" }];
  await refresh("ready for review");
  state.runs = [{ ...run, run_number: 3, conclusion: "failure" }];
  await refresh();
});

test("the conflict scan still removes readiness if reviews are unavailable", async () => {
  const { args, pr, state, refresh, expectLabels } = fixture();
  state.reviews = [review("APPROVED")];
  await refresh("ready to merge");
  pr.mergeable = false;
  args.github.graphql = async () => {
    throw new Error("review lookup failed");
  };
  await assert.rejects(refreshReadiness(args), /review lookup failed/);
  expectLabels("merge conflict");
});
