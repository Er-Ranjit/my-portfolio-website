const nodemailer = require("nodemailer");
const { logoPath, contactAdminEmail, contactConfirmationEmail } = require("./templates");

const sentNotifications = new Map();
const pendingNotifications = new Map();
const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

function getEmailConfig(env = process.env) {
  const port = Number(env.SMTP_PORT || 465);
  return {
    host: env.SMTP_HOST || "smtp.gmail.com",
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 465,
    secure: env.SMTP_SECURE === undefined ? port === 465 : env.SMTP_SECURE.toLowerCase() === "true",
    user: (env.SMTP_USER || "").trim(),
    pass: env.SMTP_APP_PASSWORD || "",
    fromEmail: (env.MAIL_FROM_EMAIL || env.SMTP_USER || "").trim(),
    fromName: (env.MAIL_FROM_NAME || "ARL.Solution").trim(),
    adminEmail: (env.CONTACT_NOTIFICATION_EMAIL || env.SMTP_USER || "").trim(),
  };
}

function createEmailService({ env = process.env, createTransport = nodemailer.createTransport, logger = console } = {}) {
  const config = getEmailConfig(env);
  let transporter;

  function getTransporter() {
    if (!config.user || !config.pass || !config.fromEmail || !config.adminEmail) return null;
    if (!transporter) {
      transporter = createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: { user: config.user, pass: config.pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
    }
    return transporter;
  }

  async function sendContactNotifications(contact, submissionKey) {
    const mailer = getTransporter();
    if (!mailer) return { configured: false, sent: false };

    const key = String(submissionKey || "");
    if (!key) throw new Error("A stable contact submission key is required for email deduplication.");

    const now = Date.now();
    for (const [sentKey, expiresAt] of sentNotifications) {
      if (expiresAt <= now) sentNotifications.delete(sentKey);
    }
    if (sentNotifications.has(key)) return { configured: true, sent: false, duplicate: true };
    if (pendingNotifications.has(key)) {
      await pendingNotifications.get(key);
      return { configured: true, sent: false, duplicate: true };
    }

    const sender = `"${config.fromName.replace(/[\r\n"\\]/g, "").slice(0, 80)}" <${config.fromEmail}>`;
    const attachment = { filename: "arl-solution.png", path: logoPath, cid: "arl-solution-logo" };
    const notificationTask = (async () => {
      const messages = [
        {
          from: sender,
          to: config.adminEmail,
          replyTo: contact.email,
          ...contactAdminEmail(contact),
          attachments: [attachment],
        },
        {
          from: sender,
          to: contact.email,
          ...contactConfirmationEmail(contact),
          attachments: [attachment],
        },
      ];
      const outcomes = await Promise.allSettled(messages.map((message) => Promise.resolve().then(() => mailer.sendMail(message))));
      const sent = outcomes.filter((outcome) => outcome.status === "fulfilled").length;
      const failed = outcomes.length - sent;
      if (failed) logger.error("Contact email delivery incomplete:", `${sent} sent, ${failed} failed`);
      if (sent) sentNotifications.set(key, Date.now() + DEDUPE_WINDOW_MS);
      if (sentNotifications.size > 5000) sentNotifications.delete(sentNotifications.keys().next().value);
      return { configured: true, sent: sent > 0, adminSent: outcomes[0].status === "fulfilled", confirmationSent: outcomes[1].status === "fulfilled" };
    })();

    pendingNotifications.set(key, notificationTask);
    try {
      return await notificationTask;
    } catch (error) {
      logger.error("Contact email delivery failed:", error.name || "Error");
      return { configured: true, sent: false };
    } finally {
      if (pendingNotifications.get(key) === notificationTask) pendingNotifications.delete(key);
    }
  }

  return { sendContactNotifications };
}

module.exports = { createEmailService, getEmailConfig };
