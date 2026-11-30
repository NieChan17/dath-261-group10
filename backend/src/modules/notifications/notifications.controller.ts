import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { NotificationsService } from './notifications.service';
import { QueryNotificationDto } from './dto/query-notification.dto';

@ApiTags('Notifications (Thông báo học tập & hệ thống)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách thông báo của người dùng hiện tại' })
  @ApiResponse({ status: 200, description: 'Danh sách thông báo kèm số lượng chưa đọc' })
  async findMine(
    @CurrentUser() user: CurrentUserPayload,
    @Query() query: QueryNotificationDto,
  ) {
    return this.notificationsService.findUserNotifications(user.userId, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Lấy nhanh số lượng thông báo chưa đọc (hiển thị trên badge navbar)' })
  @ApiResponse({ status: 200, description: 'Số lượng thông báo chưa đọc' })
  async getUnreadCount(@CurrentUser() user: CurrentUserPayload) {
    return this.notificationsService.getUnreadCount(user.userId);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Đánh dấu toàn bộ thông báo là đã đọc' })
  @ApiResponse({ status: 200, description: 'Đã đánh dấu toàn bộ là đã đọc' })
  async markAllAsRead(@CurrentUser() user: CurrentUserPayload) {
    return this.notificationsService.markAllAsRead(user.userId);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Đánh dấu một thông báo cụ thể là đã đọc' })
  @ApiResponse({ status: 200, description: 'Đã đánh dấu thông báo là đã đọc' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy thông báo' })
  async markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.notificationsService.markAsRead(id, user.userId);
  }

  @Delete('read')
  @ApiOperation({ summary: 'Xóa toàn bộ các thông báo đã đọc' })
  @ApiResponse({ status: 200, description: 'Đã xóa toàn bộ thông báo đã đọc' })
  async clearAllRead(@CurrentUser() user: CurrentUserPayload) {
    return this.notificationsService.clearAllRead(user.userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa một thông báo' })
  @ApiResponse({ status: 200, description: 'Xóa thông báo thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy thông báo' })
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.notificationsService.delete(id, user.userId);
  }
}
