const assert = require("node:assert/strict");
const test = require("node:test");

const {
  MAX_CONVERSATIONS,
  MAX_MESSAGES_PER_CONVERSATION,
  createStore,
  historyForRequest,
} = require("../public/chat-history");

function createMemoryStorage(initial = null) {
  const values = new Map();
  if (initial) values.set(initial.key, initial.value);
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

test("default store uses global browser storage when available", () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });

  try {
    const store = createStore();
    assert.equal(store.save({ id: "default-store", messages: [{ role: "user", text: "Stored by default" }] }), true);
    assert.equal(store.get("default-store").messages[0].text, "Stored by default");
  } finally {
    if (originalDescriptor) Object.defineProperty(globalThis, "localStorage", originalDescriptor);
    else delete globalThis.localStorage;
  }
});

test("conversations persist across store recreation and restore messages for context", () => {
  const storage = createMemoryStorage();
  const firstPageStore = createStore(storage);
  const messages = [
    { role: "user", text: "Which projects use React?" },
    { role: "assistant", text: "The portfolio lists these React projects." },
    { role: "user", text: "Can you name them?" },
  ];
  assert.equal(firstPageStore.save({ id: "restore-me", title: "React projects", createdAt: 100, updatedAt: 200, messages }), true);

  // A new store instance models a page reload with the same browser localStorage.
  const afterReload = createStore(storage);
  const restored = afterReload.get("restore-me");
  assert.deepEqual(restored.messages, messages);
  assert.deepEqual(historyForRequest(restored.messages), messages.slice(0, 2));
});

test("rename updates recent metadata and delete removes the conversation", () => {
  const store = createStore(createMemoryStorage());
  store.save({ id: "manage-me", title: "Initial title", messages: [{ role: "user", text: "Hello there" }] });
  assert.equal(store.rename("manage-me", "Planning and architecture"), true);
  assert.equal(store.get("manage-me").title, "Planning and architecture");
  assert.equal(store.delete("manage-me"), true);
  assert.equal(store.get("manage-me"), null);
  assert.equal(store.delete("manage-me"), false);
});

test("request context preserves the last twelve prior turns and excludes the current question", () => {
  const messages = Array.from({ length: 30 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    text: `turn-${index}`,
  }));
  messages.push({ role: "user", text: "current-question" });
  const context = historyForRequest(messages);
  assert.equal(context.length, 12);
  assert.equal(context.at(-1).text, "turn-29");
  assert.equal(context.some((message) => message.text === "current-question"), false);
});

test("history limits, invalid roles, and malformed localStorage are handled safely", () => {
  const storage = createMemoryStorage();
  const store = createStore(storage);
  const overlongMessages = Array.from({ length: MAX_MESSAGES_PER_CONVERSATION + 5 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    text: `message-${index}`,
  }));
  overlongMessages.push({ role: "system", text: "should not persist" });
  store.save({ id: "bounded", title: "Bounded", messages: overlongMessages });
  assert.equal(store.get("bounded").messages.length, MAX_MESSAGES_PER_CONVERSATION);
  assert.equal(store.get("bounded").messages.some((message) => message.role === "system"), false);

  const raw = storage.getItem(store.key);
  storage.setItem(store.key, "{broken json");
  assert.deepEqual(store.list(), []);
  assert.equal(store.save({ id: "recovered", title: "Fresh chat", messages: [{ role: "user", text: "Still works" }] }), true);
  assert.equal(store.get("recovered").messages[0].text, "Still works");
  assert.equal(raw.includes("bounded"), true);
});

test("conversation count remains capped and unavailable storage never throws", () => {
  const storage = createMemoryStorage();
  const store = createStore(storage);
  for (let index = 0; index < MAX_CONVERSATIONS + 4; index += 1) {
    store.save({
      id: `chat-${index}`,
      title: `Chat ${index}`,
      createdAt: index,
      updatedAt: index,
      messages: [{ role: "user", text: `Question ${index}` }],
    });
  }
  assert.equal(store.list().length, MAX_CONVERSATIONS);

  const brokenStorage = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("quota"); },
    removeItem() { throw new Error("blocked"); },
  };
  const safeStore = createStore(brokenStorage);
  assert.deepEqual(safeStore.list(), []);
  assert.equal(safeStore.save({ id: "no-storage", messages: [{ role: "user", text: "Question" }] }), false);
  assert.equal(safeStore.delete("no-storage"), false);
});
