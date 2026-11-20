import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsMongoId, IsNumber, IsOptional, IsString, Length, Matches, Max, Min, ValidateNested } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CabinCategory } from '../../flights/schemas/flight.schema';

class PassengerDto {
  @ApiProperty() @IsString() @Length(1, 120) fullName!: string;
  @ApiProperty({ example: '1995-04-30' }) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) dateOfBirth!: string;
  @ApiProperty() @IsString() @Length(3, 40) identityNumber!: string;
  @ApiProperty({ required: false, default: 0 }) @Type(() => Number) @IsInt() @Min(0) @Max(10) extraBags = 0;
  @ApiProperty({ required: false, type: [Number], description: 'One weight in kg for each requested extra bag.' }) @IsArray() @ArrayMaxSize(10) @IsNumber({}, { each: true }) @Min(0, { each: true }) extraBagWeightsKg: number[] = [];
}

class FlightSegmentDto { @ApiProperty() @IsMongoId() flightId!:string; @ApiProperty({enum:CabinCategory}) @IsEnum(CabinCategory) cabinCategory!:CabinCategory; }

export class CreateFlightBookingDto {
  @ApiProperty({required:false,description:'Use flightId/cabinCategory for a one-way hold, or segments for a round-trip hold.'}) @IsOptional() @IsMongoId() flightId?: string;
  @ApiProperty({ enum: CabinCategory,required:false }) @IsOptional() @IsEnum(CabinCategory) cabinCategory?: CabinCategory;
  @ApiProperty({required:false,type:[FlightSegmentDto],minItems:2,maxItems:2}) @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(2) @ValidateNested({each:true}) @Type(()=>FlightSegmentDto) segments?:FlightSegmentDto[];
  @ApiProperty({ type: [PassengerDto] }) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => PassengerDto) passengers!: PassengerDto[];
  @ApiProperty() @IsBoolean() acceptPolicies!: boolean;
}
