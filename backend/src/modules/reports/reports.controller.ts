import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/roles.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ReportsService } from './reports.service';
import { CreateReportDto } from './dto/create-report.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { QueryReportsDto } from './dto/query-reports.dto';

@ApiTags('Report Abuse (Báo cáo vi phạm & Kiểm duyệt nội dung)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @ApiOperation({ summary: 'Gửi báo cáo vi phạm đối với chủ đề, bình luận hoặc người dùng' })
  @ApiResponse({ status: 201, description: 'Gửi báo cáo vi phạm thành công' })
  @ApiResponse({ status: 404, description: 'Đối tượng cần báo cáo không tồn tại' })
  @ApiResponse({ status: 409, description: 'Bạn đã báo cáo đối tượng này trước đó' })
  async createReport(
    @Body() dto: CreateReportDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.reportsService.createReport(dto, user);
  }

  @Get('my')
  @ApiOperation({ summary: 'Xem danh sách các báo cáo vi phạm do chính người dùng gửi' })
  @ApiResponse({ status: 200, description: 'Danh sách báo cáo của cá nhân' })
  async findMyReports(
    @CurrentUser() user: CurrentUserPayload,
    @Query() query: QueryReportsDto,
  ) {
    return this.reportsService.findMyReports(user, query);
  }

  @Get()
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @ApiOperation({ summary: 'Lấy toàn bộ danh sách báo cáo vi phạm (Dành cho Giảng viên & Admin)' })
  @ApiResponse({ status: 200, description: 'Danh sách báo cáo kèm thông tin xem trước' })
  async findAllReports(
    @Query() query: QueryReportsDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.reportsService.findAllReports(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết một báo cáo vi phạm' })
  @ApiResponse({ status: 200, description: 'Chi tiết báo cáo vi phạm' })
  @ApiResponse({ status: 403, description: 'Không có quyền xem báo cáo' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy báo cáo' })
  async getReportDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.reportsService.getReportDetail(id, user);
  }

  @Patch(':id/resolve')
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @ApiOperation({ summary: 'Xử lý báo cáo vi phạm: ẩn/xóa nội dung, bác bỏ, cảnh cáo (Admin, Giảng viên)' })
  @ApiResponse({ status: 200, description: 'Xử lý báo cáo thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy báo cáo' })
  async resolveReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveReportDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.reportsService.resolveReport(id, dto, user);
  }
}
