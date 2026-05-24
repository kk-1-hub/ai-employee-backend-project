#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

function parseArgs(argv) {
  let prompt = '';

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--max-turns' || arg === '--tools' || arg === '--output-format' || arg === '--permission-mode') {
      index += 1;
      continue;
    }
    if (arg === '--print' || arg === '--include-partial-messages') {
      continue;
    }
    prompt = arg;
  }

  return prompt.trim();
}

function emitResult(text) {
  process.stdout.write(`${JSON.stringify({ type: 'result', result: text })}\n`);
}

function emitDelta(text) {
  process.stdout.write(`${JSON.stringify({ delta: text })}\n`);
}

async function emitChunked(text) {
  const chunks = text.match(/.{1,18}/gu) ?? [text];
  for (const chunk of chunks) {
    emitDelta(chunk);
    await new Promise((resolve) => setTimeout(resolve, 35));
  }
}

const prompt = parseArgs(process.argv.slice(2));
if (!prompt) {
  process.stderr.write('Missing prompt\n');
  process.exit(1);
}

function extractText(output) {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const jsonStart = lines.findIndex((line) => line.startsWith('{'));
  const jsonText = jsonStart >= 0 ? lines.slice(jsonStart).join('\n') : '';
  if (!jsonText) return null;

  const payload = JSON.parse(jsonText);
  const text = Array.isArray(payload?.payloads)
    ? payload.payloads
        .map((item) => (typeof item?.text === 'string' ? item.text : ''))
        .filter(Boolean)
        .join('\n')
    : '';

  return text || null;
}

function runOpenClawOnce() {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'openclaw',
      ['agent', '--local', '--json', '--thinking', 'low', '--session-id', `workbuddy-${randomUUID()}`, '--message', prompt],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          FORCE_COLOR: '0',
        },
      },
    );

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (error) => reject(error));
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || stdout.trim() || `openclaw exited with code ${code ?? 'unknown'}`));
        return;
      }

      try {
        const text = extractText(`${stdout}\n${stderr}`);
        if (!text) {
          reject(new Error(stderr.trim() || stdout.trim() || 'OpenClaw returned no text payload'));
          return;
        }
        resolve(text);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Failed to parse OpenClaw output'));
      }
    });
  });
}

const retries = 2;
let attempt = 0;

while (attempt <= retries) {
  try {
    const text = await runOpenClawOnce();
    await emitChunked(text);
    emitResult(text);
    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const shouldRetry = message.includes('Unexpected end of JSON input') && attempt < retries;
    if (!shouldRetry) {
      process.stderr.write(message);
      process.exit(1);
    }
    attempt += 1;
  }
}
