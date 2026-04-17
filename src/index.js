require('dotenv').config();

const config = require('./config');
const { createServer } = require('./server');
const { WhatsAppService } = require('./whatsapp');

async function main() {
  const whatsapp = new WhatsAppService();
  await whatsapp.start();

  const app = createServer({ whatsapp });
  const server = app.listen(config.port, () => {
    console.log(`WhatsApp bridge listening on port ${config.port}.`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down.`);
    server.close(async () => {
      if (whatsapp.client) {
        try {
          await whatsapp.client.destroy();
        } catch (error) {
          console.error('Failed to close WhatsApp client cleanly:', error.message);
        }
      }

      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('Fatal startup error:', error);
  process.exit(1);
});
