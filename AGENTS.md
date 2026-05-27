# AGENTS.md

## Cursor Cloud specific instructions

### Project overview

This is `ghost-cloudflare-r2-storage` — a custom storage adapter plugin for [Ghost CMS](https://ghost.org/) that stores media in Cloudflare R2 via S3-compatible API. It is a single-file Node.js library (`index.js`) with no build step.

### Dependencies

- Runtime deps: `aws-sdk`, `ghost-storage-base` (installed via `npm install`)
- No devDependencies, no linter, no test framework configured

### Development commands

| Task | Command | Notes |
|------|---------|-------|
| Install deps | `npm install` | Uses `package-lock.json` |
| Syntax check | `node --check index.js` | No ESLint configured |
| Test | `npm test` | Placeholder only — exits 1 with "no test specified" |
| Smoke test | `node -e "const S = require('./index.js'); new S({ bucket:'b', endpoint:'e', accessKeyId:'k', secretAccessKey:'s', publicDomain:'https://example.com' }); console.log('OK')"` | Verifies module loads and instantiates |

### Caveats

- The `npm test` script is a stub (`echo "Error: no test specified" && exit 1`). There is no test suite; use the smoke test above to validate the module loads.
- `aws-sdk` v2 emits a deprecation warning at runtime — this is expected and does not affect functionality.
- This library is a Ghost plugin; full end-to-end testing requires a running Ghost instance with this adapter installed and an S3-compatible store (real Cloudflare R2 or a local mock like MinIO). For basic dev verification, the smoke test is sufficient.
