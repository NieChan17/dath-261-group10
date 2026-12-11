import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ResolveReportDto {
  @ApiProperty({
    description: 'Trạng thái xử lý',
    enum: ['resolved', 'dismissed', 'investigating'],
    example: 'resolved',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['resolved', 'dismissed', 'investigating'])
  status: 'resolved' | 'dismissed' | 'investigating';

  @ApiPropertyOptional({
    description: 'Biện pháp chế tài áp dụng lên đối tượng vi phạm',
    enum: ['none', 'content_hidden', 'content_deleted', 'user_warned', 'dismissed'],
    example: 'content_hidden',
    default: 'none',
  })
  @IsOptional()
  @IsString()
  @IsIn(['none', 'content_hidden', 'content_deleted', 'user_warned', 'dismissed'])
  actionTaken?: 'none' | 'content_hidden' | 'content_deleted' | 'user_warned' | 'dismissed' = 'none';

  @ApiPropertyOptional({
    description: 'Ghi chú kết luận hoặc phản hồi cho người báo cáo',
    example: 'Đã xác minh bình luận vi phạm quy chuẩn cộng đồng và ẩn khỏi diễn đàn.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  resolutionNote?: string;
}
