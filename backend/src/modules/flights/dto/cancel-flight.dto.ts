import { ApiProperty } from '@nestjs/swagger';
import { IsTrue } from '../../../common/validators/is-true.validator';
export class CancelFlightDto { @ApiProperty({example:true,description:'Must be true to confirm flight cancellation.'}) @IsTrue() confirm!:true; }
