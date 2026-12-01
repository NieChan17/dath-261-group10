import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReportDto {
  @ApiProperty({
    description: 'Đối tượng bị báo cáo vi phạm',
    enum: ['thread', 'comment', 'user'],
    example: 'comment',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['thread', 'comment', 'user'])
  targetType: 'thread' | 'comment' | 'user';

  @ApiProperty({
    description: 'ID của đối tượng bị báo cáo (threadId, commentId hoặc userId)',
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  })
  @IsUUID()
  @IsNotEmpty()
  targetId: string;

  @ApiProperty({
    description: 'Lý do báo cáo vi phạm',
    enum: ['spam', 'harassment', 'hate_speech', 'inappropriate_content', 'plagiarism', 'other'],
    example: 'harassment',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['spam', 'harassment', 'hate_speech', 'inappropriate_content', 'plagiarism', 'other'])
  reason: string;

  @ApiPropertyOptional({
    description: 'Mô tả chi tiết bằng chứng hoặc lý do cụ thể',
    example: 'Bình luận này chứa ngôn từ xúc phạm các thành viên khác...',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}
