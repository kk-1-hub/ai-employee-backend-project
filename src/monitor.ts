import 'dotenv/config';
import { logger } from './shared/logger';

const healthUrl = process.env.HEALTH_URL ?? 'http://localhost:9091';
const alertWebhookUrl = process.env.ALERT_WEBHOOK_URL;
const alertPlatform = (process.env.ALERT_PLATFORM ?? 'dingtalk').toLowerCase();
const timeoutMs = Number(process.env.HEALTH_TIMEOUT_MS ?? 5000);

function buildAlertPayload(message: string) {
  if (alertPlatform === 'slack') {
    return { text: message };
  }

  return {
    msgtype: 'text',
    text: { content: message },
  };
}

async function sendAlert(message: string) {
  if (!alertWebhookUrl) {
    logger.error({ message }, 'health check failed and no ALERT_WEBHOOK_URL configured');
    return;
  }

  await fetch(alertWebhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(buildAlertPayload(message)),
  });
}

async function main() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${healthUrl.replace(/\/$/, '')}/api/v1/health/ready`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      await sendAlert(`health ready failed: HTTP ${res.status} ${text}`.trim());
      process.exit(1);
    }
    logger.info({ status: res.status }, 'health ready ok');
    process.exit(0);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    await sendAlert(`health ready check error: ${reason}`);
    process.exit(1);
  } finally {
    clearTimeout(timeout);
  }
}

void main();
