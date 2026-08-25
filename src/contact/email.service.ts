import nodemailer from "nodemailer";
import { config } from "../config/env.js";

// ── Email service abstraction ──
// The email provider is configurable through environment variables.
// This can be replaced with any provider (SendGrid, Mailgun, AWS SES, etc.)
// by implementing the same interface.

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!config.email.host) {
    // Email not configured — log instead
    return null;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.port === 465,
      auth: config.email.user
        ? { user: config.email.user, pass: config.email.password }
        : undefined,
    });
  }
  return transporter;
}

// ── Send contact form notification to the portfolio owner ──

export async function sendContactNotification(message: {
  id: string;
  name: string;
  email: string;
  subject: string | null;
  message: string;
}): Promise<void> {
  const transport = getTransporter();
  const notifyEmail = config.email.contactNotifyEmail;

  if (!transport || !notifyEmail) {
    // Email not configured — log the message for development
    console.log("\n  [EMAIL] Contact form notification (email not configured):");
    console.log(`  From: ${message.name} <${message.email}>`);
    console.log(`  Subject: ${message.subject ?? "(no subject)"}`);
    console.log(`  Message: ${message.message.slice(0, 200)}...`);
    console.log("");
    return;
  }

  await transport.sendMail({
    from: config.email.from || notifyEmail,
    to: notifyEmail,
    replyTo: message.email,
    subject: `[Portfolio Contact] ${message.subject ?? "New message"}`,
    text: `New contact form submission:\n\nName: ${message.name}\nEmail: ${message.email}\nSubject: ${message.subject ?? "(none)"}\n\nMessage:\n${message.message}`,
    html: `
      <h2>New contact form submission</h2>
      <p><strong>Name:</strong> ${message.name}</p>
      <p><strong>Email:</strong> ${message.email}</p>
      <p><strong>Subject:</strong> ${message.subject ?? "(none)"}</p>
      <p><strong>Message:</strong></p>
      <p>${message.message.replace(/\n/g, "<br>")}</p>
    `,
  });
}
