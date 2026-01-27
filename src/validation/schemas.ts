import { z } from 'zod';

const cliArgsSchema = z
  .object({
    host: z.string().trim().min(1, 'Host is required'),
    port: z.number().int().min(1).max(65535),
    probeAll: z.boolean().default(false),
    listenDuration: z.number().int().min(0).max(24 * 60 * 60).default(30),
    authToken: z.string().trim().optional(),
    outputFile: z.string().trim().optional(),
    debug: z.boolean().default(false)
  })
  .strict();

const envConfigSchema = z
  .object({
    SHODAN_API_KEY: z.string().trim().min(1).optional()
  })
  .strict();

const requestFrameSchema = z
  .object({
    type: z.literal('req'),
    id: z.string().min(1),
    method: z.string().min(1),
    params: z.any().optional()
  })
  .strict();

const responseFrameSchema = z
  .object({
    type: z.literal('res'),
    id: z.string().min(1),
    ok: z.boolean(),
    payload: z.any().optional(),
    error: z
      .object({
        code: z.number(),
        message: z.string(),
        retryable: z.boolean().optional()
      })
      .optional(),
    result: z.any().optional()
  })
  .strict();

const eventFrameSchema = z
  .object({
    type: z.literal('event').optional(),
    event: z.string().min(1),
    payload: z.any().optional(),
    seq: z.number().optional()
  })
  .strict();

const frameSchema = z.union([requestFrameSchema, responseFrameSchema, eventFrameSchema]);

function enforceSizeLimit(frame: unknown, maxBytes: number): void {
  const serialized = typeof frame === 'string' ? frame : JSON.stringify(frame ?? {});
  const byteLength = Buffer.byteLength(serialized, 'utf8');
  if (byteLength > maxBytes) {
    throw new Error(`Frame exceeds maximum size of ${maxBytes} bytes`);
  }
}

export type CliArgs = z.infer<typeof cliArgsSchema>;

export interface EnvConfig {
  shodanApiKey?: string;
}

export function validateCliArgs(raw: Partial<CliArgs>): CliArgs {
  return cliArgsSchema.parse(raw);
}

export function validateEnvConfig(env: Record<string, unknown>): EnvConfig {
  const parsed = envConfigSchema.parse(env);
  return {
    shodanApiKey: parsed.SHODAN_API_KEY?.trim()
  };
}

export function validateFrame(frame: unknown, maxBytes: number = 512 * 1024) {
  enforceSizeLimit(frame, maxBytes);
  const data = typeof frame === 'string' ? JSON.parse(frame) : frame;
  return frameSchema.parse(data);
}
