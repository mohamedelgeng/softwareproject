import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FxRateCache } from './schemas/fx-rate-cache.schema';

type DailyRates = { rateDate: string; rates: Record<string, number> };

@Injectable()
export class ExchangeRatesService {
  private dailyFetch?: Promise<DailyRates>;

  constructor(
    @InjectModel(FxRateCache.name) private readonly cache: Model<FxRateCache>,
    private readonly config: ConfigService,
  ) {}

  async dailyRates(): Promise<DailyRates> {
    const today = new Date().toISOString().slice(0, 10);
    const sameDay = await this.cache.findOne({ baseCurrency: 'USD', fetchedOn: today }).lean().exec();
    if (sameDay) return this.result(sameDay);

    // Coalesce simultaneous requests in this backend process into one provider call.
    if (!this.dailyFetch) {
      this.dailyFetch = this.fetchRates(today).finally(() => { this.dailyFetch = undefined; });
    }
    return this.dailyFetch;
  }

  async convert(amount: number, from: string, to: string) {
    const source = from.toUpperCase();
    const target = to.toUpperCase();
    if (source === target) return { amount, rateDate: new Date().toISOString().slice(0, 10) };
    const current = await this.dailyRates();
    const sourceRate = current.rates[source];
    const targetRate = current.rates[target];
    if (!sourceRate || !targetRate) {
      throw new ServiceUnavailableException(`Exchange rate for ${source} or ${target} is unavailable.`);
    }
    return {
      amount: Math.round((amount / sourceRate * targetRate) * 100) / 100,
      rateDate: current.rateDate,
    };
  }

  private async fetchRates(today: string): Promise<DailyRates> {
    try {
      const rawBase = this.config.get<string>('FXRATES_API_BASE_URL')?.trim();
      // FXRatesAPI (description §6.5). {base} and {key} are filled in from the code and FXRATES_API_KEY.
      const template = rawBase || 'https://api.fxratesapi.com/latest?base={base}&api_key={key}';
      const apiKey = this.config.get<string>('FXRATES_API_KEY')?.trim() || '';
      const url = template.replaceAll('{base}', 'USD').replaceAll('{key}', encodeURIComponent(apiKey));
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Rate service request failed.');

      const payload = await response.json() as {
        rates?: Record<string, unknown>;
        conversion_rates?: Record<string, unknown>;
        time_last_update_utc?: string;
        date?: string;
      };
      const rates = payload.rates ?? payload.conversion_rates;
      if (!rates || typeof rates !== 'object' || !Number.isFinite(Number(rates.USD))) {
        throw new Error('Rate service returned invalid rate data.');
      }

      // Providers send a full timestamp (FXRatesAPI: "2026-12-06T16:04:00.000Z"); only the date is shown (ITN-18).
      const stamp = payload.time_last_update_utc ?? payload.date;
      const parsed = stamp ? new Date(stamp) : null;
      const sourceDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : today;
      const normalized: Record<string, number> = {};
      for (const [code, value] of Object.entries(rates)) {
        const rate = Number(value);
        if (/^[A-Z]{3}$/.test(code) && Number.isFinite(rate) && rate > 0) normalized[code] = rate;
      }
      normalized.USD = 1;

      const doc = await this.cache.findOneAndUpdate(
        { baseCurrency: 'USD' },
        { $set: { rateDate: sourceDate, fetchedOn: today, rates: normalized } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      ).lean().exec();
      return this.result(doc!);
    } catch {
      const fallback = await this.cache.findOne({ baseCurrency: 'USD' }).sort({ rateDate: -1 }).lean().exec();
      if (!fallback) throw new ServiceUnavailableException('Exchange rates are unavailable and no cached rates exist yet.');
      await this.cache.updateOne({ _id: fallback._id }, { $set: { fetchedOn: today } }).exec();
      return this.result({ ...fallback, fetchedOn: today });
    }
  }

  private result(doc: any): DailyRates {
    const rates: Record<string, number> = {};
    for (const [key, value] of Object.entries(doc.rates ?? {})) rates[key] = Number(value);
    // Older cache entries may hold a full timestamp; return the date only.
    return { rateDate: String(doc.rateDate ?? '').slice(0, 10), rates };
  }
}
