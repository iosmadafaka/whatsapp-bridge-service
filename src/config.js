const path = require('path');

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function toInt(value, fallback) {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBool(value, fallback) {
  if (value == null || value === '') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function toList(value, fallback) {
  if (!value) {
    return fallback;
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const rootDir = process.cwd();

module.exports = {
  port: toInt(process.env.PORT, 3000),
  apiToken: required('API_TOKEN'),
  webhookUrl: required('WEBHOOK_URL'),
  webhookTimeoutMs: toInt(process.env.WEBHOOK_TIMEOUT_MS, 10000),
  webhookAuthHeader: process.env.WEBHOOK_AUTH_HEADER || null,
  webhookAuthToken: process.env.WEBHOOK_AUTH_TOKEN || null,
  sessionName: process.env.WHATSAPP_SESSION_NAME || 'bridge',
  authPath: path.resolve(rootDir, process.env.WHATSAPP_AUTH_PATH || '.wwebjs_auth'),
  cachePath: path.resolve(rootDir, process.env.WHATSAPP_CACHE_PATH || '.wwebjs_cache'),
  puppeteerExecutablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
  puppeteerHeadless: toBool(process.env.PUPPETEER_HEADLESS, true),
  puppeteerArgs: toList(process.env.PUPPETEER_ARGS, [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage'
  ]),
  reconnectInitialDelayMs: toInt(process.env.RECONNECT_INITIAL_DELAY_MS, 5000),
  reconnectMaxDelayMs: toInt(process.env.RECONNECT_MAX_DELAY_MS, 60000),
  logLevel: process.env.LOG_LEVEL || 'info'
};
