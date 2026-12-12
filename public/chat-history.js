(function attachChatHistory(root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PortfolioChatHistory = api;
})(typeof window !== "undefined" ? window : globalThis, function createChatHistoryModule(root) {
  const STORAGE_KEY = "arl-solution-portfolio-chat-history-v1";
  const MAX_CONVERSATIONS = 20;
  const MAX_MESSAGES_PER_CONVERSATION = 25;
  const MAX_MESSAGE_LENGTH = 3000;
  const MAX_TITLE_LENGTH = 80;

  function cleanText(value, limit) {
    return typeof value === "string" ? value.replace(/\0/g, "").slice(0, limit) : "";
  }

  function normalizeMessages(messages) {
    if (!Array.isArray(messages)) return [];
    return messages
      .filter((message) => message && (message.role === "user" || message.role === "assistant"))
      .slice(-MAX_MESSAGES_PER_CONVERSATION)
      .map((message) => ({ role: message.role, text: cleanText(message.text, MAX_MESSAGE_LENGTH) }))
      .filter((message) => message.text.trim().length > 0);
  }

  function normalizeConversation(value) {
    if (!value || typeof value !== "object" || typeof value.id !== "string" || !value.id || !Array.isArray(value.messages)) return null;
    const messages = normalizeMessages(value.messages);
    if (!messages.length) return null;
    const now = Date.now();
    const createdAt = Number.isFinite(value.createdAt) ? value.createdAt : now;
    const updatedAt = Number.isFinite(value.updatedAt) ? value.updatedAt : createdAt;
    const inferredTitle = messages.find((message) => message.role === "user")?.text || "Conversation";
    const title = cleanText(value.title || inferredTitle, MAX_TITLE_LENGTH).trim() || "Conversation";
    return { id: cleanText(value.id, 100), title, createdAt, updatedAt, messages };
  }

  function sortRecent(conversations) {
    return conversations.sort((left, right) => right.updatedAt - left.updatedAt);
  }

  function createStore(storage) {
    let targetStorage = storage;
    if (!targetStorage) {
      try { targetStorage = root.localStorage; } catch { targetStorage = null; }
    }

    function read() {
      if (!targetStorage) return [];
      try {
        const parsed = JSON.parse(targetStorage.getItem(STORAGE_KEY) || "[]");
        if (!Array.isArray(parsed)) return [];
        return sortRecent(parsed.map(normalizeConversation).filter(Boolean)).slice(0, MAX_CONVERSATIONS);
      } catch {
        return [];
      }
    }

    function write(conversations) {
      if (!targetStorage) return false;
      const bounded = sortRecent(conversations.map(normalizeConversation).filter(Boolean)).slice(0, MAX_CONVERSATIONS);
      if (!bounded.length) {
        try {
          targetStorage.setItem(STORAGE_KEY, "[]");
          return true;
        } catch {
          return false;
        }
      }

      while (bounded.length) {
        try {
          targetStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
          return true;
        } catch {
          if (bounded.length === 1) return false;
          bounded.pop();
        }
      }
      return false;
    }

    return {
      list() { return read().map((conversation) => ({ ...conversation, messages: conversation.messages.map((message) => ({ ...message })) })); },
      get(id) {
        const conversation = read().find((item) => item.id === id);
        return conversation ? { ...conversation, messages: conversation.messages.map((message) => ({ ...message })) } : null;
      },
      save(value) {
        const conversation = normalizeConversation(value);
        if (!conversation) return false;
        const conversations = read().filter((item) => item.id !== conversation.id);
        conversations.push(conversation);
        return write(conversations);
      },
      rename(id, title) {
        const normalizedTitle = cleanText(title, MAX_TITLE_LENGTH).trim();
        if (!normalizedTitle) return false;
        const conversations = read();
        const conversation = conversations.find((item) => item.id === id);
        if (!conversation) return false;
        conversation.title = normalizedTitle;
        conversation.updatedAt = Date.now();
        return write(conversations);
      },
      delete(id) {
        const conversations = read();
        const next = conversations.filter((item) => item.id !== id);
        return next.length !== conversations.length && write(next);
      },
      clear() {
        if (!targetStorage) return false;
        try { targetStorage.removeItem(STORAGE_KEY); return true; } catch { return false; }
      },
      key: STORAGE_KEY,
    };
  }

  function historyForRequest(messages) {
    return normalizeMessages(messages).slice(0, -1).slice(-12);
  }

  return {
    STORAGE_KEY,
    MAX_CONVERSATIONS,
    MAX_MESSAGES_PER_CONVERSATION,
    MAX_MESSAGE_LENGTH,
    MAX_TITLE_LENGTH,
    createStore,
    normalizeMessages,
    historyForRequest,
  };
});
