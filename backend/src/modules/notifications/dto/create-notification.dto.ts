import { IsNotEmpty, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateNotificationDto {
  @ApiProperty({ description: 'ID người nhận thông báo' })
  @IsUUID()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({
    description: 'Loại thông báo',
    example: 'new_comment',
    enum: [
      'new_comment',
      'thread_reply',
      'grade_posted',
      'assignment_due',
      'report_resolved',
      'course_announcement',
      'system',
    ],
  })
  @IsString()
  @IsNotEmpty()
  type: string;

  @ApiProperty({ description: 'Tiêu đề thông báo', example: 'Bình luận mới trong thảo luận' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({
    description: 'Nội dung chi tiết thông báo',
    example: 'Giảng viên đã phản hồi câu hỏi của bạn trong Bài học 1.2',
  })
  @IsString()
  @IsNotEmpty()
  message: string;

  @ApiPropertyOptional({
    description: 'Dữ liệu ngữ cảnh đi kèm (URL, IDs...)',
    example: { lessonId: 'uuid', threadId: 'uuid', commentId: 'uuid' },
  })
  @IsObject()
  @IsOptional()
  data?: Record<string, any>;
}
