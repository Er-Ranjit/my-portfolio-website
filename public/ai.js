const chatBox = document.getElementById("chatBox");
const userInput = document.getElementById("userMessage");
const sendButton = document.getElementById("sendBtn");
const chatForm = document.getElementById("assistantForm");
const deleteChatButton = document.getElementById("clearChatTopBtn");
const welcomePanel = document.getElementById("welcomePanel");
const historyList = document.getElementById("conversationHistory");
const historyEmpty = document.getElementById("historyEmpty");
const historyCount = document.getElementById("historyCount");
const historyNotice = document.getElementById("historyNotice");
const assistantMain = document.querySelector(".assistant-main");
const historyManager = window.PortfolioChatHistory;
const conversationStore = historyManager?.createStore();

let conversation = [];
let sending = false;
let requestSequence = 0;
let activeController = null;
let lastQuestion = "";
let activeConversationId = createConversationId();
let activeConversationTitle = "New chat";
let activeConversationCreatedAt = Date.now();

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function scrollToLatest() {
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  requestAnimationFrame(() => {
    chatBox.scrollTo({
      top: chatBox.scrollHeight,
      behavior,
    });
  });
}

function createConversationId() {
  return window.crypto?.randomUUID?.() || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createIconButton(label, pathData, onClick) {
  const button = createElement("button", "history-action");
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathData);
  icon.appendChild(path);
  button.appendChild(icon);
  button.addEventListener("click", onClick);
  return button;
}

function renderConversationList() {
  if (!conversationStore) return;
  const saved = conversationStore.list();
  historyList.querySelectorAll(".history-item").forEach((entry) => entry.remove());
  historyEmpty.hidden = saved.length > 0;
  historyCount.textContent = String(saved.length);

  saved.forEach((item) => {
    const wrapper = createElement("div", `history-item${item.id === activeConversationId ? " history-item--active" : ""}`);
    const open = createElement("button", "history-entry");
    open.type = "button";
    open.title = item.title;
    open.setAttribute("aria-label", `Open conversation: ${item.title}`);
    if (item.id === activeConversationId) open.setAttribute("aria-current", "true");

    const icon = createElement("span", "history-entry-icon", "↳");
    icon.setAttribute("aria-hidden", "true");
    const label = createElement("span", "history-entry-label", item.title);
    open.append(icon, label);
    open.addEventListener("click", () => loadConversation(item.id));

    const actions = createElement("div", "history-actions");
    actions.append(
      createIconButton(`Rename ${item.title}`, "m12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z", () => renameConversation(item)),
      createIconButton(`Delete ${item.title}`, "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6", () => deleteConversation(item.id)),
    );
    wrapper.append(open, actions);
    historyList.appendChild(wrapper);
  });
}

function persistActiveConversation() {
  if (!conversationStore || !conversation.length) return;
  const firstQuestion = conversation.find((message) => message.role === "user")?.text || "New chat";
  if (activeConversationTitle === "New chat") activeConversationTitle = firstQuestion.replace(/\s+/g, " ").trim().slice(0, 80);
  const saved = conversationStore.save({
    id: activeConversationId,
    title: activeConversationTitle,
    createdAt: activeConversationCreatedAt,
    updatedAt: Date.now(),
    messages: conversation,
  });
  historyNotice.hidden = saved;
  historyNotice.textContent = saved ? "" : "Chat history could not be saved in this browser.";
  renderConversationList();
}

function cancelPendingRequest() {
  requestSequence += 1;
  activeController?.abort();
  activeController = null;
  removeTyping();
  if (sending) setComposerState(false);
}

function resetVisibleConversation() {
  conversation = [];
  lastQuestion = "";
  chatBox.querySelectorAll(".message-row").forEach((row) => row.remove());
  welcomePanel.hidden = false;
  userInput.value = "";
  userInput.style.height = "auto";
  setComposerState(false);
}

function startNewConversation() {
  cancelPendingRequest();
  activeConversationId = createConversationId();
  activeConversationTitle = "New chat";
  activeConversationCreatedAt = Date.now();
  resetVisibleConversation();
  renderConversationList();
}

function loadConversation(id) {
  const saved = conversationStore?.get(id);
  if (!saved) return;
  cancelPendingRequest();
  activeConversationId = saved.id;
  activeConversationTitle = saved.title;
  activeConversationCreatedAt = saved.createdAt;
  conversation = saved.messages.map((message) => ({ ...message }));
  lastQuestion = [...conversation].reverse().find((message) => message.role === "user")?.text || "";
  userInput.value = "";
  userInput.style.height = "auto";
  chatBox.querySelectorAll(".message-row").forEach((row) => row.remove());
  welcomePanel.hidden = conversation.length > 0;
  conversation.forEach((message, index) => appendMessage(message.role, message.text, { index }));
  setComposerState(false);
  renderConversationList();
}

function renameConversation(item) {
  const title = window.prompt("Rename conversation", item.title);
  if (title === null || !title.trim()) return;
  if (conversationStore?.rename(item.id, title)) {
    if (item.id === activeConversationId) activeConversationTitle = title.trim().slice(0, 80);
    renderConversationList();
  }
}

function deleteConversation(id) {
  const item = conversationStore?.get(id);
  if (!item || !window.confirm(`Delete “${item.title}” from this browser?`)) return;
  if (!conversationStore.delete(id)) return;
  if (id === activeConversationId) startNewConversation();
  else renderConversationList();
}

function appendMessage(role, text, options = {}) {
  const row = createElement("div", `message-row message-row--${role}`);
  const index = options.index ?? conversation.length;
  row.id = `chat-message-${index}`;
  row.dataset.role = role;

  if (role !== "user") {
    const avatar = createElement("span", "message-avatar", "AI");
    avatar.setAttribute("aria-hidden", "true");
    row.appendChild(avatar);
  }

  const bubble = createElement("div", `message-bubble${options.error ? " message-bubble--error" : ""}`);
  const content = createElement("div", "message-content", text);
  bubble.appendChild(content);

  if (options.retry) {
    const retry = createElement("button", "retry-button", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => {
      row.remove();
      sendMessage(options.retry, true);
    });
    bubble.appendChild(retry);
  }

  row.appendChild(bubble);
  chatBox.appendChild(row);
  scrollToLatest();
  return row;
}

function showTyping() {
  removeTyping();
  const row = createElement("div", "message-row message-row--assistant");
  row.id = "typingIndicator";
  row.setAttribute("role", "status");
  row.setAttribute("aria-label", "Assistant is typing");
  const avatar = createElement("span", "message-avatar", "AI");
  avatar.setAttribute("aria-hidden", "true");
  const indicator = createElement("span", "typing-indicator");
  for (let i = 0; i < 3; i += 1) indicator.appendChild(createElement("span"));
  row.append(avatar, indicator);
  chatBox.appendChild(row);
  scrollToLatest();
}

function removeTyping() {
  document.getElementById("typingIndicator")?.remove();
}

function setComposerState(isLoading) {
  sending = isLoading;
  assistantMain.dataset.loading = String(isLoading);
  assistantMain.setAttribute("aria-busy", String(isLoading));
  userInput.disabled = isLoading;
  sendButton.disabled = isLoading || !userInput.value.trim();
  sendButton.setAttribute("aria-label", isLoading ? "Sending message" : "Send message");
  deleteChatButton.disabled = conversation.length === 0;
}

async function consumeAssistantStream(response, onText) {
  if (!response.body) throw new Error("The assistant stream is unavailable. Please try again.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;

  function dispatchFrame(frame) {
    let eventName = "message";
    const dataLines = [];
    frame.split("\n").forEach((line) => {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    });
    if (!dataLines.length) return;

    let data;
    try {
      data = JSON.parse(dataLines.join("\n"));
    } catch {
      throw new Error("The assistant stream returned an invalid response.");
    }

    if (eventName === "delta" && typeof data.text === "string") onText(data.text);
    if (eventName === "error") {
      throw new Error(typeof data.message === "string" ? data.message : "The assistant is temporarily unavailable.");
    }
    if (eventName === "done") completed = true;
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: !done });
      buffer = buffer.replace(/\r\n/g, "\n");
      let separator = buffer.indexOf("\n\n");
      while (separator !== -1) {
        dispatchFrame(buffer.slice(0, separator));
        buffer = buffer.slice(separator + 2);
        separator = buffer.indexOf("\n\n");
      }
      if (done) {
        if (buffer.trim()) dispatchFrame(buffer);
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!completed) throw new Error("The assistant stream ended before the response was complete.");
}

async function sendMessage(suggestedText = null, retry = false) {
  if (sending) return;
  const text = (suggestedText ?? userInput.value).trim();
  if (!text) return;
  if (text.length > 1500) return;

  welcomePanel.hidden = true;
  lastQuestion = text;
  if (!retry) {
    userInput.value = "";
    userInput.style.height = "auto";
    conversation.push({ role: "user", text });
    const userIndex = conversation.length - 1;
    appendMessage("user", text, { index: userIndex });
    persistActiveConversation();
  }

  setComposerState(true);
  showTyping();
  const sequence = ++requestSequence;
  activeController = new AbortController();
  const history = historyManager
    ? historyManager.historyForRequest(conversation)
    : conversation.slice(0, -1).slice(-12).map(({ role, text: entry }) => ({ role, text: entry }));
  let streamedRow = null;
  let streamedText = "";

  try {
    const response = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({ message: text, history }),
      signal: activeController.signal,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const fallback = response.status === 404
        ? "The assistant API was not found. Open the portfolio through the Express server, not Live Server."
        : `The assistant server returned HTTP ${response.status}. Please try again.`;
      throw new Error(typeof data?.message === "string" ? data.message : fallback);
    }
    if (response.headers.get("content-type")?.includes("text/event-stream")) {
      await consumeAssistantStream(response, (textChunk) => {
        if (sequence !== requestSequence) return;
        if (!streamedRow) streamedRow = appendMessage("assistant", "", { index: conversation.length });
        streamedText += textChunk;
        streamedRow.querySelector(".message-content").textContent = streamedText;
        scrollToLatest();
      });
    } else {
      const data = await response.json().catch(() => null);
      if (!data?.success || typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error(typeof data?.message === "string" ? data.message : "The assistant server returned an invalid response.");
      }
      streamedText = data.reply;
    }

    if (sequence !== requestSequence) return;
    if (!streamedText.trim()) throw new Error("The assistant returned an empty response.");
    removeTyping();
    conversation.push({ role: "assistant", text: streamedText });
    if (!streamedRow) appendMessage("assistant", streamedText, { index: conversation.length - 1 });
    persistActiveConversation();
  } catch (error) {
    if (sequence !== requestSequence) return;
    removeTyping();
    if (error.name === "AbortError") return;
    streamedRow?.remove();
    const message = error.message === "Failed to fetch"
      ? "I could not reach the assistant service. Check your connection and try again."
      : error.message || "The assistant is temporarily unavailable. Please try again.";
    appendMessage("error", message, { error: true, retry: lastQuestion });
  } finally {
    if (sequence === requestSequence) {
      activeController = null;
      setComposerState(false);
      userInput.focus({ preventScroll: true });
    }
  }
}

function deleteActiveConversation() {
  if (conversationStore?.get(activeConversationId)) deleteConversation(activeConversationId);
  else startNewConversation();
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage();
});

userInput.addEventListener("input", () => {
  userInput.style.height = "auto";
  userInput.style.height = `${Math.min(userInput.scrollHeight, 132)}px`;
  sendButton.disabled = sending || !userInput.value.trim();
});

userInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

document.getElementById("suggestions").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-question]");
  if (button) sendMessage(button.dataset.question);
});

document.getElementById("clearChatBtn").addEventListener("click", startNewConversation);
deleteChatButton.addEventListener("click", deleteActiveConversation);
setComposerState(false);

if (conversationStore) {
  const mostRecent = conversationStore.list()[0];
  if (mostRecent) loadConversation(mostRecent.id);
  else renderConversationList();
}
