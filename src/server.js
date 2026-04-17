const express = require('express');
const config = require('./config');

function createServer({ whatsapp }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    if (req.path === '/health' || req.path === '/ready') {
      return next();
    }

    const auth = req.get('authorization') || '';
    const expected = `Bearer ${config.apiToken}`;

    if (auth !== expected) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    next();
  });

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'whatsapp-bridge',
      state: whatsapp.getStatus().state
    });
  });

  app.get('/ready', (_req, res) => {
    if (!whatsapp.isReady()) {
      return res.status(503).json({
        ok: false,
        status: whatsapp.getStatus()
      });
    }

    res.json({
      ok: true,
      status: whatsapp.getStatus()
    });
  });

  app.get('/api/session', (_req, res) => {
    res.json({
      ok: true,
      status: whatsapp.getStatus()
    });
  });

  app.post('/api/messages', async (req, res) => {
    const { phoneNumber, chatId, message } = req.body || {};

    if ((!phoneNumber && !chatId) || !message) {
      return res.status(400).json({
        error: 'Provide message and either phoneNumber or chatId'
      });
    }

    try {
      const result = await whatsapp.sendMessage({ phoneNumber, chatId, message });
      res.status(202).json({
        ok: true,
        result
      });
    } catch (error) {
      const status = error.message === 'WhatsApp client is not ready' ? 503 : 400;
      res.status(status).json({
        ok: false,
        error: error.message
      });
    }
  });

  app.use((err, _req, res, _next) => {
    console.error('Unhandled HTTP error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  });

  return app;
}

module.exports = {
  createServer
};
