import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User } from '../accounts/schemas/user.schema';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { Itinerary, ItineraryDay, ItineraryVisibility } from './schemas/itinerary.schema';
import { ExchangeRatesService } from '../reference-data/exchange-rates.service';
import { HotelsService } from '../hotels/hotels.service';
import { FlightsService } from '../flights/flights.service';
import { normalizeCityCode } from '../reference-data/city-code';

@Injectable()
export class ItinerariesService {
  constructor(@InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>, @InjectModel(User.name) private readonly users: Model<User>, private readonly reference: ReferenceDataService,private readonly rates:ExchangeRatesService,private readonly hotels:HotelsService,private readonly flights:FlightsService) {}

  async create(userId: string, input: { title: string; countryCodes: string[]; startDate: string }) {
    const title = input.title?.trim();
    if (!title || title.length > 100) throw new BadRequestException('Title is required and must be at most 100 characters.');
    if (!Array.isArray(input.countryCodes) || input.countryCodes.length === 0) throw new BadRequestException('Choose at least one country.');
    const codes = [...new Set(input.countryCodes.map(c => c.toUpperCase()))];
    const known = new Set((await this.reference.listCountries()).map(c => c.code));
    if (codes.some(c => !known.has(c))) throw new BadRequestException('Choose countries from the supported country list.');
    const startDate = this.parseDate(input.startDate);
    return this.itineraries.create({ ownerId: new Types.ObjectId(userId), title, countryCodes: codes, startDate, visibility: ItineraryVisibility.PRIVATE, days: [] });
  }

  async mine(userId: string,page=1,limit=10) { const filter={ownerId:new Types.ObjectId(userId)};const [items,totalItems]=await Promise.all([this.itineraries.find(filter).sort({updatedAt:-1}).skip((page-1)*limit).limit(limit).lean().exec(),this.itineraries.countDocuments(filter)]);return{items:items.map((item:any)=>this.present(item)),page,limit,totalItems,totalPages:Math.ceil(totalItems/limit)}; }
  async getMine(userId: string, id: string) { const doc=await this.owned(userId, id); return this.present(doc.toObject()); }
  async publicOne(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Public itinerary not found.');
    const doc: any = await this.itineraries.findOne({ _id: id, visibility: ItineraryVisibility.PUBLIC, hidden: false }).populate('ownerId', 'name createdAt status').lean().exec();
    if (!doc || doc.ownerId?.status === 'deactivated') throw new NotFoundException('Public itinerary not found.');
    return { ...this.present(doc), author: doc.ownerId };
  }
  async publicByAuthor(ownerId:string,page=1,limit=10){const filter={ownerId:new Types.ObjectId(ownerId),visibility:ItineraryVisibility.PUBLIC,hidden:false};const [rows,totalItems]=await Promise.all([this.itineraries.find(filter).populate('ownerId','name createdAt status').sort({updatedAt:-1}).skip((page-1)*limit).limit(limit).lean().exec(),this.itineraries.countDocuments(filter)]);const items=rows.filter((d:any)=>d.ownerId?.status!=='deactivated').map((d:any)=>({...this.present(d),author:d.ownerId}));return{items,page,limit,totalItems,totalPages:Math.ceil(totalItems/limit)};}
  async update(userId: string, id: string, patch: { title?: string; countryCodes?: string[]; startDate?: string; visibility?: ItineraryVisibility }) {
    const doc = await this.owned(userId, id);
    if (patch.title !== undefined) { const title = patch.title.trim(); if (!title || title.length > 100) throw new BadRequestException('Title is required and must be at most 100 characters.'); doc.title = title; }
    if (patch.countryCodes !== undefined) {
      if (!patch.countryCodes.length) throw new BadRequestException('Choose at least one country.');
      const codes = [...new Set(patch.countryCodes.map(c => c.toUpperCase()))];
      const known = new Set((await this.reference.listCountries()).map(c => c.code));
      if (codes.some(c => !known.has(c))) throw new BadRequestException('Choose countries from the supported country list.'); doc.countryCodes = codes;
    }
    if (patch.startDate !== undefined) doc.startDate = this.parseDate(patch.startDate);
    if (patch.visibility !== undefined) doc.visibility = patch.visibility;
    await doc.save(); return doc.toObject();
  }
  async remove(userId: string, id: string) { await this.owned(userId, id).then(d => d.deleteOne()); return { deleted: true }; }

  async addDay(userId: string, id: string, input: { cityCode: string; notes?: string }) {
    const doc = await this.owned(userId, id); if (doc.days.length >= 60) throw new BadRequestException('An itinerary can have at most 60 days.');
    const cityCode = normalizeCityCode(input.cityCode); if (!await this.reference.findCityByCode(cityCode)) throw new BadRequestException('Choose a city from the supported city list.');
    doc.days.push({ dayNumber: doc.days.length + 1, cityCode, notes: input.notes?.trim() ?? '', activities: [], budgets: [], transports: [] } as unknown as ItineraryDay);
    await doc.save(); return doc.days[doc.days.length - 1];
  }
  async updateDay(userId: string, id: string, dayId: string, patch: { cityCode?: string; notes?: string }) {
    const doc = await this.owned(userId, id); const day = (doc.days as any).id(dayId); if (!day) throw new NotFoundException('Itinerary day not found.');
    if (patch.cityCode !== undefined) { const code = normalizeCityCode(patch.cityCode); if (!await this.reference.findCityByCode(code)) throw new BadRequestException('Choose a city from the supported city list.'); day.cityCode = code; }
    if (patch.notes !== undefined) day.notes = patch.notes.trim(); await doc.save(); return day;
  }
  async deleteDay(userId: string, id: string, dayId: string) {
    const doc = await this.owned(userId, id); const idx = doc.days.findIndex((d:any) => String(d._id) === dayId); if (idx < 0) throw new NotFoundException('Itinerary day not found.');
    doc.days.splice(idx, 1); doc.days.forEach((d, i) => d.dayNumber = i + 1); await doc.save(); return doc.toObject();
  }
  async moveDay(userId: string, id: string, dayId: string, position: number) {
    const doc = await this.owned(userId, id); const idx = doc.days.findIndex((d:any) => String(d._id) === dayId); if (idx < 0) throw new NotFoundException('Itinerary day not found.');
    if (!Number.isInteger(position) || position < 1 || position > doc.days.length) throw new BadRequestException('Position must be within the itinerary day count.');
    const [day] = doc.days.splice(idx, 1); doc.days.splice(position - 1, 0, day); doc.days.forEach((d, i) => d.dayNumber = i + 1); await doc.save(); return doc.toObject();
  }
  async addItem(userId: string, id: string, dayId: string, type: 'activities'|'budgets'|'transports', item: Record<string, any>) {
    const doc = await this.owned(userId, id); const day = (doc.days as any).id(dayId); if (!day) throw new NotFoundException('Itinerary day not found.');
    if (type === 'activities') {
      if (!item.name?.trim()) throw new BadRequestException('Activity name is required.');
      if (item.cost != null && (!Number.isFinite(item.cost) || item.cost < 0)) throw new BadRequestException('Activity cost must be non-negative.');
      if(item.cost!=null)await this.assertCurrency(item.currency??'USD');
      (day.activities as any).push({ name: item.name.trim(), description: item.description?.trim() ?? '', time: item.time ?? null, cost: item.cost ?? null, currency: item.cost==null?null:(item.currency??'USD').toUpperCase(), images: item.images ?? [] });
    } else if (type === 'budgets') {
      if (!['food','accommodation','transport','activities'].includes(item.category) || !item.description?.trim() || !Number.isFinite(item.amount) || item.amount < 0 || !item.currency) throw new BadRequestException('Provide a category, description, non-negative amount and currency.');
      await this.assertCurrency(item.currency);
      (day.budgets as any).push({ category: item.category, description: item.description.trim(), amount: item.amount, currency: item.currency.toUpperCase() });
    } else {
      if (!item.mode?.trim() || !Number.isFinite(item.amount) || item.amount < 0 || !item.currency || !await this.reference.findCityByCode(item.fromCityCode) || !await this.reference.findCityByCode(item.toCityCode)) throw new BadRequestException('Provide a valid transport mode, city pair, amount and currency.');
      await this.assertCurrency(item.currency);
      (day.transports as any).push({ mode: item.mode.trim(), fromCityCode: normalizeCityCode(item.fromCityCode), toCityCode: normalizeCityCode(item.toCityCode), amount: item.amount, currency: item.currency.toUpperCase() });
    }
    await doc.save(); return doc.toObject();
  }
  async editItem(userId: string, id: string, dayId: string, type: 'activities'|'budgets'|'transports', itemId: string, patch: Record<string, any>) {
    const doc = await this.owned(userId, id); const day = (doc.days as any).id(dayId); if (!day) throw new NotFoundException('Itinerary day not found.'); const sub = (day as any)[type]; const item = sub.id(itemId); if (!item) throw new NotFoundException('Itinerary item not found.');
    // null clears an activity's currency together with its cost (ITN-10); other values must be supported currencies.
    if(patch.currency!=null)await this.assertCurrency(patch.currency);
    // Only an activity's time, cost and currency are optional; null for any other field is not a valid edit.
    const nullable=type==='activities'?['time','cost','currency']:[];
    const nulled=Object.keys(patch).filter(key=>patch[key]===null&&!nullable.includes(key));
    if(nulled.length)throw new BadRequestException(`${nulled.join(', ')} cannot be empty.`);
    if(type==='activities'&&patch.name!==undefined&&!patch.name.trim())throw new BadRequestException('Activity name cannot be empty.');
    if(type==='budgets'&&patch.category!==undefined&&!['food','accommodation','transport','activities'].includes(patch.category))throw new BadRequestException('Choose a valid budget category.');
    if(type==='transports'){if(patch.mode!==undefined&&!patch.mode.trim())throw new BadRequestException('Transport mode cannot be empty.');for(const key of ['fromCityCode','toCityCode'])if(patch[key]!==undefined&&!await this.reference.findCityByCode(patch[key]))throw new BadRequestException('Choose supported cities for the transport entry.');}
    for (const key of Object.keys(patch)) if (patch[key] !== undefined && key !== '_id') item[key] = typeof patch[key] === 'string' && ['name','description','mode'].includes(key) ? patch[key].trim() : typeof patch[key] === 'string' && ['currency'].includes(key) ? patch[key].toUpperCase() : patch[key];
    if (item.amount !== undefined && item.amount < 0 || item.cost !== undefined && item.cost !== null && item.cost < 0) throw new BadRequestException('Amounts must be non-negative.');
    // An activity's currency exists only with a cost: cleared with it, USD when a cost is added without one.
    if (type === 'activities') { if (item.cost == null) item.currency = null; else if (!item.currency) item.currency = 'USD'; }
    await doc.save(); return doc.toObject();
  }
  async deleteItem(userId: string, id: string, dayId: string, type: 'activities'|'budgets'|'transports', itemId: string) {
    const doc = await this.owned(userId, id); const day = (doc.days as any).id(dayId); if (!day) throw new NotFoundException('Itinerary day not found.'); const sub = (day as any)[type]; if (!sub.id(itemId)) throw new NotFoundException('Itinerary item not found.'); sub.id(itemId).deleteOne(); await doc.save(); return doc.toObject();
  }
  async search(q: { keyword?: string; minDays?: number; maxDays?: number; countryCode?: string; cityCode?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1, limit = q.limit ?? 10; const query: any = { visibility: ItineraryVisibility.PUBLIC, hidden: false, days: { $exists: true } };
    if (q.countryCode) query.countryCodes = q.countryCode.toUpperCase(); if (q.cityCode) query['days.cityCode'] = normalizeCityCode(q.cityCode);
    if (q.keyword?.trim()) {
      const regex = new RegExp(q.keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      // Match city and country names too (e.g. "New York" -> new_york, "Egypt" -> EG), not only stored codes.
      const [cityCodes, countryCodes] = await Promise.all([
        this.reference.cityCodesMatchingName(q.keyword),
        this.reference.listCountries().then((countries) => countries.filter((c) => regex.test(c.name)).map((c) => c.code)),
      ]);
      query.$or = [{ title: regex }, { countryCodes: regex }, { 'days.cityCode': regex }, { countryCodes: { $in: countryCodes } }, { 'days.cityCode': { $in: cityCodes } }];
    }
    const docs = await this.itineraries.find(query).populate('ownerId', 'name createdAt status').sort({ updatedAt: -1 }).lean().exec();
    const items = docs.filter((d:any) => d.ownerId?.status !== 'deactivated' && (q.minDays === undefined || d.days.length >= q.minDays) && (q.maxDays === undefined || d.days.length <= q.maxDays)).map((d:any) => ({ ...this.present(d), author: d.ownerId }));
    return { items: items.slice((page-1)*limit,page*limit), page, limit, totalItems: items.length, totalPages: Math.ceil(items.length/limit) };
  }
  async clone(userId: string, id: string) {
    const source = await this.itineraries.findOne({ _id: id, visibility: ItineraryVisibility.PUBLIC, hidden: false }).populate('ownerId', 'name status').lean().exec(); if (!source || (source.ownerId as any)?.status === 'deactivated') throw new NotFoundException('Public itinerary not found.');
    const { _id, createdAt, updatedAt, __v, ...copy } = source as any;
    copy.days=(copy.days??[]).map((day:any)=>{day._id=new Types.ObjectId();for(const group of ['activities','budgets','transports'])day[group]=(day[group]??[]).map((entry:any)=>({...entry,_id:new Types.ObjectId()}));return day;});
    return this.itineraries.create({ ...copy, _id: new Types.ObjectId(), ownerId: new Types.ObjectId(userId), visibility: ItineraryVisibility.PRIVATE, clonedFrom: new Types.ObjectId(id), creditedAuthorName: (source.ownerId as any)?.name ?? null });
  }
  async budgetSummary(userId:string,id:string){const doc=await this.owned(userId,id);const user=await this.users.findById(userId).select('preferredCurrency').lean();if(!user)throw new NotFoundException('Account not found.');const target=user.preferredCurrency||'USD';const records:any[]=[];for(const day of doc.days as any[]){for(const entry of day.budgets??[])records.push({day:day.dayNumber,category:entry.category,amount:entry.amount,currency:entry.currency});for(const activity of day.activities??[])if(activity.cost!=null)records.push({day:day.dayNumber,category:'activities',amount:activity.cost,currency:activity.currency??target});for(const transport of day.transports??[])records.push({day:day.dayNumber,category:'transport',amount:transport.amount,currency:transport.currency});}const byCategory:Record<string,number>={food:0,accommodation:0,transport:0,activities:0};const byDay:Record<string,number>={};let total=0;let rateDate=new Date().toISOString().slice(0,10);for(const entry of records){const converted=await this.rates.convert(entry.amount,entry.currency,target);rateDate=converted.rateDate;byCategory[entry.category]=(byCategory[entry.category]??0)+converted.amount;byDay[String(entry.day)]=(byDay[String(entry.day)]??0)+converted.amount;total+=converted.amount;}return{itineraryId:id,currency:target,rateDate,total:Math.round(total*100)/100,byCategory:Object.fromEntries(Object.entries(byCategory).map(([k,v])=>[k,Math.round(v*100)/100])),byDay:Object.fromEntries(Object.entries(byDay).map(([k,v])=>[k,Math.round(v*100)/100]))};}
  async hotelsForCityGroup(userId:string,id:string,groupNumber:number,guests:number,rooms:number){const doc=await this.owned(userId,id);const data=this.present(doc.toObject());const group=data.cityGroups[groupNumber-1];if(!group)throw new NotFoundException('Itinerary city group not found.');return this.hotels.search({cityCode:group.cityCode,checkIn:group.startDate,checkOut:this.dayDate(doc.startDate,doc.days.findIndex((d:any)=>String(d._id)===String(group.days[group.days.length-1]._id))+1),guests,rooms,page:1,limit:10,sort:'price'} as any);}
  async flightsForItinerary(userId:string,id:string,originAirportCode:string,roundTrip:boolean){const doc=await this.owned(userId,id);if(!doc.days.length)throw new BadRequestException('Add itinerary days before searching for flights.');const firstDay=doc.days[0];const airports=await this.reference.listAirports({cityCode:firstDay.cityCode});if(!airports.length)throw new NotFoundException('No supported airport is listed for the first itinerary city.');const outboundDate=this.dayDate(doc.startDate,0);const lastDate=this.dayDate(doc.startDate,doc.days.length-1);const results=await Promise.all(airports.map(airport=>this.flights.search({departureAirportCode:originAirportCode.toUpperCase(),arrivalAirportCode:airport.iataCode,departureDate:outboundDate,returnDate:roundTrip?lastDate:undefined,passengers:1,page:1,limit:10} as any)));return{originAirportCode:originAirportCode.toUpperCase(),destinationCityCode:firstDay.cityCode,outboundDate,returnDate:roundTrip?lastDate:null,results};}
  private async owned(userId: string, id: string) { if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found.'); const doc = await this.itineraries.findById(id); if (!doc) throw new NotFoundException('Itinerary not found.'); if (String(doc.ownerId) !== userId) throw new ForbiddenException('You can only change your own itinerary.'); return doc; }
  private async assertCurrency(value:string){const code=value.toUpperCase();if(!(await this.reference.listCurrencies()).some(currency=>currency.code===code))throw new BadRequestException('Choose a supported currency.');}
  private parseDate(value: string) { const date = new Date(`${value}T00:00:00Z`); if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== value) throw new BadRequestException('Use a valid date in YYYY-MM-DD format.'); return date; }
  private dayDate(start: Date, index: number) { const d = new Date(start); d.setUTCDate(d.getUTCDate()+index); return d.toISOString().slice(0,10); }
  private dayTotals(day: any) { const totals:Record<string,number>={};const entries=[...(day.budgets??[]),...(day.activities??[]).filter((a:any)=>a.cost!=null).map((a:any)=>({amount:a.cost,currency:a.currency??'USD'})),...(day.transports??[])];for(const entry of entries){const currency=String(entry.currency??'USD').toUpperCase();totals[currency]=(totals[currency]??0)+(entry.amount??0);}return Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,Math.round(v*100)/100])); }
  private present(doc:any){const days=(doc.days??[]).map((day:any,index:number)=>({...day,date:this.dayDate(doc.startDate,index),budgetSubtotalByCurrency:this.dayTotals(day)}));const cityGroups:any[]=[];for(const day of days){const last=cityGroups[cityGroups.length-1];if(last&&last.cityCode===day.cityCode){last.days.push(day);last.dayCount++;last.endDate=day.date;for(const [code,amount]of Object.entries(day.budgetSubtotalByCurrency))last.budgetSubtotalByCurrency[code]=(last.budgetSubtotalByCurrency[code]??0)+(amount as number);}else cityGroups.push({cityCode:day.cityCode,dayCount:1,startDate:day.date,endDate:day.date,budgetSubtotalByCurrency:{...day.budgetSubtotalByCurrency},days:[day]});}return{...doc,days,cityGroups};}
}
