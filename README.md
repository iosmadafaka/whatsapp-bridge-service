# WhatsApp Bridge Service

Small Node.js service for a Linux VM that keeps a persistent WhatsApp Web session, sends outbound messages through an HTTP API, and forwards inbound messages to a webhook.

## Features

- Persistent WhatsApp session via `LocalAuth`
- Outbound send endpoint for either `phoneNumber` or `chatId`
- Inbound webhook forwarding for messages from other people only
- Bearer token protection for API endpoints
- Health and readiness endpoints
- Automatic reconnect loop after disconnects or startup failures

## Requirements

- Node.js 20+
- A Linux VM with Chromium/Chrome available for Puppeteer
- WhatsApp account access for the initial QR scan

## Environment

Copy `.env.example` to `.env` and set the values.

Required:

- `API_TOKEN`: bearer token required by the API
- `WEBHOOK_URL`: URL that receives inbound message events

Common:

- `PORT`: HTTP port, default `3000`
- `WHATSAPP_SESSION_NAME`: logical session name, default `bridge`
- `WHATSAPP_AUTH_PATH`: persistent auth storage path, default `.wwebjs_auth`
- `PUPPETEER_EXECUTABLE_PATH`: absolute path to Chrome/Chromium if needed
- `PUPPETEER_ARGS`: comma-separated Puppeteer flags for Linux VMs
- `WEBHOOK_AUTH_HEADER`: optional header name for webhook authentication
- `WEBHOOK_AUTH_TOKEN`: optional token value for that header

## Install

```bash
npm install
```

## Run

```bash
npm start
```

On first startup the service prints an ASCII QR code to the terminal. Scan it with the WhatsApp mobile app. After that, the session is reused from disk.

## API

### `GET /health`

Basic liveness check. No auth required.

### `GET /ready`

Readiness check. Returns `200` only when WhatsApp is ready. No auth required.

### `GET /api/session`

Returns session state. Requires:

```http
Authorization: Bearer <API_TOKEN>
```

### `POST /api/messages`

Send a WhatsApp message to an existing chat or a phone number.

Headers:

```http
Authorization: Bearer <API_TOKEN>
Content-Type: application/json
```

Body using a phone number:

```json
{
  "phoneNumber": "15551234567",
  "message": "Hello from the bridge"
}
```

Body using an existing chat:

```json
{
  "chatId": "15551234567@c.us",
  "message": "Hello again"
}
```

Response:

```json
{
  "ok": true,
  "result": {
    "id": "true_15551234567@c.us_ABC123",
    "chatId": "15551234567@c.us",
    "timestamp": 1710000000
  }
}
```

## Webhook payload

Inbound messages from other people are POSTed to `WEBHOOK_URL`.

```json
{
  "messageId": "false_15551234567@c.us_ABC123",
  "chatId": "15551234567@c.us",
  "chatName": "John",
  "sender": {
    "id": "15551234567@c.us",
    "pushName": "John",
    "number": "15551234567"
  },
  "body": "Hi",
  "timestamp": 1710000000,
  "type": "chat"
}
```

## Deployment notes

- Keep `.wwebjs_auth` on persistent disk so the VM can restart without re-scanning QR.
- On small Linux VMs, `--no-sandbox` and `--disable-dev-shm-usage` are often necessary.
- Put the service behind a firewall or reverse proxy and use a strong `API_TOKEN`.
- Run it under `systemd` or another supervisor so the process is restarted if Node exits.

Example `systemd` unit: [deploy/whatsapp-bridge.service](/C:/Users/nodar/OneDrive/Desktop/VSCODE%20Projects/VSCODE%20WhatsApp%20Bridge/deploy/whatsapp-bridge.service)
