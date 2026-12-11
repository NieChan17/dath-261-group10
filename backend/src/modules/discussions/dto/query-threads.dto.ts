import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class QueryThreadsDto {
  @ApiPropertyOptional({ description: 'Số trang (mặc định: 1)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Số mục mỗi trang (mặc định: 15, tối đa 50)', default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 15;

  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm trong tiêu đề hoặc nội dung' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Sắp xếp theo: latest (mới nhất), top (nhiều upvotes nhất), unanswered (chưa có câu trả lời)',
    enum: ['latest', 'top', 'unanswered'],
    default: 'latest',
  })
  @IsOptional()
  @IsIn(['latest', 'top', 'unanswered'])
  sortBy?: 'latest' | 'top' | 'unanswered' = 'latest';
}
