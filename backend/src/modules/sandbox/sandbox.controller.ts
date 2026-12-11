import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import {
  CurrentUser,
  CurrentUserPayload,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/roles.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { SandboxService } from './sandbox.service';
import { RunCodeDto } from './dto/run-code.dto';

@ApiTags('Code Sandbox — Isolated Docker Code Execution')
@Controller('sandbox')
export class SandboxController {
  constructor(private readonly sandboxService: SandboxService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Check whether Docker sandbox runner is available' })
  async getHealth() {
    return this.sandboxService.getHealth();
  }

  @Public()
  @Get('problems')
  @ApiOperation({ summary: 'List seeded coding sandbox problems' })
  @ApiResponse({ status: 200, description: 'Coding problem list' })
  async listProblems() {
    return this.sandboxService.listProblems();
  }

  @Public()
  @Get('problems/:idOrSlug')
  @ApiOperation({ summary: 'Get coding sandbox problem detail by UUID or slug' })
  @ApiResponse({ status: 200, description: 'Coding problem detail and test cases' })
  @ApiResponse({ status: 404, description: 'Problem not found' })
  async getProblem(@Param('idOrSlug') idOrSlug: string) {
    return this.sandboxService.getProblem(idOrSlug);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('run')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Execute code inside isolated Docker sandbox container' })
  @ApiResponse({ status: 200, description: 'Execution completed with test results' })
  @ApiResponse({ status: 503, description: 'Docker sandbox runner unavailable' })
  async runCode(@Body() dto: RunCodeDto) {
    return this.sandboxService.runCode(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.ADMIN)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('submit')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Run full test suite in Docker sandbox and record student submission' })
  @ApiResponse({ status: 201, description: 'Submission evaluated and saved' })
  @ApiResponse({ status: 503, description: 'Docker sandbox runner unavailable' })
  async submitCode(
    @Body() dto: RunCodeDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.sandboxService.submitCode(dto, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.ADMIN)
  @Get('problems/:idOrSlug/my-submissions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated student sandbox submission history for a problem' })
  @ApiResponse({ status: 200, description: 'Submission history list' })
  async getMySubmissions(
    @Param('idOrSlug') idOrSlug: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.sandboxService.getMySubmissions(idOrSlug, user);
  }
}
