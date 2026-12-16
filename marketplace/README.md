# Publishing compiled applications

Only approved public metadata belongs in `payload.json`. Keep source, build
plans and signing credentials out of release assets.

1. Complete staging and verify the signed candidate and its digest. Export
   the distribution and extract the exact decoded payload bytes from the
   export's catalog. Check the listing, version history and both architectures.
2. Upload the new SHA-256 named ZIPs to the `marketplace-v1` release. Use
   a draft for the first publication. Keep the older archives available
   for clients holding previous catalogs. Do not upload a preview catalog.
3. Review the payload change on a pull request. Merging it to main runs
   **Publish signed binaries**. The workflow downloads each referenced
   asset, checks the size and SHA-256, and signs the reviewed bytes using
   `INDEX_SIGNING_KEY` in the `marketplace-release` environment. The
   matching public key is in `keys/index-signing.pub` and Remote.
4. Verify the signed catalog and both architectures through the public
   URLs. If a job failed, inspect the release assets and rerun from main
   after correcting the cause. Replacing the catalog asset can briefly
   interrupt catalog reads. Retain the previous payload for rollback.

Keep the legacy index, tags and historical archives available to older
clients. New releases use the signed binary catalog exclusively.
