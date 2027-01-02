# Security policy

Security fixes target the default branch and the latest stable release.

## Report a vulnerability

Use [Report a vulnerability](https://github.com/mkostoev10-hue/web3d-kit/security/advisories/new) to contact the maintainer privately. If the control is unavailable, ask the maintainer for a private channel in a new issue titled “Private contact requested”. Include no technical detail in that issue. Do not post exploit details, tokens, user data, private assets or raw logs publicly.

Privately include the version or commit, affected environment, expected and observed behavior, impact and a minimal reproduction with synthetic data. Replace credentials with placeholders. If a secret was exposed, notify its owner promptly so they can rotate it.

The maintainer should acknowledge the report privately, reproduce it in isolation, prepare a fix and coordinate disclosure with the reporter. Keep the report private until a fix or mitigation is available.

## Using this starter

- Everything copied into `dist/` is public once deployed. Browser code cannot protect credentials.
- Review GLB sources, embedded files, external URLs, sizes and licenses. Use trusted, local assets.
- Review all models, including hidden parts, embedded metadata and texture content. Hiding an object keeps it in the GLB. Check imported images, panoramas, poster, hotspot text and shot names before sharing an offline HTML file, ZIP or project. Review third-party site exports as executable JavaScript before hosting them.
- Local drafts use browser storage when explicitly enabled. Clear the draft on shared devices. Wait until saving finishes before closing or refreshing a tab. Keep a separate project file for recovery.
- The included loopback server is a development tool. Deploy the static output through a production host.
- Keep Actions permissions minimal. Never expose credentials to untrusted pull requests. Review dependency and workflow updates before merging.
