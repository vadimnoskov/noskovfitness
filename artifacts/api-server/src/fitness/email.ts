/**
 * Sends email through the Google Workspace mailbox (decision 0033): SMTP with an app password. Replit Secrets:
 * SMTP_USER (the Workspace account), SMTP_PASS (its app password), MAIL_FROM (optional, e.g.
 * "Noskov Fitness <hello@noskovfitness.com>", an alias of that account). Without them, development logs the email.
 */
import nodemailer from 'nodemailer';
import { logger } from '../lib/logger';

const env = process.env;
let transport: nodemailer.Transporter | null = null;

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
