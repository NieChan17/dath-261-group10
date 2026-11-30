import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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
import { DiscussionsService } from './discussions.service';
import { CreateThreadDto } from './dto/create-thread.dto';
import { UpdateThreadDto } from './dto/update-thread.dto';
import { QueryThreadsDto } from './dto/query-threads.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@ApiTags('Discussions & Q&A (Diễn đàn & Hỏi đáp theo bài học)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class DiscussionsController {
  constructor(private readonly discussionsService: DiscussionsService) {}

  // ---------------------------------------------------------------------------
  // 1. Quản lý Chủ đề Thảo luận (Threads)
  // ---------------------------------------------------------------------------
  @Post('lessons/:lessonId/threads')
  @ApiOperation({ summary: 'Tạo chủ đề thảo luận mới cho một bài học' })
  @ApiResponse({ status: 201, description: 'Tạo chủ đề thảo luận thành công' })
  async createThread(
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
    @Body() dto: CreateThreadDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.createThread(lessonId, dto, user);
  }

  @Get('lessons/:lessonId/threads')
  @ApiOperation({ summary: 'Lấy danh sách các chủ đề thảo luận của bài học (lọc, tìm kiếm, phân trang)' })
  @ApiResponse({ status: 200, description: 'Danh sách chủ đề thảo luận' })
  async getLessonThreads(
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
    @Query() query: QueryThreadsDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.getLessonThreads(lessonId, query, user);
  }

  @Get('threads/:id')
  @ApiOperation({ summary: 'Xem chi tiết chủ đề thảo luận và cây bình luận lồng nhau' })
  @ApiResponse({ status: 200, description: 'Chi tiết chủ đề thảo luận và toàn bộ phản hồi' })
  async getThreadDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.getThreadDetail(id, user);
  }

  @Put('threads/:id')
  @ApiOperation({ summary: 'Cập nhật tiêu đề hoặc nội dung chủ đề thảo luận (Chỉ tác giả)' })
  @ApiResponse({ status: 200, description: 'Cập nhật thành công' })
  async updateThread(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateThreadDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.updateThread(id, dto, user);
  }

  @Delete('threads/:id')
  @ApiOperation({ summary: 'Xóa chủ đề thảo luận (Tác giả, Giảng viên hoặc Admin)' })
  @ApiResponse({ status: 200, description: 'Xóa chủ đề thành công' })
  async deleteThread(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.deleteThread(id, user);
  }

  @Patch('threads/:id/pin')
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @ApiOperation({ summary: 'Ghim hoặc bỏ ghim chủ đề thảo luận lên đầu trang (Giảng viên, Admin)' })
  @ApiResponse({ status: 200, description: 'Thay đổi trạng thái ghim thành công' })
  async togglePin(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.togglePin(id, user);
  }

  @Patch('threads/:id/lock')
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @ApiOperation({ summary: 'Khóa hoặc mở khóa chủ đề thảo luận ngăn bình luận mới (Giảng viên, Admin)' })
  @ApiResponse({ status: 200, description: 'Thay đổi trạng thái khóa thành công' })
  async toggleLock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.toggleLock(id, user);
  }

  @Post('threads/:id/vote')
  @ApiOperation({ summary: 'Bình chọn (upvote) hoặc bỏ bình chọn cho chủ đề thảo luận' })
  @ApiResponse({ status: 200, description: 'Thực hiện bình chọn thành công' })
  async toggleThreadVote(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.toggleThreadVote(id, user);
  }

  // ---------------------------------------------------------------------------
  // 2. Bình luận & Phản hồi Lồng nhau (Comments)
  // ---------------------------------------------------------------------------
  @Post('threads/:id/comments')
  @ApiOperation({ summary: 'Gửi bình luận hoặc câu trả lời lồng nhau vào chủ đề' })
  @ApiResponse({ status: 201, description: 'Gửi bình luận thành công' })
  async createComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.createComment(id, dto, user);
  }

  @Put('comments/:id')
  @ApiOperation({ summary: 'Chỉnh sửa nội dung bình luận (Chỉ tác giả)' })
  @ApiResponse({ status: 200, description: 'Cập nhật bình luận thành công' })
  async updateComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCommentDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.updateComment(id, dto, user);
  }

  @Delete('comments/:id')
  @ApiOperation({ summary: 'Xóa bình luận (Tác giả, Giảng viên hoặc Admin)' })
  @ApiResponse({ status: 200, description: 'Xóa bình luận thành công' })
  async deleteComment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.deleteComment(id, user);
  }

  @Patch('comments/:id/endorse')
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @ApiOperation({ summary: 'Chứng thực câu trả lời chính xác từ giảng viên (Giảng viên, Admin)' })
  @ApiResponse({ status: 200, description: 'Thay đổi trạng thái chứng thực thành công' })
  async toggleEndorse(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.toggleEndorse(id, user);
  }

  @Post('comments/:id/vote')
  @ApiOperation({ summary: 'Thích (upvote) hoặc bỏ thích cho bình luận' })
  @ApiResponse({ status: 200, description: 'Thực hiện thích bình luận thành công' })
  async toggleCommentVote(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.discussionsService.toggleCommentVote(id, user);
  }
}
