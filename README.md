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

## Webhook payload (Phase 1 conversation context)

Inbound events from other people are POSTed to `WEBHOOK_URL` as normalized conversation payloads.

```json
{
  "eventId": "false_15551234567@c.us_ABC123:1710000000",
  "eventType": "message",
  "timestamp": "2024-03-09T16:00:00.000Z",
  "timestampUnix": 1710000000,
  "chat": {
    "id": "120363000000000000@g.us",
    "name": "Broker Ops",
    "isGroup": true
  },
  "message": {
    "id": "false_15551234567@c.us_ABC123",
    "kind": "text",
    "text": "Confirmed for 3pm",
    "caption": null
  },
  "sender": {
    "waId": "15551234567@c.us",
    "phone": "+15551234567",
    "displayName": "John Broker",
    "pushName": "John"
  },
  "replyContext": {
    "isReply": true,
    "quotedMessageId": "false_15550000000@c.us_XYZ987",
    "quotedSenderWaId": "15550000000@c.us",
    "quotedTextPreview": "Can we do 3pm?"
  },
  "reactionContext": {
    "isReaction": false,
    "emoji": null,
    "targetMessageId": null,
    "targetSenderWaId": null
  },
  "media": {
    "hasMedia": false,
    "mimeType": null,
    "fileName": null,
    "fileSize": null,
    "durationMs": null
  },
  "threading": {
    "threadKey": "120363000000000000@g.us:false_15550000000@c.us_XYZ987",
    "parentMessageId": "false_15550000000@c.us_XYZ987"
  },
  "raw": {
    "type": "chat",
    "from": "120363000000000000@g.us",
    "author": "15551234567@c.us",
    "fromMe": false
  }
}
```

Notes:

- `eventType` is currently one of `message`, `reaction`, or `delete`.
- `replyContext` links replies to quoted messages when available.
- `reactionContext` carries emoji and target message linkage for reaction events.
- `media` provides metadata for non-text messages without downloading media bodies.

## Deployment notes

- Keep `.wwebjs_auth` on persistent disk so the VM can restart without re-scanning QR.
- On small Linux VMs, `--no-sandbox` and `--disable-dev-shm-usage` are often necessary.
- Put the service behind a firewall or reverse proxy and use a strong `API_TOKEN`.
- Run it under `systemd` or another supervisor so the process is restarted if Node exits.

Example `systemd` unit: [deploy/whatsapp-bridge.service](/C:/Users/nodar/OneDrive/Desktop/VSCODE%20Projects/VSCODE%20WhatsApp%20Bridge/deploy/whatsapp-bridge.service)
