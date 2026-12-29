export type AppErrorDomain = 'camera' | 'vision' | 'effects' | 'graphics' | 'runtime';

export class AppError extends Error {
  public readonly domain: AppErrorDomain;
  public readonly code: string;
  public readonly recoverable: boolean;
  public readonly causeDetail?: unknown;

  constructor(options: {
    domain: AppErrorDomain;
    code: string;
    message: string;
    recoverable?: boolean;
    cause?: unknown;
  }) {
    super(options.message);
    this.name = 'AppError';
    this.domain = options.domain;
    this.code = options.code;
    this.recoverable = options.recoverable ?? true;
    this.causeDetail = options.cause;
  }
}

export class CameraError extends AppError {
  constructor(code: string, message: string, recoverable = true, cause?: unknown) {
    super({ domain: 'camera', code, message, recoverable, cause });
    this.name = 'CameraError';
  }
}

export class VisionError extends AppError {
  constructor(code: string, message: string, recoverable = true, cause?: unknown) {
    super({ domain: 'vision', code, message, recoverable, cause });
    this.name = 'VisionError';
  }
}

export class GraphicsError extends AppError {
  constructor(code: string, message: string, recoverable = false, cause?: unknown) {
    super({ domain: 'graphics', code, message, recoverable, cause });
    this.name = 'GraphicsError';
  }
}

export function formatAppError(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred.';
}
