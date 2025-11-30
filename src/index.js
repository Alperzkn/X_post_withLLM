import 'dotenv/config';
import OpenAI from 'openai';
import { TwitterApi } from 'twitter-api-v2';
import yargs from 'yargs/yargs';
import { hideBin } from 'yargs/helpers';

const cli = yargs(hideBin(process.argv))
  .scriptName('x-poster')
  .usage('$0 --symbol BTC --entry 1.23 --current 2.01')
  .option('symbol', {
    alias: 's',
    type: 'string',
    describe: 'Ticker symbol (e.g. BTC, ETH)',
    demandOption: true,
  })
  .option('entry', {
    alias: 'e',
    type: 'number',
    describe: 'Price where the signal triggered',
    demandOption: true,
  })
  .option('current', {
    alias: 'c',
    type: 'number',
    describe: 'Current market price',
    demandOption: true,
  })
  .option('note', {
    alias: 'n',
    type: 'string',
    describe: 'Optional extra context to feed the LLM',
  })
  .option('model', {
    type: 'string',
    describe: 'LLM model to call',
    default: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  })
  .option('dry-run', {
    type: 'boolean',
    describe: 'Skip sending the post to X (preview only)',
    default: false,
  })
  .help()
  .strict();

const args = cli.parseSync();

function envOrThrow(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function sanitizeSymbol(symbol) {
  return symbol.replace(/[^0-9a-z]/gi, '').toUpperCase();
}

function formatUsd(value) {
  if (!Number.isFinite(value)) {
    return 'N/A';
  }
  if (value >= 1000) {
    return value.toFixed(0);
  }
  if (value >= 1) {
    return value.toFixed(2);
  }
  return value.toFixed(4);
}

function buildUserPrompt({ symbol, entry, current, note }) {
  const sanitizedSymbol = sanitizeSymbol(symbol);
  const change = entry === 0 ? 0 : ((current - entry) / entry) * 100;
  const direction =
    current > entry ? 'up' : current < entry ? 'down' : 'flat at the signal price';

  let prompt = `Signal for ${sanitizedSymbol} was given at $${formatUsd(
    entry,
  )} and is now trading at $${formatUsd(current)}. That's a ${direction} move of ${
    change >= 0 ? '+' : ''
  }${change.toFixed(2)}%.`;
  prompt +=
    ' Craft a concise observational update that can be posted to X. Avoid any financial advice language.';

  if (note) {
    prompt += ` Extra context: ${note}`;
  }

  return prompt;
}

async function generatePost(openai, model, prompt, symbol) {
  const systemPrompt = `You are an assistant that writes concise X (Twitter) posts about crypto market moves.
- Max ~260 characters.
- Neutral to slightly informative tone.
- Include #${sanitizeSymbol(symbol)} and #crypto if space allows.
- No financial advice wording like "you should buy" or "guaranteed". Use observational language.`;

  const completion = await openai.chat.completions.create({
    model,
    temperature: 0.6,
    max_tokens: 180,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ],
  });

  const tweet = completion.choices?.[0]?.message?.content?.trim();
  if (!tweet) {
    throw new Error('LLM did not return any content.');
  }

  return tweet;
}

async function postToX(statusText) {
  const client = new TwitterApi({
    appKey: envOrThrow('TWITTER_API_KEY'),
    appSecret: envOrThrow('TWITTER_API_SECRET'),
    accessToken: envOrThrow('TWITTER_ACCESS_TOKEN'),
    accessSecret: envOrThrow('TWITTER_ACCESS_SECRET'),
  });

  return client.v2.tweet(statusText);
}

async function main() {
  const openai = new OpenAI({ apiKey: envOrThrow('OPENAI_API_KEY') });
  const prompt = buildUserPrompt({
    symbol: args.symbol,
    entry: args.entry,
    current: args.current,
    note: args.note,
  });

  console.log('Generating X post with prompt:\n', prompt, '\n');

  const tweet = await generatePost(openai, args.model, prompt, args.symbol);
  console.log('Generated post:\n', tweet, '\n');

  if (args.dryRun) {
    console.log('Dry run enabled — not posting to X.');
    return;
  }

  const response = await postToX(tweet);
  console.log('Posted to X. Tweet ID:', response?.data?.id);
}

main().catch((err) => {
  console.error('Failed to generate or post update:', err);
  process.exit(1);
});
