import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/roles.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { MaterialsService } from './materials.service';

@ApiTags('Lessons & Materials')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @Post('lessons/:lessonId/materials')
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Tải học liệu lên bài học; file PDF được gửi sang trợ giảng AI để lập chỉ mục' })
  @ApiResponse({ status: 201, description: 'Đã lưu học liệu; ingest = queued | unavailable | skipped' })
  async upload(
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.materialsService.upload(lessonId, file, user);
  }

  @Get('materials/files/:filename')
  @ApiOperation({ summary: 'Xem file học liệu (giảng viên khóa học, quản trị viên hoặc học viên đã đăng ký)' })
  @ApiResponse({ status: 200, description: 'Nội dung file' })
  async download(
    @Param('filename') filename: string,
    @CurrentUser() user: CurrentUserPayload,
    @Res() res: Response,
  ) {
    const { filePath, mime } = await this.materialsService.resolveFile(filename, user);
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.sendFile(filePath);
  }
}
