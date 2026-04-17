const config = require('./config');

async function sendInboundMessageWebhook(payload) {
  const headers = {
    'Content-Type': 'application/json'
  };

  if (config.webhookAuthHeader && config.webhookAuthToken) {
    headers[config.webhookAuthHeader] = config.webhookAuthToken;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.webhookTimeoutMs);

  try {
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Webhook request failed with ${response.status}${body ? `: ${body}` : ''}`);
    }
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  sendInboundMessageWebhook
};
