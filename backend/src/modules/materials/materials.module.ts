import { Module } from '@nestjs/common';
import { MaterialsController } from './materials.controller';
import { MaterialsService } from './materials.service';
import { MaterialsStorageService } from './materials-storage.service';
import { MaterialsAiSyncService } from './materials-ai-sync.service';

@Module({
  controllers: [MaterialsController],
  providers: [MaterialsService, MaterialsStorageService, MaterialsAiSyncService],
  exports: [MaterialsService, MaterialsStorageService, MaterialsAiSyncService],
})
export class MaterialsModule {}
