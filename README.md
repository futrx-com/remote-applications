# Remote Applications

This repository distributes signed application releases for
[Remote](https://github.com/futrx-com/remote.futrx). The
[marketplace release](https://github.com/futrx-com/remote-applications/releases/tag/marketplace-v1)
contains the signed catalog and compiled packages for Linux amd64 and arm64.

## Install an application

1. As a server administrator, open **Settings → Applications → Marketplace**.
2. Select **Add to server** beside the application. Remote verifies the
   catalog signature, selects the archive for the server and checks its
   size and SHA-256 digest.
3. For a project app, open **Project settings → Applications → Available**
   and select **Install in project**. Use the server's Applications page for
   apps that support a global installation.

Return to the marketplace to apply an offered update. Before upgrading a
server that still has source packages, check that the catalog lists an
upgrade from each installed version. An unknown version blocks conversion.

## Distribution files

| File | Purpose |
| --- | --- |
| [catalog.json](https://remote.futrx.com/api/marketplace/v1/catalog.json) | Signed catalog consumed by Remote |
| [marketplace/payload.json](marketplace/payload.json) | Public listing and archive metadata reviewed before signing |
| [keys/index-signing.pub](keys/index-signing.pub) | Ed25519 public key for verifying the catalog |

Remote downloads packages from
`https://remote.futrx.com/api/marketplace/v1/<sha256>.zip`.
Older releases and the legacy index remain available for existing clients.

## Development and reporting

Developers submit source and tests through their private application
repositories. Keep application code, credentials and build artifacts out
of public pull requests and issues. See [Contributing](CONTRIBUTING.md)
for distribution fixes and [Publishing](marketplace/README.md) for the
release procedure.

The [repository license](LICENSE) covers the repository tooling. See each
application package for its license and notices.
