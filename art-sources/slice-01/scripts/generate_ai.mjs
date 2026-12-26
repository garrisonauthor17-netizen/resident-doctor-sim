#!/usr/bin/env node
/**
 * Reproducible image-generation trace helper for ART-SLICE01.
 * Reads GEMINI_API_KEY from a local dotenv file at runtime; never prints or stores it.
 *
 * Usage:
 *   node generate_ai.mjs --prompt-file prompts/hero-title.txt --slug hero-title \
 *     --model gemini-3-pro-image --aspect 16:9 --image-size 2K --variations 3
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const defaultEnvFile = 'D:/computer_operating/superagent/.env';
const base = 'https://generativelanguage.googleapis.com/v1beta';

function parseArgs(argv) {
  const out = {
    promptFile: '',
    slug: '',
    model: 'gemini-3-pro-image',
    aspect: '16:9',
    imageSize: '2K',
    variations: 1,
    envFile: defaultEnvFile,
    timeout: 180,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!flag.startsWith('--')) throw new Error(`Unexpected argument: ${flag}`);
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`Missing value for ${flag}`);
    i += 1;
    if (flag === '--prompt-file') out.promptFile = value;
    else if (flag === '--slug') out.slug = value;
    else if (flag === '--model') out.model = value;
    else if (flag === '--aspect') out.aspect = value;
    else if (flag === '--image-size') out.imageSize = value;
    else if (flag === '--variations') out.variations = Number(value);
    else if (flag === '--env-file') out.envFile = value;
    else if (flag === '--timeout') out.timeout = Number(value);
    else throw new Error(`Unknown flag: ${flag}`);
  }
  if (!out.promptFile || !out.slug) throw new Error('--prompt-file and --slug are required');
  if (!Number.isInteger(out.variations) || out.variations < 1 || out.variations > 8) {
    throw new Error('--variations must be an integer from 1 to 8');
  }
  return out;
}

function keyFromDotenv(path) {
  const text = readFileSync(path, 'utf8');
  const match = text.match(/^GEMINI_API_KEY=(.+)$/m);
  const key = match?.[1]?.trim();
  if (!key) throw new Error('GEMINI_API_KEY not found in env file');
  return key;
}

function publicErrorBody(text) {
  // Provider errors can echo request data. Keep only a short, key-scrubbed diagnostic.
  return String(text).replace(/AIza[0-9A-Za-z_-]+/g, '[redacted]').slice(0, 700);
}

const args = parseArgs(process.argv.slice(2));
const promptPath = resolve(args.promptFile);
const prompt = readFileSync(promptPath, 'utf8').trim();
const key = keyFromDotenv(args.envFile);
const root = resolve(here, '..');
const rawDir = join(root, 'ai', 'raw', args.slug);
const traceDir = join(root, 'ai', 'traces', args.slug);
mkdirSync(rawDir, { recursive: true });
mkdirSync(traceDir, { recursive: true });

const endpoint =
  `${base}/models/${encodeURIComponent(args.model)}:generateContent`;
const body = {
  contents: [{ role: 'user', parts: [{ text: prompt }] }],
  generationConfig: {
    responseModalities: ['TEXT', 'IMAGE'],
    imageConfig: { aspectRatio: args.aspect, imageSize: args.imageSize },
  },
};

for (let i = 1; i <= args.variations; i += 1) {
  const startedAt = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), args.timeout * 1000);
  let response;
  let rawText = '';
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    rawText = await response.text();
  } catch (error) {
    const label = error?.name === 'AbortError' ? 'timeout' : 'network_error';
    throw new Error(`${args.slug} slot ${i}: ${label}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new Error(`${args.slug} slot ${i}: HTTP ${response.status} ${publicErrorBody(rawText)}`);
  }
  const json = JSON.parse(rawText);
  const candidate = json.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const imagePart = parts.find((part) => part.inlineData?.data);
  const textParts = parts.filter((part) => part.text && !part.thought).map((part) => part.text);
  const trace = {
    slug: args.slug,
    variation: i,
    startedAt,
    completedAt: new Date().toISOString(),
    model: args.model,
    endpoint,
    promptFile: args.promptFile,
    promptSha256: createHash('sha256').update(prompt).digest('hex'),
    prompt,
    generationConfig: body.generationConfig,
    response: {
      modelVersion: json.modelVersion ?? null,
      responseId: json.responseId ?? null,
      finishReason: candidate?.finishReason ?? null,
      usageMetadata: json.usageMetadata ?? null,
      text: textParts.join('\n').trim(),
      image: null,
    },
  };
  if (!imagePart) {
    writeFileSync(join(traceDir, `slot-${String(i).padStart(2, '0')}.json`), JSON.stringify(trace, null, 2) + '\n');
    throw new Error(`${args.slug} slot ${i}: response contained no image (${trace.response.finishReason ?? 'unknown'})`);
  }
  const mime = imagePart.inlineData.mimeType || 'image/png';
  const extension = mime.includes('jpeg') ? 'jpg' : mime.split('/').pop() || 'png';
  const bytes = Buffer.from(imagePart.inlineData.data, 'base64');
  const imageFile = `slot-${String(i).padStart(2, '0')}.${extension}`;
  writeFileSync(join(rawDir, imageFile), bytes);
  trace.response.image = {
    file: `art-sources/slice-01/ai/raw/${args.slug}/${imageFile}`,
    mimeType: mime,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  writeFileSync(join(traceDir, `slot-${String(i).padStart(2, '0')}.json`), JSON.stringify(trace, null, 2) + '\n');
  console.log(`[ai] ${args.slug} slot ${i}: ${imageFile} ${mime} ${bytes.length} bytes, model=${json.modelVersion ?? args.model}`);
}
