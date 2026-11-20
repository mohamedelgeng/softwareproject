import { ApiProperty } from '@nestjs/swagger';
import { IsTrue } from '../../../common/validators/is-true.validator';
export class DeactivateAccountDto { @ApiProperty({example:true}) @IsTrue() confirm!:true; }
