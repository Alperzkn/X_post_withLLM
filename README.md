# X Post Generator

Small CLI helper that takes a trade signal price, current price, and ticker symbol, then:

1. Prompts an LLM with a fixed system instruction to craft a concise X (Twitter) update.
2. Posts the generated text straight to X via the official API.

## Prerequisites

- Node.js 18+ (for native `fetch` and ESM support)
- API credentials:
  - `OPENAI_API_KEY`
  - `TWITTER_API_KEY`, `TWITTER_API_SECRET`
  - `TWITTER_ACCESS_TOKEN`, `TWITTER_ACCESS_SECRET`

## Setup

```bash
npm install
cp .env.example .env     # fill in the keys
```

Environment variables are loaded through `dotenv`, so you can keep them in `.env` while developing. Optionally define `OPENAI_MODEL` to override the default `gpt-4o-mini`.

## Usage

```bash
# Preview mode (does not hit X)
npm start -- --symbol BTC --entry 1.23 --current 2.00 --dry-run

# Post to X
npm start -- --symbol BTC --entry 1.23 --current 2.00
```

Options:

- `--symbol, -s` – required ticker symbol. Characters outside `[a-z0-9]` are stripped for hashtag safety.
- `--entry, -e` – required signal price (number).
- `--current, -c` – required current price (number).
- `--note, -n` – optional extra context sent to the LLM (e.g., timeframe, catalyst, volume notes).
- `--model` – OpenAI model to use (`gpt-4o-mini` by default, falls back to `OPENAI_MODEL` env).
- `--dry-run` – If set, only prints the generated text without publishing it.

The script prints the natural-language prompt fed to the LLM, the generated post, and (unless `--dry-run` is enabled) the Tweet ID returned by the X API.

## Triggering

Because the tool is a CLI, you can hook it into any automation that can run a shell command (cron, CI, Zapier, etc.). Example:

```bash
SYMBOL=SOL ENTRY=98.5 CURRENT=104 npm start -- --symbol "$SYMBOL" --entry "$ENTRY" --current "$CURRENT"
```

## Notes

- The system prompt is exactly what you provided and enforces a ~260-character cap with a neutral, observational tone plus `#<symbol>` and `#crypto` if space allows.
- The script refuses to run unless all required environment variables are present, so you avoid half-finished posts.
- Use the `--dry-run` flag whenever you want to inspect output before letting it hit your live X account.
