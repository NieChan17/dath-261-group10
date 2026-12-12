import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { MaterialsController } from './materials.controller';
import { MaterialsService } from './materials.service';

@Module({
  controllers: [AiController, MaterialsController],
  providers: [AiService, MaterialsService],
})
export class AiModule {}
