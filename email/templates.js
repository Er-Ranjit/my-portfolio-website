const path = require("path");

const logoPath = path.join(__dirname, "..", "public", "images", "arl-solution-transparent.png");
const brand = {
  name: "ARL.Solution",
  gold: "#B69849",
  ivory: "#FAF9F6",
  ink: "#181818",
  muted: "#655F55",
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function emailShell({ preheader, content }) {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"></head>
  <body style="margin:0;padding:0;background:${brand.ivory};font-family:Arial,Helvetica,sans-serif;color:${brand.ink};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${brand.ivory};width:100%;">
      <tr><td align="center" style="padding:28px 14px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e5dfd2;border-radius:12px;overflow:hidden;">
          <tr><td style="padding:22px 28px;border-bottom:1px solid #e5dfd2;">
            <img src="cid:arl-solution-logo" width="190" alt="ARL.Solution" style="display:block;width:190px;max-width:100%;height:auto;border:0;">
          </td></tr>
          <tr><td style="padding:30px 28px 34px;">${content}</td></tr>
          <tr><td style="padding:18px 28px;background:#181818;color:#ffffff;font-size:12px;line-height:1.6;">ARL.Solution <span style="color:${brand.gold};">|</span> Thoughtful software, built with care.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function contactAdminEmail(contact) {
  const name = escapeHtml(contact.name);
  const email = escapeHtml(contact.email);
  const message = escapeHtml(contact.message).replace(/\r?\n/g, "<br>");
  const subjectName = String(contact.name || "New contact").replace(/[\r\n]+/g, " ").slice(0, 100);
  return {
    subject: `New portfolio inquiry from ${subjectName}`,
    text: `A new contact message was received.\n\nName: ${contact.name}\nEmail: ${contact.email}\n\nMessage:\n${contact.message}`,
    html: emailShell({
      preheader: `New message from ${contact.name}`,
      content: `<p style="margin:0 0 8px;color:${brand.gold};font-size:12px;font-weight:700;letter-spacing:1.4px;">NEW PORTFOLIO INQUIRY</p>
        <h1 style="margin:0 0 22px;font-size:25px;line-height:1.25;font-weight:700;">A new message is waiting.</h1>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:14px;line-height:1.7;">
          <tr><td style="padding:8px 0;color:${brand.muted};width:76px;">Name</td><td style="padding:8px 0;font-weight:600;">${name}</td></tr>
          <tr><td style="padding:8px 0;color:${brand.muted};">Email</td><td style="padding:8px 0;"><a href="mailto:${email}" style="color:${brand.ink};">${email}</a></td></tr>
        </table>
        <div style="margin-top:18px;padding:18px;background:${brand.ivory};border-left:3px solid ${brand.gold};font-size:14px;line-height:1.7;overflow-wrap:anywhere;">${message}</div>`,
    }),
  };
}

function contactConfirmationEmail(contact) {
  const name = escapeHtml(contact.name);
  return {
    subject: "Thank you for contacting ARL.Solution",
    text: `Hi ${contact.name},\n\nThank you for reaching out to ARL.Solution. Your message has been received, and I will review it and get back to you as soon as I can.\n\nRegards,\nRanjit Kumar\nARL.Solution`,
    html: emailShell({
      preheader: "Your message has been received by ARL.Solution.",
      content: `<p style="margin:0 0 8px;color:${brand.gold};font-size:12px;font-weight:700;letter-spacing:1.4px;">MESSAGE RECEIVED</p>
        <h1 style="margin:0 0 18px;font-size:25px;line-height:1.25;font-weight:700;">Thank you, ${name}.</h1>
        <p style="margin:0 0 14px;color:${brand.muted};font-size:15px;line-height:1.75;">Your message reached ARL.Solution. I’ll review your note and get back to you as soon as I can.</p>
        <p style="margin:24px 0 0;font-size:14px;line-height:1.7;">Regards,<br><strong>Ranjit Kumar</strong><br><span style="color:${brand.gold};">ARL.Solution</span></p>`,
    }),
  };
}

module.exports = { logoPath, contactAdminEmail, contactConfirmationEmail, escapeHtml };
