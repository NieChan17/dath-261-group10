import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { DatabaseService } from '../../database/database.service';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { RunCodeDto } from './dto/run-code.dto';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESULTS_MARKER = '__EDUPULSE_SANDBOX_JSON__:';

export interface SandboxTestCaseDefinition {
  id: number;
  name: string;
  shortName: string;
  seqLen?: string;
  inputDescription?: string;
  callExpr?: string;
  expected?: unknown;
}

export interface SandboxTestCaseResult {
  id: number;
  name: string;
  shortName: string;
  passed: boolean;
  seqLen: string;
  inputDescription: string;
  details: {
    expected: string;
    received: string;
    delta?: string;
    errorMsg?: string | null;
    timeMs: number;
  };
}

export interface DockerExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  executionTimeMs: number;
}

@Injectable()
export class SandboxService {
  private readonly logger = new Logger(SandboxService.name);

  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private getRunnerImage(): string {
    return (
      this.configService?.get<string>('SANDBOX_RUNNER_IMAGE') ||
      process.env.SANDBOX_RUNNER_IMAGE ||
      'edupulse-python-runner:latest'
    );
  }

  private getDefaultTimeoutMs(): number {
    const raw =
      Number(
        this.configService?.get<string>('SANDBOX_TIMEOUT_MS') ||
          process.env.SANDBOX_TIMEOUT_MS,
      ) || 5000;
    return Math.min(Math.max(raw, 500), 10000);
  }

  private async findProblemRow(idOrSlug: string) {
    const clean = idOrSlug.trim();
    const isUuid = UUID_RE.test(clean);
    const sql = isUuid
      ? 'SELECT * FROM code_problems WHERE id = $1'
      : 'SELECT * FROM code_problems WHERE slug = $1';

    const row = await this.db.queryOne<any>(sql, [clean]);
    if (!row) {
      throw new NotFoundException(`Coding problem '${idOrSlug}' not found`);
    }
    return row;
  }

  private parseJsonField<T>(value: unknown, fallback: T): T {
    if (value === null || value === undefined) return fallback;
    if (typeof value === 'string') {
      try {
        return JSON.parse(value) as T;
      } catch {
        return fallback;
      }
    }
    return value as T;
  }

  private mapProblemRow(row: any) {
    return {
      id: row.id,
      slug: row.slug,
      number: row.number_label,
      title: row.title,
      subtitle: row.subtitle,
      description: row.description,
      category: row.category,
      difficulty: row.difficulty,
      language: row.language,
      languageLabel: row.language_label,
      timeLimitMs: Number(row.time_limit_ms),
      memoryLimitMb: Number(row.memory_limit_mb),
      starterCode: row.starter_code,
      exampleSnippet: row.example_snippet,
      testCases: this.parseJsonField<SandboxTestCaseDefinition[]>(row.test_cases, []),
      isExecutableInSandbox: Boolean(row.is_executable_in_sandbox),
      courseId: row.course_id || null,
      orderIndex: Number(row.order_index || 1),
    };
  }

  async getHealth() {
    const runnerImage = this.getRunnerImage();
    try {
      const probe = await this.executeHostProcess(
        'docker',
        ['image', 'inspect', runnerImage, '--format', '{{.Id}}'],
        3000,
      );
      const available = probe.exitCode === 0 && !probe.timedOut;
      return {
        success: true,
        available,
        runnerImage,
        message: available
          ? 'Docker sandbox runner is ready'
          : probe.stderr.trim() || `Docker image '${runnerImage}' is not available`,
      };
    } catch (err: any) {
      return {
        success: true,
        available: false,
        runnerImage,
        message: err?.message || 'Docker daemon is unavailable',
      };
    }
  }

  async listProblems() {
    const rows = await this.db.query<any>(
      'SELECT * FROM code_problems ORDER BY order_index ASC, created_at ASC',
    );
    return {
      success: true,
      data: rows.map((row) => this.mapProblemRow(row)),
    };
  }

  async getProblem(idOrSlug: string) {
    const row = await this.findProblemRow(idOrSlug);
    return {
      success: true,
      data: this.mapProblemRow(row),
    };
  }

  /**
   * Execute untrusted Python code inside an isolated non-root Docker container
   * using the cgroup/network/filesystem flags defined in service/sandbox/docs.
   */
  async runCode(dto: RunCodeDto) {
    let problem: ReturnType<SandboxService['mapProblemRow']> | null = null;
    if (dto.problemId) {
      const row = await this.findProblemRow(dto.problemId);
      problem = this.mapProblemRow(row);
      if (!problem.isExecutableInSandbox) {
        throw new BadRequestException(
          `${problem.title} requires GPU CUDA/Triton runtime and cannot execute inside the CPU-only Python 3.11 container.`,
        );
      }
    }

    const runnableCases =
      problem?.testCases.filter((tc) => Boolean(tc.callExpr)) ?? [];

    const scriptContent =
      runnableCases.length > 0
        ? this.buildTestHarnessScript(dto.code, runnableCases)
        : dto.code;

    const timeoutMs = problem
      ? Math.min(Math.max(problem.timeLimitMs, 1000), 10000)
      : this.getDefaultTimeoutMs();
    const memoryMb = problem ? Math.min(Math.max(problem.memoryLimitMb, 64), 256) : 128;

    const execResult = await this.runPythonInContainer(
      scriptContent,
      timeoutMs,
      memoryMb,
      runnableCases.length === 0 ? dto.stdin : undefined,
    );

    const parsed = this.extractHarnessOutput(
      execResult.stdout,
      execResult.stderr,
      execResult.timedOut,
      execResult.exitCode,
      runnableCases,
    );

    const passedCount = parsed.testResults.filter((t) => t.passed).length;
    const totalCount = parsed.testResults.length;

    let status: 'passed' | 'failed' | 'runtime_error' | 'timeout' = 'passed';
    if (execResult.timedOut) {
      status = 'timeout';
    } else if (execResult.exitCode !== 0 && totalCount === 0) {
      status = 'runtime_error';
    } else if (totalCount > 0 && passedCount < totalCount) {
      status = 'failed';
    } else if (execResult.stderr.trim() && passedCount === 0 && totalCount > 0) {
      status = 'runtime_error';
    }

    return {
      success: true,
      data: {
        problemId: problem?.id ?? null,
        slug: problem?.slug ?? null,
        language: dto.language || 'python',
        status,
        passedCount,
        totalCount,
        executionTimeMs: execResult.executionTimeMs,
        stdout: parsed.cleanStdout,
        stderr: execResult.stderr,
        exitCode: execResult.exitCode,
        timedOut: execResult.timedOut,
        testResults: parsed.testResults,
      },
    };
  }

  async submitCode(dto: RunCodeDto, user: CurrentUserPayload) {
    if (!dto.problemId) {
      throw new BadRequestException('problemId is required when submitting a solution');
    }

    const execution = await this.runCode(dto);
    const resultData = execution.data;

    const saved = await this.db.queryOne<any>(
      `INSERT INTO code_submissions
         (problem_id, student_id, language, source_code, passed_count, total_count, status, execution_time_ms, stdout, stderr, test_results)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        resultData.problemId,
        user.userId,
        resultData.language,
        dto.code,
        resultData.passedCount,
        resultData.totalCount,
        resultData.status,
        resultData.executionTimeMs,
        resultData.stdout,
        resultData.stderr,
        JSON.stringify(resultData.testResults),
      ],
    );

    return {
      success: true,
      message: 'Code executed in isolated sandbox and recorded',
      data: {
        ...resultData,
        submission: saved ? this.mapSubmissionRow(saved) : null,
      },
    };
  }

  async getMySubmissions(idOrSlug: string, user: CurrentUserPayload) {
    const problem = await this.findProblemRow(idOrSlug);
    const rows = await this.db.query<any>(
      `SELECT id, problem_id, language, source_code, passed_count, total_count, status,
              execution_time_ms, stdout, stderr, test_results, submitted_at
       FROM code_submissions
       WHERE problem_id = $1 AND student_id = $2
       ORDER BY submitted_at DESC
       LIMIT 20`,
      [problem.id, user.userId],
    );

    return {
      success: true,
      data: rows.map((r) => this.mapSubmissionRow(r)),
    };
  }

  private mapSubmissionRow(row: any) {
    return {
      id: row.id,
      problemId: row.problem_id,
      language: row.language,
      sourceCode: row.source_code,
      passedCount: Number(row.passed_count),
      totalCount: Number(row.total_count),
      status: row.status,
      executionTimeMs: Number(row.execution_time_ms),
      stdout: row.stdout || '',
      stderr: row.stderr || '',
      testResults: this.parseJsonField<SandboxTestCaseResult[]>(row.test_results, []),
      submittedAt: row.submitted_at,
    };
  }

  private buildTestHarnessScript(
    userCode: string,
    testCases: SandboxTestCaseDefinition[],
  ): string {
    const codeB64 = Buffer.from(userCode, 'utf8').toString('base64');
    const testsB64 = Buffer.from(JSON.stringify(testCases), 'utf8').toString('base64');

    return [
      'import base64, contextlib, io, json, time',
      `USER_CODE = base64.b64decode("${codeB64}").decode("utf-8")`,
      `TESTS = json.loads(base64.b64decode("${testsB64}").decode("utf-8"))`,
      `MARKER = "${RESULTS_MARKER}"`,
      'ns = {}',
      'user_stdout = io.StringIO()',
      'results = []',
      'compile_err = None',
      'try:',
      '    with contextlib.redirect_stdout(user_stdout):',
      '        exec(compile(USER_CODE, "submission.py", "exec"), ns)',
      'except BaseException as exc:',
      '    compile_err = f"{type(exc).__name__}: {exc}"',
      'if compile_err:',
      '    for tc in TESTS:',
      '        results.append({',
      '            "id": tc["id"],',
      '            "name": tc["name"],',
      '            "shortName": tc["shortName"],',
      '            "passed": False,',
      '            "seqLen": tc.get("seqLen", ""),',
      '            "inputDescription": tc.get("inputDescription", ""),',
      '            "details": {',
      '                "errorMsg": compile_err,',
      '                "expected": json.dumps(tc.get("expected")),',
      '                "received": "Compilation/Runtime Error",',
      '                "timeMs": 0.0',
      '            }',
      '        })',
      'else:',
      '    for tc in TESTS:',
      '        t0 = time.perf_counter()',
      '        case_stdout = io.StringIO()',
      '        try:',
      '            with contextlib.redirect_stdout(case_stdout):',
      '                actual = eval(tc["callExpr"], ns)',
      '            elapsed = round((time.perf_counter() - t0) * 1000, 2)',
      '            expected = tc.get("expected")',
      '            passed = actual == expected',
      '            results.append({',
      '                "id": tc["id"],',
      '                "name": tc["name"],',
      '                "shortName": tc["shortName"],',
      '                "passed": bool(passed),',
      '                "seqLen": tc.get("seqLen", ""),',
      '                "inputDescription": tc.get("inputDescription", ""),',
      '                "details": {',
      '                    "expected": json.dumps(expected),',
      '                    "received": json.dumps(actual, default=str),',
      '                    "delta": "exact match" if passed else "output mismatch",',
      '                    "errorMsg": None if passed else f"Expected {json.dumps(expected)}, received {json.dumps(actual, default=str)}",',
      '                    "timeMs": elapsed',
      '                }',
      '            })',
      '        except BaseException as exc:',
      '            elapsed = round((time.perf_counter() - t0) * 1000, 2)',
      '            results.append({',
      '                "id": tc["id"],',
      '                "name": tc["name"],',
      '                "shortName": tc["shortName"],',
      '                "passed": False,',
      '                "seqLen": tc.get("seqLen", ""),',
      '                "inputDescription": tc.get("inputDescription", ""),',
      '                "details": {',
      '                    "expected": json.dumps(tc.get("expected")),',
      '                    "received": f"{type(exc).__name__}: {exc}",',
      '                    "errorMsg": f"{type(exc).__name__}: {exc}",',
      '                    "timeMs": elapsed',
      '                }',
      '            })',
      '        extra = case_stdout.getvalue()',
      '        if extra:',
      '            user_stdout.write(extra)',
      'print(user_stdout.getvalue(), end="")',
      'print(MARKER + json.dumps({"results": results}, default=str))',
    ].join('\n');
  }

  private extractHarnessOutput(
    rawStdout: string,
    stderr: string,
    timedOut: boolean,
    exitCode: number | null,
    fallbackCases: SandboxTestCaseDefinition[],
  ): { cleanStdout: string; testResults: SandboxTestCaseResult[] } {
    const markerIndex = rawStdout.lastIndexOf(RESULTS_MARKER);
    if (markerIndex !== -1) {
      const cleanStdout = rawStdout.slice(0, markerIndex).trimEnd();
      const jsonPart = rawStdout.slice(markerIndex + RESULTS_MARKER.length).trim();
      try {
        const parsed = JSON.parse(jsonPart) as { results?: SandboxTestCaseResult[] };
        if (Array.isArray(parsed.results)) {
          return { cleanStdout, testResults: parsed.results };
        }
      } catch {
        // Fall through to structured error mapping below
      }
    }

    if (fallbackCases.length === 0) {
      return { cleanStdout: rawStdout, testResults: [] };
    }

    const reason = timedOut
      ? 'Execution timed out inside isolated container'
      : stderr.trim() || `Container exited with code ${exitCode ?? 'unknown'}`;

    return {
      cleanStdout: rawStdout,
      testResults: fallbackCases.map((tc) => ({
        id: tc.id,
        name: tc.name,
        shortName: tc.shortName,
        passed: false,
        seqLen: tc.seqLen || '',
        inputDescription: tc.inputDescription || '',
        details: {
          expected: JSON.stringify(tc.expected ?? null),
          received: timedOut ? 'Timeout' : 'Execution aborted',
          errorMsg: reason,
          timeMs: 0,
        },
      })),
    };
  }

  protected async runPythonInContainer(
    scriptContent: string,
    timeoutMs: number,
    memoryMb: number,
    stdin?: string,
  ): Promise<DockerExecutionResult> {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupulse-sbx-'));
    const scriptPath = path.join(tempDir, 'submission.py');
    const containerName = `sandbox-${crypto.randomUUID().slice(0, 12)}`;
    const runnerImage = this.getRunnerImage();

    fs.writeFileSync(scriptPath, scriptContent, 'utf8');
    // Allow non-root container UID to read the temporary mounted script on Linux/Docker Desktop
    try {
      fs.chmodSync(tempDir, 0o755);
      fs.chmodSync(scriptPath, 0o644);
    } catch {
      // Ignore permission adjustment warnings on Windows NTFS
    }

    const dockerArgs = [
      'run',
      '--rm',
      ...(stdin !== undefined ? ['-i'] : []),
      '--name',
      containerName,
      '--network',
      'none',
      '--cpus=0.5',
      `--memory=${memoryMb}m`,
      `--memory-swap=${memoryMb}m`,
      '--pids-limit=32',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges:true',
      '--read-only',
      '--tmpfs',
      '/tmp:rw,noexec,nosuid,size=16m',
      '-v',
      `${scriptPath.replace(/\\/g, '/')}:/workspace/submission.py:ro`,
      runnerImage,
      'python3',
      '/workspace/submission.py',
    ];

    try {
      const result = await this.executeHostProcess(
        'docker',
        dockerArgs,
        timeoutMs,
        stdin,
      );

      if (result.timedOut) {
        await this.executeHostProcess('docker', ['rm', '-f', containerName], 2000).catch(
          () => undefined,
        );
      }

      if (this.isDockerUnavailableError(result)) {
        throw new ServiceUnavailableException({
          success: false,
          code: 'SANDBOX_UNAVAILABLE',
          message:
            result.stderr.trim() ||
            `Docker sandbox runner (${runnerImage}) is not available.`,
        });
      }

      return result;
    } catch (err: any) {
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      this.logger.warn(`Sandbox execution error: ${err?.message || err}`);
      throw new ServiceUnavailableException({
        success: false,
        code: 'SANDBOX_UNAVAILABLE',
        message: 'Docker CLI or daemon is unavailable on this host.',
      });
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore temp directory cleanup errors
      }
    }
  }

  private isDockerUnavailableError(result: DockerExecutionResult): boolean {
    if (result.exitCode === 0 || result.timedOut) return false;
    const errLower = result.stderr.toLowerCase();
    return (
      errLower.includes('cannot connect to the docker daemon') ||
      errLower.includes('is the docker daemon running') ||
      errLower.includes('unable to find image') ||
      errLower.includes('pull access denied') ||
      errLower.includes('the system cannot find the file specified') ||
      errLower.includes('pipe/docker')
    );
  }

  protected executeHostProcess(
    command: string,
    args: string[],
    timeoutMs: number,
    stdin?: string,
  ): Promise<DockerExecutionResult> {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const child = spawn(command, args, {
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      let totalBytes = 0;
      const maxOutputBytes = 128 * 1024;
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        if (totalBytes < maxOutputBytes) {
          stdoutChunks.push(chunk);
          totalBytes += chunk.length;
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        if (totalBytes < maxOutputBytes) {
          stderrChunks.push(chunk);
          totalBytes += chunk.length;
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          stdout: Buffer.concat(stdoutChunks).toString('utf8'),
          stderr: Buffer.concat(stderrChunks).toString('utf8'),
          exitCode: code,
          timedOut,
          executionTimeMs: Date.now() - startedAt,
        });
      });

      if (stdin !== undefined) {
        child.stdin.write(stdin);
      }
      child.stdin.end();
    });
  }
}
