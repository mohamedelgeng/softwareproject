import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import {
  createHash,
  createHmac,
  timingSafeEqual,
} from 'node:crypto';
import { Model } from 'mongoose';
import { AccountsService, PublicUser } from '../accounts/accounts.service';
import { RegisterDto } from '../accounts/dto/register.dto';
import { UserDocument, UserStatus } from '../accounts/schemas/user.schema';
import { Session } from './schemas/session.schema';
import { AuthTokenClaims, AuthenticatedUser } from './auth.types';

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;
const INACTIVITY_TTL_MS = 30 * 60 * 1000;
const LOCK_TTL_MS = 15 * 60 * 1000;

type TokenType = 'access' | 'refresh';

@Injectable()
export class AuthService {
  constructor(
    private readonly accounts: AccountsService,
    private readonly config: ConfigService,
    @InjectModel(Session.name) private readonly sessions: Model<Session>,
  ) {}

  register(dto: RegisterDto): Promise<PublicUser> {
    return this.accounts.register(dto);
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ user: PublicUser; accessToken: string; refreshToken: string }> {
    const user = await this.accounts.findForAuthentication(email);
    if (!user) throw new UnauthorizedException('Invalid email or password.');

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account suspended.');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const now = new Date();
    if (user.lockUntil && user.lockUntil > now) {
      throw new HttpException('Account locked. Try again in 15 minutes.', HttpStatus.LOCKED);
    }

    const validPassword = await this.accounts.verifyPassword(password, user.passwordHash);
    if (!validPassword) {
      const lockUntil = await this.accounts.recordFailedLogin(user);
      if (lockUntil) {
        throw new HttpException('Account locked. Try again in 15 minutes.', HttpStatus.LOCKED);
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    await this.accounts.recordSuccessfulLogin(user.id);
    const tokens = await this.createSession(user);
    return { user: this.accounts.toPublicUser(user), ...tokens };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const claims = this.verifyToken(refreshToken, 'refresh');
    const session = await this.sessions
      .findOne({ _id: claims.sid, userId: claims.sub, revokedAt: null })
      .select('+refreshTokenHash')
      .exec();
    if (!session || !this.hashMatches(refreshToken, session.refreshTokenHash)) {
      throw new UnauthorizedException('Session expired. Please log in again.');
    }

    const now = new Date();
    if (
      session.expiresAt <= now ||
      session.lastActivityAt.getTime() + INACTIVITY_TTL_MS <= now.getTime()
    ) {
      await this.revokeSession(session.id);
      throw new UnauthorizedException('Session expired. Please log in again.');
    }

    const user = await this.accounts.findById(claims.sub);
    if (!user || user.status !== UserStatus.ACTIVE || user.tokenVersion !== claims.ver) {
      await this.revokeSession(session.id);
      throw new UnauthorizedException('Session expired. Please log in again.');
    }

    const nextRefresh = this.signToken(
      user.id,
      session.id,
      'refresh',
      user.tokenVersion,
      REFRESH_TTL_SECONDS,
    );
    const nextAccess = this.signToken(
      user.id,
      session.id,
      'access',
      user.tokenVersion,
      ACCESS_TTL_SECONDS,
    );
    const rotation = await this.sessions.updateOne(
      { _id: session._id, refreshTokenHash: session.refreshTokenHash },
      {
        $set: {
          refreshTokenHash: this.hashToken(nextRefresh),
          lastActivityAt: now,
          expiresAt: new Date(now.getTime() + INACTIVITY_TTL_MS),
        },
      },
    );
    if (rotation.modifiedCount !== 1) {
      throw new UnauthorizedException('Session token has already been used.');
    }
    return { accessToken: nextAccess, refreshToken: nextRefresh };
  }

  async logout(cookieHeader?: string): Promise<void> {
    const candidates = [
      this.readCookie(cookieHeader, 'refresh_token'),
      this.readCookie(cookieHeader, 'access_token'),
    ];
    for (const token of candidates) {
      if (!token) continue;
      let claims: AuthTokenClaims;
      try {
        claims = this.verifyToken(token);
      } catch {
        // A malformed, expired, or already-revoked cookie must not prevent logout.
        continue;
      }
      await this.revokeSession(claims.sid);
      return;
    }
  }

  async authenticateAccessToken(token: string | undefined): Promise<AuthenticatedUser> {
    if (!token) throw new UnauthorizedException('Authentication required.');
    const claims = this.verifyToken(token, 'access');
    const now = new Date();
    const session = await this.sessions.findById(claims.sid).exec();

    let rejectionReason: string | undefined;
    let shouldRevoke = false;
    if (!session) {
      rejectionReason = 'session record not found in the configured database';
    } else if (session.userId.toString() !== claims.sub) {
      rejectionReason = 'session belongs to a different account';
    } else if (session.revokedAt) {
      rejectionReason = 'session has been revoked';
    } else if (session.expiresAt.getTime() <= now.getTime()) {
      rejectionReason = 'session expiry time has passed';
      shouldRevoke = true;
    } else if (
      session.lastActivityAt.getTime() + INACTIVITY_TTL_MS <= now.getTime()
    ) {
      rejectionReason = 'session inactivity limit has passed';
      shouldRevoke = true;
    }

    if (rejectionReason) {
      console.warn(`[auth] Access session rejected: ${rejectionReason}.`);
      if (session && shouldRevoke) await this.revokeSession(session.id);
      throw new UnauthorizedException('Session expired. Please log in again.');
    }

    // The rejection checks above guarantee a live session.
    if (!session) throw new UnauthorizedException('Session expired. Please log in again.');

    const user = await this.accounts.findById(claims.sub);
    if (
      !user ||
      user.status !== UserStatus.ACTIVE ||
      user.tokenVersion !== claims.ver
    ) {
      await this.revokeSession(session.id);
      throw new UnauthorizedException('Authentication required.');
    }

    await this.sessions.updateOne(
      { _id: session._id },
      {
        $set: {
          lastActivityAt: now,
          expiresAt: new Date(now.getTime() + INACTIVITY_TTL_MS),
        },
      },
    );
    return {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      mustChangePassword: user.mustChangePassword,
      emailVerified: user.emailVerified !== false,
      moderatorProviderType: user.moderatorProviderType,
      moderatorProviderId: user.moderatorProviderId,
    };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.accounts.findForAuthenticationById(userId);
    if (!user || !(await this.accounts.verifyPassword(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    await this.accounts.changePassword(user, newPassword);
    await this.sessions.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  async revokeAllSessionsForUser(userId: string): Promise<void> {
    await this.sessions.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  readCookie(cookieHeader: string | undefined, cookieName: string): string | undefined {
    if (!cookieHeader) return undefined;
    for (const part of cookieHeader.split(';')) {
      const separator = part.indexOf('=');
      if (separator < 0) continue;
      if (part.slice(0, separator).trim() !== cookieName) continue;
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  isProduction(): boolean {
    return this.config.get<string>('NODE_ENV', 'development') === 'production';
  }

  private async createSession(user: UserDocument): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    const now = new Date();
    const session = await this.sessions.create({
      userId: user._id,
      refreshTokenHash: 'pending',
      lastActivityAt: now,
      expiresAt: new Date(now.getTime() + INACTIVITY_TTL_MS),
    });
    const refreshToken = this.signToken(
      user.id,
      session.id,
      'refresh',
      user.tokenVersion,
      REFRESH_TTL_SECONDS,
    );
    const accessToken = this.signToken(
      user.id,
      session.id,
      'access',
      user.tokenVersion,
      ACCESS_TTL_SECONDS,
    );
    await this.sessions.updateOne(
      { _id: session._id },
      { $set: { refreshTokenHash: this.hashToken(refreshToken) } },
    );
    return { accessToken, refreshToken };
  }

  private signToken(
    userId: string,
    sessionId: string,
    type: TokenType,
    version: number,
    lifetimeSeconds: number,
  ): string {
    const now = Math.floor(Date.now() / 1000);
    const header = this.encodeJson({ alg: 'HS256', typ: 'JWT' });
    const payload = this.encodeJson({
      sub: userId,
      sid: sessionId,
      typ: type,
      ver: version,
      iat: now,
      exp: now + lifetimeSeconds,
    });
    const input = `${header}.${payload}`;
    return `${input}.${this.signature(input, this.secretFor(type))}`;
  }

  private verifyToken(token: string, expectedType?: TokenType): AuthTokenClaims {
    const parts = token.split('.');
    if (parts.length !== 3) throw new UnauthorizedException('Invalid session token.');
    const [headerPart, payloadPart, signaturePart] = parts;
    const header = this.decodeJson(headerPart) as { alg?: unknown };
    if (header.alg !== 'HS256') throw new UnauthorizedException('Invalid session token.');

    const payload = this.decodeJson(payloadPart) as Partial<AuthTokenClaims>;
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      (payload.typ !== 'access' && payload.typ !== 'refresh') ||
      typeof payload.ver !== 'number' ||
      typeof payload.exp !== 'number' ||
      typeof payload.iat !== 'number' ||
      (expectedType && payload.typ !== expectedType) ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      throw new UnauthorizedException('Invalid or expired session token.');
    }

    const expectedSignature = this.signature(
      `${headerPart}.${payloadPart}`,
      this.secretFor(payload.typ),
    );
    const provided = Buffer.from(signaturePart, 'base64url');
    const expected = Buffer.from(expectedSignature, 'base64url');
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid session token.');
    }
    return payload as AuthTokenClaims;
  }

  private signature(input: string, secret: string): string {
    return createHmac('sha256', secret).update(input).digest('base64url');
  }

  private secretFor(type: TokenType): string {
    const key = type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET';
    return this.config.getOrThrow<string>(key);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private hashMatches(token: string, storedHash: string): boolean {
    const actual = Buffer.from(this.hashToken(token), 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  private async revokeSession(sessionId: string): Promise<void> {
    await this.sessions.updateOne(
      { _id: sessionId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  private encodeJson(value: unknown): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  private decodeJson(value: string): unknown {
    try {
      return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as unknown;
    } catch {
      throw new UnauthorizedException('Invalid session token.');
    }
  }
}
