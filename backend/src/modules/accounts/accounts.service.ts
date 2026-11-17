import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { FilterQuery, Model } from 'mongoose';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User, UserDocument, UserRole, UserStatus } from './schemas/user.schema';

const scrypt = promisify(scryptCallback);
const PASSWORD_KEY_LENGTH = 64;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  phone: string | null;
  preferredCurrency: string;
  mustChangePassword: boolean;
};

@Injectable()
export class AccountsService {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  async listForAdmin(query: {
    page?: number;
    limit?: number;
    search?: string;
    role?: UserRole;
    status?: UserStatus;
  }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<User> = {};

    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;

    const search = query.search?.trim();
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const expression = new RegExp(escapedSearch, 'i');
      filter.$or = [{ name: expression }, { email: expression }];
    }

    const [accounts, totalItems] = await Promise.all([
      this.users
        .find(filter)
        .select('name email role status createdAt')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.users.countDocuments(filter).exec(),
    ]);

    return {
      items: accounts.map((account) => ({
        id: account._id.toString(),
        name: account.name,
        email: account.email,
        role: account.role,
        status: account.status,
        registeredAt: account.get('createdAt') as Date,
      })),
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    };
  }

  async seedAdmin(input: {
    name: string;
    email: string;
    password: string;
  }): Promise<'created' | 'already-exists'> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.users.findOne({ email }).exec();

    if (existing) {
      if (existing.role === UserRole.ADMIN) return 'already-exists';
      throw new ConflictException(
        'The configured admin email already belongs to a non-admin account.',
      );
    }

    try {
      await this.users.create({
        name: input.name.trim(),
        email,
        passwordHash: await this.hashPassword(input.password),
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
        termsAccepted: true,
        termsAcceptedAt: new Date(),
      });
      return 'created';
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        const concurrentAccount = await this.users.findOne({ email }).exec();
        if (concurrentAccount?.role === UserRole.ADMIN) return 'already-exists';
        throw new ConflictException(
          'The configured admin email already belongs to a non-admin account.',
        );
      }
      throw error;
    }
  }

  async register(dto: RegisterDto): Promise<PublicUser> {
    const passwordHash = await this.hashPassword(dto.password);
    try {
      const user = await this.users.create({
        name: dto.name,
        email: dto.email,
        passwordHash,
        termsAccepted: true,
        termsAcceptedAt: new Date(),
      });
      return this.toPublicUser(user);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException({
          statusCode: 409,
          message: 'An account with this email already exists.',
          field: 'email',
        });
      }
      throw error;
    }
  }

  findForAuthentication(email: string): Promise<UserDocument | null> {
    return this.users.findOne({ email: email.toLowerCase() }).select('+passwordHash').exec();
  }

  findForAuthenticationById(userId: string): Promise<UserDocument | null> {
    return this.users.findById(userId).select('+passwordHash').exec();
  }

  async findById(userId: string): Promise<UserDocument | null> {
    return this.users.findById(userId).exec();
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<PublicUser> {
    const user = await this.users
      .findByIdAndUpdate(userId, { $set: dto }, { new: true, runValidators: true })
      .exec();
    if (!user) throw new NotFoundException('Account not found.');
    return this.toPublicUser(user);
  }

  async recordFailedLogin(user: UserDocument): Promise<Date | null> {
    const now = new Date();
    const lockExpiry = new Date(now.getTime() + 15 * 60 * 1000);
    const updated = await this.users.findOneAndUpdate(
      { _id: user._id },
      [
        {
          $set: {
            _expiredLock: {
              $and: [
                { $ne: [{ $ifNull: ['$lockUntil', null] }, null] },
                { $lte: ['$lockUntil', now] },
              ],
            },
          },
        },
        {
          $set: {
            failedLoginAttempts: {
              $cond: [
                '$_expiredLock',
                1,
                { $add: [{ $ifNull: ['$failedLoginAttempts', 0] }, 1] },
              ],
            },
          },
        },
        {
          $set: {
            lockUntil: {
              $cond: [{ $gte: ['$failedLoginAttempts', 5] }, lockExpiry, null],
            },
          },
        },
        { $unset: '_expiredLock' },
      ],
      { new: true },
    ).exec();
    return updated?.lockUntil ?? null;
  }

  async recordSuccessfulLogin(userId: string): Promise<void> {
    await this.users.updateOne(
      { _id: userId },
      {
        $set: {
          failedLoginAttempts: 0,
          lockUntil: null,
          lastLoginAt: new Date(),
        },
      },
    );
  }

  async changePassword(user: UserDocument, newPassword: string): Promise<void> {
    const passwordHash = await this.hashPassword(newPassword);
    await this.users.updateOne(
      { _id: user._id },
      {
        $set: { passwordHash, mustChangePassword: false },
        $inc: { tokenVersion: 1 },
      },
    );
  }

  async verifyPassword(password: string, encodedHash: string): Promise<boolean> {
    const [scheme, salt, expectedHex] = encodedHash.split('$');
    if (scheme !== 'scrypt' || !salt || !expectedHex) return false;

    const expected = Buffer.from(expectedHex, 'hex');
    const actual = (await scrypt(password, salt, expected.length)) as Buffer;
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = (await scrypt(password, salt, PASSWORD_KEY_LENGTH)) as Buffer;
    return `scrypt$${salt}$${derived.toString('hex')}`;
  }

  toPublicUser(user: UserDocument): PublicUser {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      phone: user.phone,
      preferredCurrency: user.preferredCurrency,
      mustChangePassword: user.mustChangePassword,
    };
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 11000
    );
  }
}
