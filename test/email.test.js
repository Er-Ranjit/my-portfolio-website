const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const fs = require("node:fs");
const nodemailer = require("nodemailer");

const { createEmailService, getEmailConfig } = require("../email/service");
const { contactAdminEmail, contactConfirmationEmail, logoPath } = require("../email/templates");
const Contact = require("../models/Contact");
const app = require("../server");

const smtpEnv = {
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: "465",
  SMTP_USER: "sender@example.com",
  SMTP_APP_PASSWORD: "test-only-password",
  CONTACT_NOTIFICATION_EMAIL: "admin@example.com",
};

test("Gmail SMTP configuration defaults to encrypted port 465 and supports STARTTLS", () => {
  assert.equal(getEmailConfig(smtpEnv).host, "smtp.gmail.com");
  assert.equal(getEmailConfig(smtpEnv).secure, true);
  assert.equal(getEmailConfig({ ...smtpEnv, SMTP_PORT: "587" }).secure, false);
  assert.equal(getEmailConfig({ ...smtpEnv, SMTP_PORT: "587", SMTP_SECURE: "true" }).secure, true);
});

test("branded templates escape untrusted contact content and include text alternatives", () => {
  const contact = {
    name: '<img src=x onerror="alert(1)">',
    email: "client@example.com",
    message: "Hello <script>alert(1)</script>\nThanks",
  };
  const admin = contactAdminEmail(contact);
  const confirmation = contactConfirmationEmail(contact);
  assert.match(admin.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(admin.html, /<script>/i);
  assert.match(confirmation.html, /&lt;img/);
  assert.match(admin.text, /Hello <script>/);
  assert.match(confirmation.text, /ARL\.Solution/);
  assert.equal(fs.existsSync(logoPath), true);
});

test("mock SMTP sends admin and client emails once, including for concurrent duplicates", async () => {
  const messages = [];
  let releaseSend;
  const sendGate = new Promise((resolve) => { releaseSend = resolve; });
  const createTransport = (options) => {
    assert.equal(options.host, "smtp.gmail.com");
    assert.deepEqual(options.auth, { user: "sender@example.com", pass: "test-only-password" });
    return {
      sendMail: async (message) => {
        messages.push(message);
        await sendGate;
        return { messageId: `mock-${messages.length}` };
      },
    };
  };
  const service = createEmailService({ env: smtpEnv, createTransport, logger: { error() {} } });
  const contact = { name: "Ranjit Test", email: "client@example.com", message: "A test inquiry message." };

  const first = service.sendContactNotifications(contact, "smtp-mock-test-concurrent");
  await new Promise((resolve) => setImmediate(resolve));
  const duplicate = service.sendContactNotifications(contact, "smtp-mock-test-concurrent");
  releaseSend();
  const [result, duplicateResult] = await Promise.all([first, duplicate]);

  assert.equal(result.adminSent, true);
  assert.equal(result.confirmationSent, true);
  assert.equal(duplicateResult.duplicate, true);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].to, "admin@example.com");
  assert.equal(messages[1].to, "client@example.com");
  assert.equal(messages[0].replyTo, "client@example.com");
  assert.equal(messages[0].attachments[0].cid, "arl-solution-logo");
  const repeat = await service.sendContactNotifications(contact, "smtp-mock-test-concurrent");
  assert.equal(repeat.duplicate, true);
  assert.equal(messages.length, 2);
});

test("SMTP failure is reported without throwing; missing credentials disable sending", async () => {
  let attempts = 0;
  const logger = { errors: [], error(...args) { this.errors.push(args); } };
  const service = createEmailService({
    env: smtpEnv,
    createTransport: () => ({ sendMail: async () => { attempts += 1; throw new Error("smtp test failure"); } }),
    logger,
  });
  const result = await service.sendContactNotifications(
    { name: "Failure Test", email: "client@example.com", message: "This is a test message." },
    "smtp-mock-test-failure",
  );
  assert.equal(result.sent, false);
  assert.equal(attempts, 2);
  assert.equal(logger.errors.length, 1);

  let transportCreated = false;
  const disabled = createEmailService({ env: {}, createTransport: () => { transportCreated = true; } });
  assert.deepEqual(await disabled.sendContactNotifications({}, "smtp-unconfigured"), { configured: false, sent: false });
  assert.equal(transportCreated, false);
});

test("contact route saves once and preserves success when email delivery fails", async (t) => {
  const originalSave = Contact.prototype.save;
  const originalEmailService = app.locals.emailService;
  const originalConsoleError = console.error;
  const saved = [];
  let notificationCalls = 0;
  Contact.prototype.save = async function saveMock() { saved.push(this); return this; };
  app.locals.emailService = {
    async sendContactNotifications() {
      notificationCalls += 1;
      throw new Error("simulated SMTP outage");
    },
  };
  console.error = () => {};
  t.after(() => {
    Contact.prototype.save = originalSave;
    app.locals.emailService = originalEmailService;
    console.error = originalConsoleError;
  });

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const contact = {
    name: "SMTP Failure Regression",
    email: "client@example.com",
    message: "The database save must survive an SMTP outage.",
  };

  const firstResponse = await fetch(`${origin}/contact`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(contact),
  });
  const firstBody = await firstResponse.json();
  const duplicateResponse = await fetch(`${origin}/contact`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(contact),
  });
  const duplicateBody = await duplicateResponse.json();

  assert.equal(firstResponse.status, 201);
  assert.equal(firstBody.success, true);
  assert.equal(duplicateResponse.status, 200);
  assert.equal(duplicateBody.duplicate, true);
  assert.equal(saved.length, 1);
  assert.equal(notificationCalls, 1);
});
