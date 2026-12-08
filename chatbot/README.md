# Barter chatbot service

Standalone HTTP service, Python standard library only (3.10+). It talks to the platform API
over HTTP and does not import anything from `Server/`.

## Run

```
python run_service.py
```

Listens on `127.0.0.1:8080` by default.

No install step: Python 3.10+ and the standard library only.

`ffmpeg` is needed only for video listings. It is resolved from `PATH`; when it is missing,
videos are marked unverified instead of failing the request. Photo listings need nothing.

## Configuration

Only the two key files are required. Every URL has a default, so nothing else has to be set.

| variable | default | what it is |
| --- | --- | --- |
| `AI_API_KEY_FILE` | required | path to a one-line file holding the AI service bearer key |
| `LLM_API_KEY_FILE` | optional | path to a one-line file holding the model key; without it replies come from the built-in templates and routing uses rules only |
| `BIKIA_API_URL` | `http://localhost:3000` | base URL of the platform API, no `/api` suffix (their Server listens on `PORT`, which is 3000 in `Server/.env.example`) |
| `AI_SERVICE_URL` | `https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io` | AI service, used for the listing image check |
| `AI_SEARCH_URL` | `https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io` | AI service, used for semantic listing search |
| `LLM_PROVIDER` | `groq` | model provider |
| `LLM_MODEL` | `qwen/qwen3.8-27b` | model name |
| `BIKIA_API_TOKEN` | unset | optional fixed token for the listings route, which is public today |
| `BARTER_BOT_HOST` | `127.0.0.1` | bind address; set `0.0.0.0` if the caller is not on the same host |
| `BARTER_BOT_PORT` | `8080` | bind port |
| `DEMAND_ALERT_ENABLED` | off | demand alerts, off unless set |
| `DEMAND_ALERT_URL` | unset | where demand alerts are posted |

The bot talks to their backend at `BIKIA_API_URL` and every route sits under `/api` (`/api/listings`, `/api/chats`, and so on). If their Server runs on another port, set `PORT` there and `BIKIA_API_URL` here to the same number.

Both key variables take an absolute path to a file whose whole content is the single key line.
There is no default path and no folder is scanned. Example values:

```
AI_API_KEY_FILE=C:\barter\keys\ai.key
LLM_API_KEY_FILE=C:\barter\keys\llm.key
```

`AI_API_KEY_FILE` enables the listing image check and semantic listing search.
`LLM_API_KEY_FILE` enables model-written phrasing; without it replies come from the built-in
templates.

Keys are read from files at runtime and are never part of this repository, which ignores only
`.env` and `.env.*`. The key files belong outside it.

## Endpoints

```
GET  /health
POST /message           {"session_id", "text", "button"?, "account"?}
POST /listing/message   {"user_id", "text", "images", "videos", "access_token"}
POST /listing/publish   {"user_id", "draft_id", "token", "access_token"}
```

`account` carries the signed-in user: `{"user_id", "roles", "company_id", "token"}`. The token
is used per call and never stored.

No CORS headers are sent, so calls have to come from the platform server, not from a browser
page.

This folder is the runtime only: no tests, no training scripts, no fixtures. The test suite and the
measurement scripts live outside it.
