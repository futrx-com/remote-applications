# Contributing to Remote application distribution

Use this repository for public catalog metadata, release verification,
publishing tools and documentation. Submit changes on a branch based on
`main` and explain how you tested them.

For application development, obtain access to the private repository for
your app and submit your changes there. Do not upload source, packages,
build plans, secrets or private logs to this repository's issues or PRs.

## Reporting a distribution problem

Include the application ID, its version, the Remote version, CPU architecture,
and the error shown by Remote. Remove private URLs and identifying data.

## Checking a distribution change

Run the following checks on Linux with Bash, Git, Python 3, jq and OpenSSL.

```sh
bash -n tools/binary-release
bash -n tools/test-binary-release
tools/test-binary-release
git diff --check
```

The test uses disposable keys and local fixtures. It needs no GitHub token
and never publishes a release. For catalog updates, follow the
[publishing procedure](marketplace/README.md) before merging.
