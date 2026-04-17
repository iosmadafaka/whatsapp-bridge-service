const fs = require('fs');
const path = require('path');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth } = require('whatsapp-web.js');
const config = require('./config');
const { sendInboundMessageWebhook } = require('./webhook');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function normalizePhoneNumberToChatId(phoneNumber) {
  const digits = String(phoneNumber || '').replace(/\D/g, '');
  if (!digits) {
    throw new Error('phoneNumber must contain digits');
  }

  return `${digits}@c.us`;
}

class WhatsAppService {
  constructor() {
    this.client = null;
    this.state = 'starting';
    this.info = null;
    this.lastQr = null;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.isInitializing = false;
  }

  async start() {
    ensureDir(config.authPath);
    ensureDir(config.cachePath);
    await this.initializeClient();
  }

  getStatus() {
    return {
      state: this.state,
      clientInfo: this.info,
      hasQr: Boolean(this.lastQr),
      reconnectAttempt: this.reconnectAttempt
    };
  }

  isReady() {
    return this.state === 'ready';
  }

  async sendMessage({ phoneNumber, chatId, message }) {
    if (!this.client || !this.isReady()) {
      throw new Error('WhatsApp client is not ready');
    }

    if (!message || !String(message).trim()) {
      throw new Error('message is required');
    }

    const targetChatId = chatId || normalizePhoneNumberToChatId(phoneNumber);
    const sentMessage = await this.client.sendMessage(targetChatId, message);

    return {
      id: sentMessage.id?._serialized || null,
      chatId: targetChatId,
      timestamp: sentMessage.timestamp || null
    };
  }

  async initializeClient() {
    if (this.isInitializing) {
      return;
    }

    this.isInitializing = true;
    this.state = 'initializing';

    if (this.client) {
      try {
        await this.client.destroy();
      } catch (error) {
        console.error('Failed to destroy previous client:', error.message);
      }
    }

    const client = new Client({
      authStrategy: new LocalAuth({
        clientId: config.sessionName,
        dataPath: config.authPath
      }),
      webVersionCache: {
        type: 'local',
        path: path.join(config.cachePath, 'web-version-cache')
      },
      puppeteer: {
        headless: config.puppeteerHeadless,
        executablePath: config.puppeteerExecutablePath,
        args: config.puppeteerArgs
      }
    });

    this.attachEventHandlers(client);
    this.client = client;

    try {
      await client.initialize();
    } catch (error) {
      console.error('WhatsApp initialization failed:', error.message);
      this.scheduleReconnect();
    } finally {
      this.isInitializing = false;
    }
  }

  attachEventHandlers(client) {
    client.on('qr', (qr) => {
      this.state = 'awaiting_qr_scan';
      this.lastQr = qr;
      console.log('WhatsApp QR received. Scan it to authenticate the session.');
      qrcode.generate(qr, { small: true });
    });

    client.on('authenticated', () => {
      this.state = 'authenticated';
      this.lastQr = null;
      console.log('WhatsApp session authenticated.');
    });

    client.on('ready', async () => {
      this.state = 'ready';
      this.reconnectAttempt = 0;
      this.lastQr = null;
      this.info = await client.info;
      console.log(`WhatsApp client is ready as ${this.info?.wid?._serialized || 'unknown'}.`);
    });

    client.on('message', async (message) => {
      if (message.fromMe) {
        return;
      }

      if (message.type !== 'chat') {
        return;
      }

      try {
        const chat = await message.getChat();
        const contact = await message.getContact();

        const payload = {
          messageId: message.id?._serialized || null,
          chatId: message.from,
          chatName: chat?.name || null,
          sender: {
            id: contact?.id?._serialized || message.author || message.from,
            pushName: contact?.pushname || message._data?.notifyName || null,
            number: contact?.number || null
          },
          body: message.body,
          timestamp: message.timestamp,
          type: message.type
        };

        await sendInboundMessageWebhook(payload);
      } catch (error) {
        console.error('Failed to forward inbound message to webhook:', error.message);
      }
    });

    client.on('auth_failure', (message) => {
      this.state = 'auth_failure';
      console.error(`WhatsApp authentication failure: ${message}`);
      this.scheduleReconnect();
    });

    client.on('disconnected', (reason) => {
      this.state = 'disconnected';
      this.info = null;
      console.error(`WhatsApp client disconnected: ${reason}`);
      this.scheduleReconnect();
    });

    client.on('change_state', (state) => {
      console.log(`WhatsApp state changed: ${state}`);
    });
  }

  scheduleReconnect() {
    if (this.reconnectTimer || this.isInitializing) {
      return;
    }

    const delay = Math.min(
      config.reconnectInitialDelayMs * Math.max(this.reconnectAttempt + 1, 1),
      config.reconnectMaxDelayMs
    );

    this.reconnectAttempt += 1;
    console.log(`Scheduling WhatsApp reconnect in ${delay}ms.`);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      await this.initializeClient();
    }, delay);
  }
}

module.exports = {
  WhatsAppService,
  normalizePhoneNumberToChatId
};
