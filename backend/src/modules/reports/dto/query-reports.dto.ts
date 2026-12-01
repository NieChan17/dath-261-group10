import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class QueryReportsDto {
  @ApiPropertyOptional({ description: 'Trang hiện tại (mặc định: 1)', default: 1 })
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

  @ApiPropertyOptional({
    description: 'Lọc theo trạng thái báo cáo',
    enum: ['pending', 'investigating', 'resolved', 'dismissed'],
  })
  @IsOptional()
  @IsIn(['pending', 'investigating', 'resolved', 'dismissed'])
  status?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo loại đối tượng',
    enum: ['thread', 'comment', 'user'],
  })
  @IsOptional()
  @IsIn(['thread', 'comment', 'user'])
  targetType?: string;
}
