import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/auth.types';
import { Airline, AirlineStatus } from './schemas/airline.schema';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';

@Injectable()
export class AirlinesService {
  constructor(@InjectModel(Airline.name) private readonly airlines: Model<Airline>) {}

  async create(dto: CreateAirlineDto) {
    try {
      const airline = await this.airlines.create({
        name: dto.name.trim(),
        code: dto.code.toUpperCase(),
        logoUrl: dto.logoUrl ?? null,
        status: AirlineStatus.ACTIVE,
        extraBagPrice: 0,
        maxExtraBags: 0,
        cancellationTiers: [],
      });
      return this.toPublic(airline);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('An airline with this code already exists.');
      }
      throw error;
    }
  }

  async updateOwn(dto: UpdateAirlineDto, actor: AuthenticatedUser) {
    const airline = await this.requireModeratorAirline(actor);
    // FLT-08: offering extra bags requires a price for them (a new airline starts with price 0).
    const maxExtraBags = dto.maxExtraBags ?? airline.maxExtraBags;
    const extraBagPrice = dto.extraBagPrice ?? airline.extraBagPrice;
    if (maxExtraBags > 0 && !(extraBagPrice > 0)) {
      throw new BadRequestException('Set an extra bag price greater than 0 before allowing extra bags.');
    }
    const updated = await this.airlines
      .findOneAndUpdate(
        { _id: airline._id, status: AirlineStatus.ACTIVE },
        { $set: dto },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException('Active airline profile not found.');
    return this.toPublic(updated);
  }

  async requireModeratorAirline(actor: AuthenticatedUser) {
    if (
      actor.role !== 'moderator' ||
      actor.moderatorProviderType !== 'airline' ||
      !actor.moderatorProviderId
    ) {
      throw new ForbiddenException('An airline moderator account is required.');
    }
    const airline = await this.airlines.findById(actor.moderatorProviderId).exec();
    if (!airline || airline.status !== AirlineStatus.ACTIVE) {
      throw new NotFoundException('Active airline profile not found.');
    }
    return airline;
  }

  async ensureAvailableForModerator(airlineId: string) {
    const airline = await this.airlines.findOne({ _id: airlineId, status: AirlineStatus.ACTIVE }).lean().exec();
    if (!airline) throw new NotFoundException('Active airline not found.');
    if (airline.moderatorUserId) throw new ConflictException('Airline already has a moderator.');
    return airline;
  }

  async assignModerator(airlineId: string, userId: string) {
    const updated = await this.airlines.findOneAndUpdate(
      { _id: airlineId, status: AirlineStatus.ACTIVE, $or: [{ moderatorUserId: null }, { moderatorUserId: userId }] },
      { $set: { moderatorUserId: userId } }, { new: true },
    ).exec();
    if (!updated) throw new ConflictException('Airline was assigned to another moderator or is no longer active.');
  }

  async setAirlineStatus(airlineId: string, status: AirlineStatus) {
    const airline = await this.airlines.findById(airlineId).exec();
    if (!airline) throw new NotFoundException('Airline not found.');
    const changed = airline.status !== status;
    if (changed) { airline.status = status; await airline.save(); }
    return { changed, moderatorUserId: airline.moderatorUserId, status: airline.status };
  }

  async findActiveByIds(ids: string[]) {
    return this.airlines.find({ _id: { $in: ids }, status: AirlineStatus.ACTIVE }).lean().exec();
  }

  listActive() {
    return this.airlines.find({ status: AirlineStatus.ACTIVE }).lean().exec();
  }

  findById(id: string) {
    return this.airlines.findById(id).lean().exec();
  }

  toPublic(airline: HydratedDocument<Airline>) {
    return {
      id: airline._id.toString(),
      name: airline.name,
      code: airline.code,
      logoUrl: airline.logoUrl,
      status: airline.status,
      extraBagPrice: airline.extraBagPrice,
      maxExtraBags: airline.maxExtraBags,
      cancellationTiers: airline.cancellationTiers,
    };
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error &&
      (error as { code?: unknown }).code === 11000;
  }
}
