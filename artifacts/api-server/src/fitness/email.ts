/**
 * Sends email through the Google Workspace mailbox (decision 0033): SMTP with an app password. Replit Secrets:
 * SMTP_USER (the Workspace account), SMTP_PASS (its app password), MAIL_FROM (optional, e.g.
 * "Noskov Fitness <hello@noskovfitness.com>", an alias of that account). Without them, development logs the email.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../lib/logger';

const env = process.env;
let transport: Transporter | null = null;

export const emailEnabled = () => !!(env.SMTP_USER && env.SMTP_PASS);

export async function sendEmail(to: string, subject: string, text: string): Promise<{ sent: boolean }> {
  if (!emailEnabled()) {
    if (env.NODE_ENV === 'production') throw new Error('Email is not set up (SMTP_USER, SMTP_PASS).');
    logger.info({ to, subject, text }, 'email (not sent: SMTP not set up)');
    return { sent: false };
  }
  transport ??= nodemailer.createTransport({ host: env.SMTP_HOST || 'smtp.gmail.com', port: 465, secure: true, auth: { user: env.SMTP_USER!, pass: env.SMTP_PASS! } });
  await transport.sendMail({ from: env.MAIL_FROM || `Noskov Fitness <${env.SMTP_USER}>`, to, subject, text });
  return { sent: true };
}

/**
 * A short note to the owner (Replit Secret NOTIFY_EMAIL, e.g. vadim@noskovfitness.com; several comma-separated) when
 * someone signs up, puts a card on file or cancels. Nothing is sent without it, and it never fails the request.
 */
export async function notifyOwner(subject: string, lines: (string | null | undefined | false)[]): Promise<void> {
  const to = env.NOTIFY_EMAIL?.trim();
  if (!to) return;
  try { await sendEmail(to, `Noskov Fitness: ${subject}`, lines.filter(Boolean).join('\n')); }
  catch (err) { logger.warn({ err: String(err) }, 'owner notification not sent'); }
}

/**
 * Emails written in the console (decision 0081) come from Olga and can leave through their own sending service, so a big
 * list never hurts the mailbox that sends sign-in codes. Replit Secrets: MARKETING_SMTP_HOST, MARKETING_SMTP_USER,
 * MARKETING_SMTP_PASS and MARKETING_FROM (the address that service may send from). Without all four, they go through the
 * ordinary mailbox, for small lists only. MARKETING_REPLY_TO is where answers go.
 */
let bulk: Transporter | null = null;
export const bulkReady = () => !!(env.MARKETING_SMTP_HOST && env.MARKETING_SMTP_USER && env.MARKETING_SMTP_PASS && env.MARKETING_FROM);
export const mailboxOnly = () => !bulkReady();
const fromAddress = () => (bulkReady() ? env.MARKETING_FROM! : env.MAIL_FROM || env.SMTP_USER || 'info@noskovfitness.com').replace(/^.*<([^>]+)>.*$/, '$1').trim();
export const senderName = () => `Olga Noskov <${fromAddress()}>`;

export async function sendFromOlga(m: { to: string; subject: string; text: string; html: string; unsubscribe?: string }): Promise<void> {
  const mail = { from: { name: 'Olga Noskov', address: fromAddress() }, replyTo: env.MARKETING_REPLY_TO || 'olga@noskovfitness.com', to: m.to, subject: m.subject, text: m.text, html: m.html,
    // Gmail and Yahoo show their own Unsubscribe button with these two.
    headers: m.unsubscribe ? { 'List-Unsubscribe': `<${m.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined };
  if (bulkReady()) {
    bulk ??= nodemailer.createTransport({ pool: true, maxConnections: 1, host: env.MARKETING_SMTP_HOST!, port: 465, secure: true, auth: { user: env.MARKETING_SMTP_USER!, pass: env.MARKETING_SMTP_PASS! } });
    await bulk.sendMail(mail);
    return;
  }
  if (!emailEnabled()) {
    if (env.NODE_ENV === 'production') throw new Error('Email is not set up (SMTP_USER, SMTP_PASS).');
    logger.info({ to: m.to, subject: m.subject, text: m.text }, 'email (not sent: SMTP not set up)');
    return;
  }
  transport ??= nodemailer.createTransport({ host: env.SMTP_HOST || 'smtp.gmail.com', port: 465, secure: true, auth: { user: env.SMTP_USER!, pass: env.SMTP_PASS! } });
  await transport.sendMail(mail);
}
