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
