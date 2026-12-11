import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export type MailMessage = {
  to: string;
  subject: string;
  /** Greeting line, e.g. "Hello Laila,". */
  greeting?: string;
  /** Body paragraphs, plain text (escaped for the HTML part). */
  paragraphs: string[];
  /** Optional call-to-action button. */
  action?: { label: string; url: string };
  /** Small print under the button. */
  footnote?: string;
};

type TestInbox = { user: string; pass: string; smtp: { host: string; port: number; secure: boolean }; web: string };

const ETHEREAL_FILE = resolve(process.cwd(), '.ethereal.json');

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Email over SMTP (GEN-01-B, ACC-02, ACC-07). SMTP_HOST/PORT/USER/PASS select a real server or a
 * hosted test inbox such as Mailtrap. Without SMTP_HOST, development uses an Ethereal test inbox:
 * created once, kept in backend/.ethereal.json, and every message is logged with a preview link.
 * Sending never throws to the caller: an email failure must not undo a booking or a notification.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger('Mail');
  private transport: Transporter | null = null;
  private testInbox = false;
  private ready: Promise<void> = Promise.resolve();

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    // Not awaited: creating a test inbox needs the network and must not delay start-up.
    this.ready = this.setup().catch((error: unknown) => {
      this.logger.warn(`Email is disabled: ${(error as Error).message}`);
      this.transport = null;
    });
  }

  /** Absolute link into the web app, e.g. appUrl('/bookings/1'). */
  appUrl(path: string): string {
    const base = (this.config.get<string>('APP_URL') ?? 'http://localhost:3001').replace(/\/$/, '');
    return `${base}${path}`;
  }

  async send(message: MailMessage): Promise<void> {
    await this.ready;
    if (!this.transport) return;
    try {
      const info = await this.transport.sendMail({
        from: this.config.get<string>('SMTP_FROM') ?? 'Trip Planner <no-reply@trip-planner.test>',
        to: message.to,
        subject: message.subject,
        text: this.text(message),
        html: this.html(message),
      });
      const preview = this.testInbox ? nodemailer.getTestMessageUrl(info) : false;
      console.log(`[mail] Sent "${message.subject}" to ${message.to}${preview ? ` - preview: ${preview}` : ''}`);
    } catch (error) {
      this.logger.warn(`Could not send "${message.subject}" to ${message.to}: ${(error as Error).message}`);
    }
  }

  private async setup(): Promise<void> {
    const host = this.config.get<string>('SMTP_HOST');
    if (host) {
      const port = Number(this.config.get<string>('SMTP_PORT') ?? 587);
      const user = this.config.get<string>('SMTP_USER');
      this.transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: user ? { user, pass: this.config.get<string>('SMTP_PASS') ?? '' } : undefined });
      console.log(`[mail] Email via SMTP ${host}:${port}.`);
      return;
    }
    if (this.config.get<string>('NODE_ENV') === 'production') {
      this.logger.warn('SMTP_HOST is not set: email is disabled.');
      return;
    }
    let inbox: TestInbox;
    if (existsSync(ETHEREAL_FILE)) {
      inbox = JSON.parse(readFileSync(ETHEREAL_FILE, 'utf8')) as TestInbox;
    } else {
      inbox = await nodemailer.createTestAccount();
      writeFileSync(ETHEREAL_FILE, JSON.stringify(inbox, null, 2));
    }
    this.transport = nodemailer.createTransport({ host: inbox.smtp.host, port: inbox.smtp.port, secure: inbox.smtp.secure, auth: { user: inbox.user, pass: inbox.pass } });
    this.testInbox = true;
    console.log(`[mail] Development test inbox ${inbox.user} (sign in at https://ethereal.email/login with the credentials in backend/.ethereal.json).`);
  }

  private text(m: MailMessage): string {
    return [m.greeting, ...m.paragraphs, m.action ? `${m.action.label}: ${m.action.url}` : undefined, m.footnote, '— Trip Planner'].filter(Boolean).join('\n\n');
  }

  private html(m: MailMessage): string {
    const p = (t: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#18202c">${escape(t)}</p>`;
    const button = m.action
      ? `<p style="margin:28px 0"><a href="${escape(m.action.url)}" style="display:inline-block;background:#16243a;color:#fbf7ef;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:14px;font-weight:600">${escape(m.action.label)}</a></p>`
      : '';
    return `<!doctype html><html><body style="margin:0;background:#f6f3ec;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f3ec;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf9;border:1px solid #e4ddcf;border-radius:16px;overflow:hidden">
<tr><td style="background:#0f1a2c;padding:22px 32px;font-family:Georgia,serif;font-size:20px;color:#fbf7ef">Trip<span style="color:#e2c58f">·</span>Planner</td></tr>
<tr><td style="padding:32px">
<h1 style="margin:0 0 20px;font-family:Georgia,serif;font-size:24px;font-weight:600;color:#18202c">${escape(m.subject)}</h1>
${m.greeting ? p(m.greeting) : ''}${m.paragraphs.map(p).join('')}${button}
${m.footnote ? `<p style="margin:0;font-size:12px;line-height:1.5;color:#5c6370">${escape(m.footnote)}</p>` : ''}
</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #e4ddcf;font-size:12px;color:#5c6370">Trip Planner · Flights, stays and day-by-day plans. All prices in EGP.</td></tr>
</table></td></tr></table></body></html>`;
  }
}
