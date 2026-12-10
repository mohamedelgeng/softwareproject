import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ReferenceDataQueryDto } from './dto/reference-data-query.dto';
import { ReferenceDataService } from './reference-data.service';

@ApiTags('reference-data')
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  @Get('countries')
  @ApiOperation({ summary: '[GEN-12] List supported countries' })
  @ApiOkResponse({ description: 'Read-only country reference data.' })
  async countries(@Query() query:ReferenceDataQueryDto) {
    return this.page(await this.referenceData.listCountries(),query.page,query.limit);
  }

  @Get('cities')
  @ApiOperation({ summary: '[GEN-12] List supported cities' })
  @ApiOkResponse({ description: 'Read-only city reference data.' })
  @ApiQuery({ name: 'countryCode', required: false, example: 'EG' })
  async cities(@Query() query: ReferenceDataQueryDto) {
    return this.page(await this.referenceData.listCities(query),query.page,query.limit);
  }

  @Get('currencies')
  @ApiOperation({ summary: '[GEN-12] List supported currencies' })
  @ApiOkResponse({ description: 'Read-only currency reference data.' })
  async currencies(@Query()query:ReferenceDataQueryDto) {
    return this.page(await this.referenceData.listCurrencies(),query.page,query.limit);
  }

  @Get('airports')
  @ApiOperation({ summary: '[FLT-02, GEN-12] List supported airports' })
  @ApiOkResponse({ description: 'Read-only airport data with city, country, and IANA time zone.' })
  @ApiQuery({ name: 'countryCode', required: false, example: 'EG' })
  @ApiQuery({ name: 'cityCode', required: false, example: 'new_york' })
  async airports(@Query() query: ReferenceDataQueryDto) {
    return this.page(await this.referenceData.listAirports(query),query.page,query.limit);
  }

  @Get('attractions')
  @ApiOperation({ summary: '[GEN-12] List reference attractions, optionally for one city or country' })
  @ApiOkResponse({ description: 'Read-only attraction data from the official reference dataset.' })
  @ApiQuery({ name: 'countryCode', required: false, example: 'EG' })
  @ApiQuery({ name: 'cityCode', required: false, example: 'cairo' })
  async attractions(@Query() query: ReferenceDataQueryDto) {
    return this.page(await this.referenceData.listAttractions(query),query.page,query.limit);
  }

  private page<T>(items:T[],page:number,limit:number){return{items:items.slice((page-1)*limit,page*limit),page,limit,totalItems:items.length,totalPages:Math.ceil(items.length/limit)};}
}
