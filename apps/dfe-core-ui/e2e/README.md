# Running the e2e suite

Playwright drives a console that is already up, against an engine that is already up. `apps/dfe-core-ui/playwright.config.ts` starts neither process (it sets no `webServer`), and `yarn test` doesn't run these specs.

```bash
yarn workspace dfe-core-ui test:e2e:install          # Chromium, once
yarn workspace dfe-core-ui test:e2e                  # the folder, one worker
yarn workspace dfe-core-ui test:e2e --grep-invert @docker-only
```

Bring the console up the same way as [local development](../../../docs/local-development.md), on port 3000, with `NEXT_PUBLIC_API_URL` and `INTERNAL_API_URL` pointed at the engine and `NEXTAUTH_URL` matching the console. The suite reads the console from `BASE_URL`, then `NEXTAUTH_URL`, then `http://localhost:3000`, and the engine from `NEXT_PUBLIC_API_URL`, then `INTERNAL_API_URL`, then `http://localhost:8003` (`apps/dfe-core-ui/e2e/config/e2e.client.ts`). Port 3000 is on a dev engine's fallback CORS allowlist, so login on another port fails until that list is extended.

## The engine has to mount the e2e helpers

The specs call helpers only the e2e server mounts. From a dfe-engine checkout:

```bash
cp .env.e2e.example .env.e2e   # once, it already sets DFE_ENGINE_ENV=test
make e2e-server                # http://localhost:8003, DFE_ENGINE_E2E_SERVER=true
```

Each start wipes `tmp/e2e` and every ClickHouse database named `dfe_e2e*`, then serves. `E2E_KEEP=1 make e2e-server` reuses the last workspace, and `make e2e-clean` removes it and drops those databases. ClickHouse has to answer the wipe, so `.env.e2e` supplies `DFE_ENGINE_CLICKHOUSE_USERNAME` and `DFE_ENGINE_CLICKHOUSE_PASSWORD` (against a dfe-docker ClickHouse, the same password as its `CLICKHOUSE_PASSWORD`). If port 8003 is taken, usually by a `dfe-engine` container, stop that listener or run `E2E_PORT=8004 make e2e-server` and point the console and the suite at that port.

`GET /api/e2e/status` confirms the helpers. Apart from the OIDC specs and [the shared-stack ones](#specs-that-share-a-stack), specs POST `/api/e2e/seed-static` with no auth and run `reset_all` in their hooks. That deletes every account and organisation on the engine, then puts back the local admin and `breakglass` (`src/dfe_engine/api/e2e/seed/base.py` in dfe-engine). It also deletes every rule and hunt, and clears the sources, library artefacts and app instances its seeders reach. Schemas written through the console outlive it, so `commonHeaders.spec.ts` removes its own first and a clean run needs a fresh engine. The engine's ready check is `GET /readyz`.

Run the suite only against a disposable engine and datastore. The helpers take no auth, so anyone who can reach an engine with them mounted can wipe it.

A disposable dfe-docker or cluster engine takes the same specs once it mounts the helpers. Both settings are needed, because the helpers refuse to mount, and every seed call answers 500 (`e2e seed helpers require DFE_ENGINE_ENV=test`), unless the environment is exactly `test`:

- `DFE_ENGINE_ENV=test`. `dev` is not enough. On dfe-docker it goes in `.env`.
- `DFE_ENGINE_E2E_SERVER=true`. On dfe-docker it goes in `env/engine.env`, which compose forwards to the engine container.

Point `BASE_URL` at the console and `NEXT_PUBLIC_API_URL` at the engine. A stack on non-default ports also takes `DFE_LOADER_METRICS_URL` and `DFE_RECEIVER_URL` for the specs that read the loader and receiver directly.

A published dfe-docker stack already serves one origin: its proxy sends `/api/v1/` to the engine and `/` to the console on one port, 3000 by default. It doesn't send `/api/e2e/` to the engine, so the suite's engine URL has to be the engine's own port, 8003 by default.

In the dfe-docker checkout `make e2e-posture` writes both settings and the shipped admin password. Recreate the stack to apply them. `make e2e-posture-off` puts the files back.

A console served from a checkout needs no proxy. A `test` engine that names no `api.cors_origins` accepts calls from `http://localhost` on ports 3000, 5173 and 5174. The embedded Search frame signs in with the `dfe_token` cookie the console sets, so HyperDX has to be on the console's host, or on a subdomain that `DFE_COOKIE_DOMAIN` covers.

## Specs that share a stack

The journeys (`e2e/specs/Journeys`), `sourcesProcessing.spec.ts` and `transformSelector.spec.ts` never reset a stack that has finished setup. One that hasn't is seeded with `seed_setup_complete`, which needs the e2e helpers, so a stack without them has to have finished setup.

They sign in as `E2E_USER` (`initial_user` when unset), an admin with `E2E_ADMIN_PASSWORD` that has changed any issued password already. The OIDC specs use their provider's fixture accounts, and the link spec the local one `DFE_E2E_LINK_ACCOUNT` names. The rest use the accounts their seed makes.

They delete only what they created. A name they need that is already taken stops the spec with the name, so remove or rename that object, or what a failed run left, and run again.

What a passing run leaves on the stack, and a failed one can leave more:

- The empty ClickHouse table of each source they deploy and then delete. `dataPath.spec.ts` and `createRuleOwnSource.spec.ts` drop their own.
- The event rows and detections they send.
- An ingest credential `dfe-e2e-<worker>` on your organisation. One of that name is rotated, which ends its old token.
- The `jdet-src` source, after a failed run. The next run reuses it.
- `jset-` accounts, groups, roles and API keys, after a failed settings journey.

`gitops.spec.ts` turns auto-merge on and off again, which leaves commits in the deploy repo. It skips where auto-merge is already on or isn't allowed. The fixtures use fixed names and the deployment's transform instances, so run one suite against a stack at a time.

## Two passwords, and the names in `.env.local`

Every account `seed_setup_complete` and the `seed_dfe_*` scripts make takes the engine's well-known e2e password (`_WELL_KNOWN_E2E_PASSWORD` in dfe-engine's `src/dfe_engine/api/e2e/seed/accounts.py`), which `E2E_ADMIN_PASSWORD` has to be. `seed_setup_complete` moves `admin` to `_SETUP_ADMIN_PASSWORD` (`src/dfe_engine/api/e2e/seed/base.py`), so specs that run after it, `ingestRules.spec.ts` among them, sign in as `initial_user`, who keeps the suite password.

The suite loads `apps/dfe-core-ui/.env.local`, then `.env`, and leaves any name the shell already set alone. Put the acceptance-test names in `.env.local`. `apps/dfe-core-ui/.env.example` lists them.

| Name                                                                 | Required for the folder                                                                                                                                   |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E2E_USER`                                                           | optional, default `initial_user`                                                                                                                          |
| `E2E_ADMIN_PASSWORD`                                                 | the password seeded accounts sign in with. Falls back to `DFE_ENGINE_AUTH_LOCAL_ADMIN_PASSWORD`. On a stack with the e2e helpers, the well-known e2e one. |
| `E2E_ADMIN_NEW_PASSWORD`                                             | the password the suite changes an issued one to at the forced first-login change. At least 12 characters, or the engine refuses the change.               |
| `DFE_OIDC_FIXTURE_PASSWORD`                                          | OIDC login only. A provider with no password is skipped. The user defaults to `dfe-test@dfe-oidc.test`.                                                   |
| `E2E_TEST_TIMEOUT_MS`, `E2E_EXPECT_TIMEOUT_MS`, `E2E_NAV_TIMEOUT_MS` | optional. Unset keeps 120000, 5000 and 0. The test budget covers `reset_all` in `beforeEach`. Raise them when the stack is slower than local docker.      |

Some specs need more than the engine.

A spec or case tagged `@docker-only` (`TAGS.docker` in `apps/dfe-core-ui/e2e/config/tags.constants.ts`) shells out to `docker`, so it needs a docker daemon and the stack's containers. `git grep -n TAGS.docker -- apps/dfe-core-ui/e2e` lists them, and `--grep-invert @docker-only` skips them. `DFE_CONTAINER_PREFIX` defaults to `e2e-`, and a dfe-docker checkout names containers after their compose services, so set the prefix empty there. `DFE_DOCKER_DIR` is that checkout, so `make apply` can create a container the suite just asked for. `DFE_ENGINE_DIR` is a dfe-engine checkout holding the synthetic filebeat cases, and those corpus cases skip when it is unset.

`library.spec.ts` and `Sources/sourcesProcessing.spec.ts` need a fetcher source. A docker-slim engine rejects one because that tier doesn't offer `dfe-fetcher`.

`apps/dfe-core-ui/e2e/specs/tenantFence.spec.ts` invokes a governance action, which needs gitops on. Set `DFE_ENGINE_GITOPS_ENABLED=true` in the engine's `.env.e2e`. With no repository URL the engine makes a local deploy repository.

Leave `fullyParallel: false` and `workers: 1`. The specs share one engine, and workers race on `seed-static`.

`yarn test` never runs the Playwright specs: vitest collects `*.test.ts(x)` under `src/`, `eslint/` and `e2e/`, the Playwright specs are the `*.spec.ts` files in `e2e/`, and `apps/dfe-core-ui` is the only workspace with a `test` script. `test:e2e` with nothing running fails on the connection, whatever your change.
