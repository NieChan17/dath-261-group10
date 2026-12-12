import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/roles.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UpsertMaterialDto } from './dto/upsert-material.dto';
import { MaterialsService } from './materials.service';

const MAX_MATERIAL_BYTES = 50 * 1024 * 1024; // 50 MB (synced with Nginx & AI service)

@ApiTags('Lessons & Materials')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Post('lessons/:lessonId/materials')
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({ summary: 'Tải lên hoặc gắn học liệu mới cho bài học (tự động đồng bộ AI)' })
  @ApiResponse({ status: 201, description: 'Tải lên học liệu thành công' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_MATERIAL_BYTES },
    }),
  )
  async create(
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
    @Body() dto: UpsertMaterialDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.materialsService.createForLesson(lessonId, dto, file, user);
  }

  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Put('materials/:id')
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({ summary: 'Cập nhật hoặc thay thế tệp học liệu (tự động cập nhật AI)' })
  @ApiResponse({ status: 200, description: 'Cập nhật học liệu thành công' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_MATERIAL_BYTES },
    }),
  )
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertMaterialDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.materialsService.update(id, dto, file, user);
  }

  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Delete('materials/:id')
  @ApiOperation({ summary: 'Xóa học liệu và gỡ vector tương ứng khỏi AI service' })
  @ApiResponse({ status: 200, description: 'Đã xóa học liệu thành công' })
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.materialsService.delete(id, user);
  }

  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Post('materials/:id/sync-ai')
  @ApiOperation({ summary: 'Kích hoạt đồng bộ lại học liệu sang AI Grounded service' })
  @ApiResponse({ status: 201, description: 'Đã gửi yêu cầu đồng bộ AI' })
  async syncAi(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.materialsService.syncAi(id, user);
  }

  @Get('materials/:id/file')
  @ApiOperation({ summary: 'Xem/tải tệp học liệu (kiểm tra JWT + quyền đăng ký khóa học)' })
  @ApiResponse({ status: 200, description: 'Nội dung tệp học liệu' })
  @ApiResponse({ status: 403, description: 'Chưa đăng ký khóa học' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy tệp học liệu' })
  async streamFile(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
    @Res() res: Response,
  ) {
    const file = await this.materialsService.getStreamableFile(id, user);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (process.env.NODE_ENV !== 'production') {
      res.removeHeader('X-Frame-Options');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; frame-ancestors 'self' http://localhost:3000 http://127.0.0.1:3000",
      );
    }
    return res.sendFile(file.filePath);
  }
}
