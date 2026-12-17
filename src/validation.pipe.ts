/**
 * Validation primitives are canonically implemented in
 * `@galaxy-stack/orbit-common` (shared with `@galaxy-stack/orbit-core`'s
 * ValidationPipe re-export). This module re-exports them so there is a single
 * implementation and the two packages can never drift.
 */
export {
  ValidationPipe,
  ZodValidationPipe,
  createZodDto,
  type ZodSchema,
  type ValidationScope,
  type ValidationPipeOptions,
} from '@galaxy-stack/orbit-common';
