# Hosting (Cloudflare Worker)

The hosted endpoint is a Cloudflare Worker that speaks MCP's JSON-RPC
over HTTP. It exposes the same 9 tools as the stdio package.

```
https://mcp.xyzzylabs.ai/wasm/mcp
```

## Endpoints

Routes are shown relative to the worker root. Publicly the worker is
served under `https://mcp.xyzzylabs.ai/wasm/`, so prefix each with
`/wasm` (e.g. the MCP endpoint is `https://mcp.xyzzylabs.ai/wasm/mcp`,
health is `…/wasm/health`). The `/wasm` prefix is stripped
Cloudflare-side before the worker, which is why the routes below — and
the worker code — use the bare paths.

| Route | Method | Purpose |
|---|---|---|
| `/mcp` | POST | MCP JSON-RPC (single or batch) |
| `/health` | GET | Status + pinned SHAs + tool count |
| `/privacy` | GET | Privacy statement |
| `/` | GET | Landing page |

## How it's built

The Worker **bundles the baked JSON directly** (`worker/src/data.ts`
imports `build/*.json`). The whole dataset is ~0.8 MB, which esbuild
inlines into a ~224 KiB gzipped bundle — comfortably within the
free-tier limit. So the running Worker does pure in-memory lookups:
no R2, no KV, no storage binding, no network at request time.

The tool registry ([`worker/src/registry.ts`](https://github.com/xyzzylabs/wasm-mcp/blob/main/worker/src/registry.ts))
calls the same shared query functions as the stdio server, so the two
transports rank and filter identically.

## Rate limiting & privacy

Requests are IP-bucketed at **30 / 60 s** via Cloudflare's `ratelimit`
binding — generous for any human or agent workflow, tight enough to
blunt scrapers. Since all data is bundled, this cap is purely abuse
protection.

The service is anonymous: no accounts, no cookies, no stored request
bodies. See the [Privacy Policy](/privacy).

## Deploy your own

```sh
cd worker
npm ci
# (from repo root, first) npm run fetch-spec && npm run build-spec
npx wrangler deploy
```

`wrangler.toml` declares the assets binding, the rate-limiter, and
observability. You'll need a Cloudflare account; `wrangler` prompts to
log in on first use.

## Securing the deploy credentials

CI deploys use a Cloudflare API token. Cloudflare doesn't yet support
OIDC / federated identity for `wrangler` in GitHub Actions
([wrangler-action#402](https://github.com/cloudflare/wrangler-action/issues/402)),
so a token is required — and the "Edit Cloudflare Workers" token is
**account-scoped** (it can touch every Worker on the account; you
can't scope it to a single Worker). To limit its exposure:

- **Store it as a GitHub *Environment* secret**, not a repo-wide one.
  The deploy job runs in the `cloudflare` environment
  (`environment: cloudflare` in `deploy-worker.yml`), so put
  `CLOUDFLARE_API_TOKEN` (and `CLOUDFLARE_ACCOUNT_ID`) on that
  environment. Only this job can then read them — a pull-request
  workflow cannot.
- **Add an environment deployment rule** limiting the allowed refs to
  `main` and `v*` (Settings → Environments → `cloudflare` → Deployment
  branches and tags). Optionally require a reviewer for an approval
  gate before any deploy.
- **One token per repo** (don't share across repos); narrow its
  account scope as far as Cloudflare allows.

When wrangler ships OIDC, this token goes away entirely — the same
move npm Trusted Publishing already made for the npm publish.

## Auto-refresh

A scheduled GitHub Actions workflow
([`refresh.yml`](https://github.com/xyzzylabs/wasm-mcp/blob/main/.github/workflows/refresh.yml))
SHA-diffs the upstream `WebAssembly/spec` and `WebAssembly/proposals`
repos daily. When a pin has moved it re-pins, bumps the patch version,
pushes a `v*` tag, and **calls** the release workflow (npm publish)
and the deploy workflow (`wrangler deploy`) via `workflow_call`,
regenerating this docs site along the way.

A tag push that uses the default `GITHUB_TOKEN` does not start other
workflows (GitHub's recursion guard). Relying on the tag event alone
left npm and the Worker stuck while `main` kept advancing — calling
release/deploy from the refresh run avoids that. Manual catch-up is
still available: `workflow_dispatch` on `release.yml` (version input)
and on `deploy-worker.yml`.

One npm-side prerequisite: Trusted Publishing validates the *calling*
workflow's filename, not the file that runs `npm publish`. When
`refresh.yml` calls `release.yml`, npm therefore sees `refresh.yml`, so
the package needs a second trusted publisher for that workflow
(npmjs.com → wasm-mcp → Settings → Trusted Publisher → GitHub Actions:
org `xyzzylabs`, repo `wasm-mcp`, workflow `refresh.yml`; a package may
have up to ten). Without it the refresh run's release job fails at
publish while its deploy job still succeeds. A newly added trusted
publisher expires if it has not completed a publish within two days.

So the latency from an upstream merge to refreshed data on the hosted
endpoint and on npm is typically one refresh cycle.

## MCP Registry

Each release also publishes the server manifest
([`server.json`](https://github.com/xyzzylabs/wasm-mcp/blob/main/server.json))
to the [MCP Registry](https://registry.modelcontextprotocol.io) under
`io.github.xyzzylabs/wasm-mcp`, so the server is discoverable from MCP
client directories. Authentication is OIDC (GitHub Actions identity) —
no token; the npm package's `mcpName` field proves ownership.
