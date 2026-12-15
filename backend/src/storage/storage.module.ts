import { Global, Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';
import { UploadThrottleService } from './upload-throttle.service';

@Global()
@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [StorageController],
  providers: [StorageService, UploadThrottleService],
  exports: [StorageService, UploadThrottleService],
})
export class StorageModule {}
