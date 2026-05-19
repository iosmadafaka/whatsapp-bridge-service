function toIsoTimestamp(unixSeconds) {
  if (!Number.isFinite(unixSeconds)) {
    return null;
  }

  return new Date(unixSeconds * 1000).toISOString();
}

function safePreviewText(value, maxLength = 280) {
  const text = String(value || '').trim();
  if (!text) {
    return null;
  }

  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function inferEventType(message) {
  if (message?.type === 'reaction') {
    return 'reaction';
  }

  if (message?.type === 'revoked') {
    return 'delete';
  }

  return 'message';
}

function inferMessageKind(message) {
  if (!message?.type) {
    return 'unknown';
  }

  if (message.type === 'chat') {
    return 'text';
  }

  return message.type;
}

function getRawReactionData(message) {
  const data = message?._data || {};
  const reactionText = data.reactionText || data.reaction || data.reactionTextMsg;
  const targetMessageId =
    data.reactionParentKey?.id ||
    data.reactionParentKey?.id?.toString?.() ||
    data.reactionMessageKey?.id ||
    data.targetMsgId ||
    null;
  const targetParticipant =
    data.reactionParentKey?.participant ||
    data.reactionMessageKey?.participant ||
    data.targetMsgAuthor ||
    null;

  return {
    emoji: reactionText || null,
    targetMessageId,
    targetSenderWaId: targetParticipant || null
  };
}

function getMediaMetadata(message) {
  const data = message?._data || {};
  const hasMedia = Boolean(message?.hasMedia || data.mediaKey || data.directPath);

  return {
    hasMedia,
    mimeType: data.mimetype || null,
    fileName: data.filename || null,
    fileSize: Number.isFinite(data.size) ? data.size : null,
    durationMs: Number.isFinite(data.seconds) ? data.seconds * 1000 : null
  };
}

function extractSender({ message, contact }) {
  return {
    waId: contact?.id?._serialized || message.author || message.from || null,
    phone: contact?.number ? `+${contact.number}` : null,
    displayName: contact?.name || contact?.pushname || message?._data?.notifyName || null,
    pushName: contact?.pushname || message?._data?.notifyName || null
  };
}

async function buildReplyContext(message) {
  if (!message?.hasQuotedMsg) {
    return {
      isReply: false,
      quotedMessageId: null,
      quotedSenderWaId: null,
      quotedTextPreview: null
    };
  }

  try {
    const quoted = await message.getQuotedMessage();
    return {
      isReply: true,
      quotedMessageId: quoted?.id?._serialized || null,
      quotedSenderWaId: quoted?.author || quoted?.from || null,
      quotedTextPreview: safePreviewText(quoted?.body || quoted?._data?.caption || '')
    };
  } catch (_error) {
    return {
      isReply: true,
      quotedMessageId: null,
      quotedSenderWaId: null,
      quotedTextPreview: null
    };
  }
}

function buildThreading({ chatId, messageId, replyContext }) {
  const parentMessageId = replyContext.quotedMessageId || null;
  const threadRoot = parentMessageId || messageId || 'unknown';

  return {
    threadKey: `${chatId || 'unknown'}:${threadRoot}`,
    parentMessageId
  };
}

async function normalizeInboundEvent({ message, chat, contact }) {
  const messageId = message?.id?._serialized || null;
  const eventType = inferEventType(message);
  const replyContext = await buildReplyContext(message);
  const reactionRaw = getRawReactionData(message);
  const reactionContext = {
    isReaction: eventType === 'reaction',
    emoji: eventType === 'reaction' ? reactionRaw.emoji : null,
    targetMessageId: eventType === 'reaction' ? reactionRaw.targetMessageId : null,
    targetSenderWaId: eventType === 'reaction' ? reactionRaw.targetSenderWaId : null
  };

  return {
    eventId: `${messageId || 'unknown'}:${message?.timestamp || Date.now()}`,
    eventType,
    timestamp: toIsoTimestamp(message?.timestamp),
    timestampUnix: message?.timestamp || null,
    chat: {
      id: message?.from || null,
      name: chat?.name || null,
      isGroup: Boolean(chat?.isGroup)
    },
    message: {
      id: messageId,
      kind: inferMessageKind(message),
      text: message?.body || null,
      caption: message?._data?.caption || null
    },
    sender: extractSender({ message, contact }),
    replyContext,
    reactionContext,
    media: getMediaMetadata(message),
    threading: buildThreading({
      chatId: message?.from,
      messageId,
      replyContext
    }),
    raw: {
      type: message?.type || null,
      from: message?.from || null,
      author: message?.author || null,
      fromMe: Boolean(message?.fromMe)
    }
  };
}

module.exports = {
  normalizeInboundEvent
};
