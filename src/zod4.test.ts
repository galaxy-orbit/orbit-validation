import { describe, test, expect } from 'bun:test';
import { z } from 'zod';
import { ValidationPipe, ZodValidationPipe, createZodDto } from './validation.pipe';
import type { ArgumentMetadata } from '@galaxy-stack/orbit-core';

const bodyMeta: ArgumentMetadata = { type: 'body' };

describe('Zod 4 integration', () => {
  const UserSchema = z.object({
    name: z.string().min(1),
    age: z.number().int().nonnegative(),
    email: z.email(),
    tags: z.array(z.string()).optional(),
  });

  test('ValidationPipe validates via Zod 4 safeParse and formats error.issues', async () => {
    const pipe = new ValidationPipe({ schema: UserSchema, transform: true });
    const valid = await pipe.transform(
      { name: 'Ada', age: 36, email: 'ada@example.com', tags: ['admin'] },
      bodyMeta
    );
    expect(valid).toEqual({
      name: 'Ada',
      age: 36,
      email: 'ada@example.com',
      tags: ['admin'],
    });

    let caught: any;
    try {
      await pipe.transform({ name: '', age: -1, email: 'not-an-email' }, bodyMeta);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeDefined();
    expect(caught.status ?? caught.getStatus?.()).toBe(400);
    // Zod 4 reports issues on error.issues; ValidationPipe formats them as
    // "path: message" joined by "; " in the BadRequestException message.
    expect(caught.message).toContain('name: ');
    expect(caught.message).toContain('age: ');
    expect(caught.message).toContain('email: ');
    expect(caught.message).not.toContain('undefined');
  });

  test('ValidationPipe exceptionFactory and disableErrorMessages work with Zod 4 issues', async () => {
    const errorsSeen: string[][] = [];
    const pipe = new ValidationPipe({
      schema: UserSchema,
      exceptionFactory: (errors) => {
        errorsSeen.push(errors);
        return new Error(`invalid fields: ${errors.map((e) => e.split(':')[0]).join(',')}`);
      },
    });
    await expect(pipe.transform({ name: 1, age: 'x', email: 'bad' }, bodyMeta)).rejects.toThrow(
      /invalid fields:/
    );
    expect(errorsSeen).toHaveLength(1);
    expect(errorsSeen[0].length).toBe(3);

    const quiet = new ValidationPipe({ schema: UserSchema, disableErrorMessages: true });
    await expect(quiet.transform({}, bodyMeta)).rejects.toThrow('Validation failed');
  });

  test('ZodValidationPipe returns parsed data and 400 with issue paths', () => {
    const pipe = new ZodValidationPipe(UserSchema);
    expect(pipe.transform({ name: 'Grace', age: 30, email: 'grace@example.com' }, bodyMeta)).toEqual({
      name: 'Grace',
      age: 30,
      email: 'grace@example.com',
    });
    let caught: any;
    try {
      pipe.transform({ name: '', age: 1.5, email: 'nope' }, bodyMeta);
    } catch (error) {
      caught = error;
    }
    expect(caught.status ?? caught.getStatus?.()).toBe(400);
    expect(caught.message).toContain('Validation failed:');
    expect(caught.message).toMatch(/name: /);
    expect(caught.message).toMatch(/age: /);
    expect(caught.message).toMatch(/email: /);
  });

  test('ZodValidationPipe respects scope and undefined passthrough with Zod 4', () => {
    const pipe = new ZodValidationPipe(UserSchema, 'body');
    expect(pipe.transform(undefined, bodyMeta)).toBeUndefined();
    // Scope mismatch: query value is returned untouched.
    expect(pipe.transform({ anything: true }, { type: 'query' })).toEqual({ anything: true });
    expect(() => pipe.transform({}, bodyMeta)).toThrow();
  });

  test('createZodDto parses data with Zod 4 .parse and exposes the schema for ValidationPipe', async () => {
    const UserDto = createZodDto(UserSchema);
    const instance = new UserDto({
      name: 'Linus',
      age: 55,
      email: 'linus@example.com',
      tags: ['kernel'],
      extraField: 'stripped-by-zod',
    });
    expect(instance).toBeInstanceOf(UserDto);
    expect(instance.name).toBe('Linus');
    expect(instance.age).toBe(55);
    expect(instance.tags).toEqual(['kernel']);
    // Zod 4 object schemas strip unknown keys by default.
    expect(instance.extraField).toBeUndefined();
    expect((UserDto as any).schema).toBe(UserSchema);

    // The DTO class integrates with ValidationPipe through metatype.schema.
    const pipe = new ValidationPipe();
    const result = await pipe.transform(
      { name: 'Ada', age: 36, email: 'ada@example.com' },
      { type: 'body', metatype: UserDto as any }
    );
    expect(result).toMatchObject({ name: 'Ada', age: 36, email: 'ada@example.com' });
    await expect(
      pipe.transform({ name: '', age: -1, email: 'nope' }, { type: 'body', metatype: UserDto as any })
    ).rejects.toMatchObject({ status: 400 });

    // Invalid constructor input still throws a ZodError (createZodDto uses .parse).
    expect(() => new UserDto({ name: '', age: -1, email: 'bad' })).toThrow();
  });

  test('Zod 4 transforms/coercions are applied by the pipes', async () => {
    const schema = z.object({
      id: z.coerce.number().int(),
      active: z.stringbool().default(true),
      createdAt: z.iso.datetime().transform((value) => new Date(value)),
    });
    const pipe = new ZodValidationPipe(schema);
    const parsed: any = pipe.transform(
      { id: '42', active: 'false', createdAt: '2026-01-02T03:04:05.000Z' },
      bodyMeta
    );
    expect(parsed.id).toBe(42);
    expect(parsed.active).toBe(false);
    expect(parsed.createdAt).toBeInstanceOf(Date);

    const pipe2 = new ZodValidationPipe(schema);
    const defaults: any = pipe2.transform(
      { id: '7', createdAt: '2026-01-02T03:04:05.000Z' },
      bodyMeta
    );
    expect(defaults.active).toBe(true);
  });
});
