# AWS Deployment Feasibility Plan (No Resources Created)

**Status:** planning document only. No AWS account, IAM role, network, instance,
container, database, or model endpoint was created or modified for this
repository. No AWS CLI, access key, session token, or credential was used. The
running demo is still the local stack: FastAPI + SQLite on this computer plus
local Ollama `qwen3:4b` through `strands.models.ollama.OllamaModel`.

This document separates three different things that are easy to conflate:

1. **What exists today:** local-only prototype, no cloud deployment.
2. **What a credible AWS deployment would require:** a provider switch to
   Amazon Bedrock and a small always-on host (or a container service).
3. **What it would cost and what could go wrong:** list-price estimates and
   prerequisites, not a quote.

Prices below are public list prices observed on **2026-12-19** for the
`us-east-1` region unless noted. AWS pricing changes; confirm in the AWS
console/Billing before spending. Estimates exclude taxes, support plans, data
transfer beyond the included allowance, and any free-tier or credit nuances.

## 1. Current architecture (local)

```text
Browser (React + Astryx)
  -> FastAPI (Uvicorn, 127.0.0.1:8000)
     -> ExtractionService (timeout + exact-evidence verifier)
        -> Strands agent -> OllamaModel -> http://127.0.0.1:11434 qwen3:4b
     -> SQLite file (data/urimaipath.db)
```

Properties relevant to deployment:

- The model call is synchronous-ish inside the request and currently takes
  roughly 3–6 seconds per extraction on this computer (evaluation mean
  `4.395 s`, max `8.53 s`). A cloud host must tolerate that latency or use a
  faster managed model.
- The backend never persists an extraction; only a confirmed
  `POST /api/v1/households` writes a row.
- There is no authentication, authorization, rate limiting, audit log, TLS
  termination, or secret management in the app itself.
- SQLite is a local file and is unencrypted.

## 2. Recommended deployment shape (if approved)

**Single small Lightsail instance running the containerized FastAPI app, with
Amazon Bedrock for inference, and SQLite on the instance's encrypted volume for
the demo.** This is the smallest change that produces a real public URL while
keeping the architecture honest and cheap.

```text
Internet
  -> Lightsail instance (public HTTPS via Caddy/ALB or Lightsail load balancer)
     -> Docker: FastAPI + static React build
        -> Bedrock Runtime (Converse / structured output) via instance role
        -> SQLite file on the instance disk (demo only)
```

Why this shape:

- One always-on host is enough for a hackathon demo; no VPC, NAT gateway,
  multi-AZ database, or container orchestrator is needed.
- Bedrock removes the need to run a GPU or ship a multi-GB model. The Strands
  `BedrockModel` provider is a supported provider in the same SDK already used
  by the project.
- The React app can be served as static files by the same FastAPI process or by
  a small reverse proxy, so there is one origin and no CORS work.

**Important code change required:** the current agent constructs
`strands.models.ollama.OllamaModel`. A Bedrock deployment must add a
`BedrockModel` path (for example `us.amazon.nova-lite-v1:0`), keep the same
strict per-field Pydantic output models and verifier, and re-run the 20-case
evaluation. The exact-evidence contract and the "never make eligibility
decisions" prompt must not change. Until that evaluation is re-run, a Bedrock
deployment is unproven and must not be described as equivalent to the local
`qwen3:4b` results.

## 3. Options compared

| Option | What runs | Pros | Cons | Rough monthly cost |
| --- | --- | --- | --- | --- |
| **A. Lightsail + Bedrock (recommended)** | 1 GB Lightsail instance, Docker app, Bedrock Nova Lite | Real public URL, no GPU, small surface, cheap | Requires provider switch + eval re-run; SQLite is single-instance | `$7` instance + Bedrock tokens + domain/TLS (often `$0` with Caddy) |
| B. Lightsail + local Ollama on CPU | 2 GB Lightsail instance, Ollama `qwen3:4b` | No provider change | 4B model on 2 vCPU is slow and may not fit comfortably in 2 GB; cold starts; poor demo latency | `$12` instance (2 GB) and likely still too slow |
| C. EC2 GPU + Ollama | `g4dn.xlarge`, Ollama | Same model/provider as local | ~`$384/mo` on-demand; GPU quota request; patching; overkill for a demo | ~`$0.526/hr` on-demand; spot varies |
| D. App Runner + Bedrock | Managed container, Bedrock | No server patching, scales to zero-ish | Less control; cold starts; still needs provider switch; SQLite needs external storage | ~`$0.064/vCPU-hr` + `$0.007/GB-hr` active + Bedrock |
| E. Local demo + tunnel | Current stack + Cloudflare Tunnel/ngrok | Zero AWS spend, no provider change | Not an AWS deployment; tunnel URL is temporary; host must stay awake | `$0` (third-party tunnel terms apply) |

Option E is the honest fallback if the goal is only "judges can click a link."
It must be labeled as a temporary tunnel to a local machine, not as AWS
hosting.

## 4. Cost estimates (list prices, 2026-12-19)

### 4.1 Lightsail

| Plan | RAM | vCPU | SSD | Transfer | Price |
| --- | --- | --- | --- | --- | --- |
| Linux/Unix | 0.5 GB | 2 | 20 GB | 1 TB | `$5/mo` |
| Linux/Unix | 1 GB | 2 | 40 GB | 2 TB | `$7/mo` |
| Linux/Unix | 2 GB | 2 | 60 GB | 3 TB | `$12/mo` |
| Container (Nano) | 0.25 vCPU / 512 MB | — | — | — | `$7/mo` |

The `$7` 1 GB plan is the practical minimum for the FastAPI app plus a small
reverse proxy and SQLite. The `$5` plan is tight once Python, the app, and TLS
termination are running.

### 4.2 Bedrock (Nova Lite list price)

| Direction | Price per 1M tokens |
| --- | --- |
| Input | `$0.06` |
| Output | `$0.24` |

A single extraction sends a short note plus a field prompt four times and
returns a few dozen tokens. At demo volume (hundreds to a few thousand
extractions) the token cost is cents to a few dollars, well below the instance
cost. Re-check the current model list and regional availability before
committing; not every model is available in every region/account.

### 4.3 EC2 GPU (only if the same Ollama model must run in the cloud)

| Item | Value |
| --- | --- |
| Instance | `g4dn.xlarge` (1 × T4, 4 vCPU, 16 GB) |
| On-demand (us-east-1) | ~`$0.526/hr` → ~`$384/mo` if left running |
| Spot | Highly variable; historically a fraction of on-demand, not guaranteed |
| Extra | EBS storage, data transfer, possible GPU quota request |

This is not recommended for a hackathon demo. A GPU instance is the only option
that preserves the exact local `OllamaModel` + `qwen3:4b` stack without a
provider change, but the cost and operational burden are disproportionate.

### 4.4 App Runner (alternative)

App Runner bills active compute at roughly `$0.064` per vCPU-hour and `$0.007`
per GB-hour, plus request/provisioned costs depending on configuration. A
0.25 vCPU / 0.5 GB always-on service is on the order of a few dollars per month
before Bedrock tokens, but confirm the current pricing page and cold-start
behavior. Persistent SQLite is a poor fit; a managed database or external store
would be needed for anything beyond a single-instance demo.

### 4.5 Credits

AWS's current Free Tier messaging offers new accounts `$100` immediately plus up
to `$100` more over six months (up to `$200` total), with the Free plan ending
after six months or when credits are exhausted. This workspace has **no AWS
account, no visible credit balance, and no AWS CLI/credentials**, so no credit
amount can be confirmed from here. Check the AWS Billing console before relying
on credits. "AWS Builder credits" should not be quoted as a distinct product
without verifying it in the account.

## 5. Prerequisites before any deployment

- [ ] Explicit user approval to create billable resources.
- [ ] An AWS account with a payment method and a confirmed budget/credit
      balance.
- [ ] IAM: a deployment role/user with least privilege for the chosen services
      (Lightsail or EC2/App Runner, ECR if containerized, Bedrock invoke, and
      CloudWatch logs). No long-lived access keys in the repo or image.
- [ ] Bedrock model access enabled in the target region for the chosen model.
- [ ] A container image or build script for the FastAPI app and the static
      frontend build.
- [ ] A `BedrockModel` code path plus tests, and a re-run of the 20-case
      evaluation with the cloud model.
- [ ] TLS/domain decision (Caddy with Let's Encrypt, or a load balancer +
      ACM certificate).
- [ ] Secret/config handling: no `.env`, database file, or credentials in the
      image or git. Use environment variables or SSM Parameter Store.
- [ ] A data-retention decision. The demo should use synthetic data only; if
      real household data is ever used, SQLite on a single instance is not
      sufficient and encryption/backups/access control become mandatory.
- [ ] A teardown plan and budget alarm.

## 6. Migration steps (when approved)

1. **Add a provider abstraction.** Keep `OllamaModel` for local use and add a
   `BedrockModel` branch selected by `URIMAIPATH_EXTRACTION_PROVIDER`
   (`ollama` default, `bedrock` opt-in). Do not delete the local path.
2. **Preserve the contract.** Same four field prompts, same strict Pydantic
   output models, same exact-evidence verifier, same "no decisions" system
   prompt, same timeout and error envelope.
3. **Re-run the evaluation** against Bedrock and record a new dated artifact.
   Report the real pass rate; do not reuse the local 19/20 numbers.
4. **Build the image** (`docker build`) with the backend and the `vite build`
   output; run it locally first and repeat the live integration checks.
5. **Provision** the smallest host, attach the instance role, open only 80/443,
   install the reverse proxy, and run the container with a restart policy.
6. **Verify** `/health`, one Tamil extraction, one missing-field extraction, one
   prompt-injection note, unconfirmed-save rejection, confirmed save + GET, and
   absence of raw notes in logs.
7. **Add monitoring** (CloudWatch logs/alarms, budget alarm) and a teardown
   command.
8. **Update the docs** with the real URL, region, model, date, and a clear
   statement of what is and is not deployed.

## 7. Security and privacy controls for a demo deployment

- Synthetic data only; no real household names, phone numbers, or addresses.
- HTTPS only; redirect HTTP to HTTPS.
- No public database port; SQLite stays on the instance or is replaced by a
  private managed database.
- Least-privilege instance role; no static AWS keys on disk.
- Rate limiting at the reverse proxy (for example 10 requests/minute/IP) to
  bound Bedrock spend and abuse.
- Request size limit matching the app's 2000-character note cap.
- Logs must not contain raw notes; keep the current "no raw description in
  logs" behavior and test it.
- A budget alarm and a documented one-command teardown.
- A clear banner that this is a hackathon prototype with no eligibility or
  benefit decisions.

## 8. What this plan does **not** claim

- No AWS resource exists.
- No public URL exists.
- No Bedrock call has been made.
- No cloud evaluation has been run.
- The local `qwen3:4b` results (19/20, 79/80 fields) do not transfer to Bedrock
  until the evaluation is re-run.
- The `tamil_missing_size` limitation is independent of hosting; moving to
  Bedrock does not fix the exact-evidence/locative mismatch.

## 9. Recommendation

For the current submission, keep the local demo and describe it honestly. If a
live URL is required, the cheapest credible path is **Option A** (`$7` Lightsail
+ Bedrock Nova Lite), gated on the provider switch, a fresh cloud evaluation,
and explicit approval. Do not create resources merely to make a screenshot look
cloud-hosted.
