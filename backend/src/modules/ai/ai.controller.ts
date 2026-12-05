import { Body, Controller, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Readable } from 'stream';
import { ReadableStream as NodeReadableStream } from 'stream/web';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AiService } from './ai.service';
import { AskDto } from './dto/ask.dto';

@ApiTags('AI Teaching Assistant (Trợ giảng AI)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('ask')
  @ApiOperation({ summary: 'Hỏi trợ giảng AI về học liệu của khóa học (Server-Sent Events)' })
  @ApiResponse({ status: 200, description: 'Luồng sự kiện token, citation, done từ AI service' })
  async ask(
    @Body() dto: AskDto,
    @CurrentUser() user: CurrentUserPayload,
    @Res() res: Response,
  ) {
    const stream = await this.aiService.ask(dto, user);
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    Readable.fromWeb(stream as NodeReadableStream<Uint8Array>).pipe(res);
  }
}
