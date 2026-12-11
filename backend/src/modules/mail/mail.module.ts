import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/** Email for every module (GEN-01-B). */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
