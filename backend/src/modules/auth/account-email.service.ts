import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { UserStatus } from '../accounts/schemas/user.schema';
import { MailService } from '../mail/mail.service';
import { AccountToken, AccountTokenPurpose } from './schemas/account-token.schema';
import { AuthService } from './auth.service';

const RESET_TTL_MS = 30 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Email verification (ACC-02) and email-based password recovery (ACC-07). */
@Injectable()
export class AccountEmailService {
  constructor(
    @InjectModel(AccountToken.name) private readonly tokens: Model<AccountToken>,
    private readonly accounts: AccountsService,
    private readonly auth: AuthService,
    private readonly mail: MailService,
  ) {}

  /** ACC-02: emails a 24-hour verification link. Any earlier link stops working. */
  async sendVerification(user: { id: string; name: string; email: string }): Promise<void> {
    const token = await this.issue(user.id, AccountTokenPurpose.VERIFY_EMAIL, VERIFY_TTL_MS);
    await this.mail.send({
      to: user.email,
      subject: 'Confirm your email address',
      greeting: `Welcome to Trip Planner, ${user.name.split(' ')[0]}!`,
      paragraphs: ['Please confirm that this is your email address. You can browse straight away; booking flights and stays opens once your address is confirmed.'],
      action: { label: 'Confirm my email', url: this.mail.appUrl(`/verify-email?token=${token}`) },
      footnote: 'The link works once and expires in 24 hours. If you did not create an account, ignore this email.',
    });
  }

  async verifyEmail(token: string): Promise<void> {
    const used = await this.consume(token, AccountTokenPurpose.VERIFY_EMAIL);
    if (!used) throw new BadRequestException('This verification link is invalid, already used or expired. Sign in to send a new one.');
    await this.accounts.markEmailVerified(String(used.userId));
  }

  /**
   * ACC-07: emails a 30-minute reset link when an active account has this address. The caller
   * answers the same way either way, and the email is sent in the background so the response
   * time does not reveal whether the account exists.
   */
  requestPasswordReset(email: string): void {
    void (async () => {
      const user = await this.accounts.findByEmail(email);
      if (!user || user.status !== UserStatus.ACTIVE) return;
      const token = await this.issue(user.id, AccountTokenPurpose.RESET_PASSWORD, RESET_TTL_MS);
      await this.mail.send({
        to: user.email,
        subject: 'Reset your password',
        greeting: `Hello ${user.name.split(' ')[0]},`,
        paragraphs: ['We received a request to reset the password of your Trip Planner account. Choose a new password with the button below.'],
        action: { label: 'Choose a new password', url: this.mail.appUrl(`/reset-password?token=${token}`) },
        footnote: 'The link works once and expires in 30 minutes; requesting another link cancels this one. If you did not ask for a reset, ignore this email: your password stays the same.',
      });
    })().catch(() => undefined);
  }

  /** ACC-07: sets the new password, signs out every session and clears a login lock. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const used = await this.consume(token, AccountTokenPurpose.RESET_PASSWORD);
    if (!used) throw new BadRequestException('This reset link is invalid, already used or expired. Request a new one.');
    const userId = String(used.userId);
    await this.accounts.resetPassword(userId, newPassword);
    await this.auth.revokeAllSessionsForUser(userId);
  }

  private async issue(userId: string, purpose: AccountTokenPurpose, ttlMs: number): Promise<string> {
    const now = new Date();
    await this.tokens.updateMany({ userId: new Types.ObjectId(userId), purpose, usedAt: null, invalidatedAt: null }, { $set: { invalidatedAt: now } });
    const token = randomBytes(32).toString('base64url');
    await this.tokens.create({ userId: new Types.ObjectId(userId), purpose, tokenHash: hash(token), expiresAt: new Date(now.getTime() + ttlMs) });
    return token;
  }

  /** Marks a valid link used, atomically, so it works exactly once. */
  private consume(token: string, purpose: AccountTokenPurpose) {
    if (!token || token.length > 200) return Promise.resolve(null);
    const now = new Date();
    return this.tokens
      .findOneAndUpdate({ tokenHash: hash(token), purpose, usedAt: null, invalidatedAt: null, expiresAt: { $gt: now } }, { $set: { usedAt: now } }, { new: true })
      .lean()
      .exec();
  }
}
