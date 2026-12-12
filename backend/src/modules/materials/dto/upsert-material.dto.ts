import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const ALLOWED_MATERIAL_TYPES = [
  'slides',
  'slide',
  'notes',
  'text',
  'transcript',
  'video',
  'file',
] as const;

export type MaterialKind = (typeof ALLOWED_MATERIAL_TYPES)[number];

export class UpsertMaterialDto {
  @ApiPropertyOptional({
    enum: ALLOWED_MATERIAL_TYPES,
    example: 'slides',
    description: 'Loại học liệu (slides, notes, transcript, video, text, file)',
  })
  @IsOptional()
  @IsString()
  @IsIn(ALLOWED_MATERIAL_TYPES)
  type?: MaterialKind;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/courses/co5263/lecture-1.pdf',
    description: 'URL học liệu ngoài (nếu không upload file trực tiếp)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  fileUrl?: string;

  @ApiPropertyOptional({
    example: 'Nội dung ghi chú hoặc transcript bài giảng...',
    description: 'Nội dung văn bản / transcript của bài học',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200000)
  transcript?: string;

  @ApiPropertyOptional({
    example: 900,
    description: 'Thời lượng học liệu tính bằng giây',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === null || value === '' ? undefined : Number(value),
  )
  @IsInt()
  @Min(0)
  durationSeconds?: number;
}
