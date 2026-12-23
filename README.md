# @galaxy-stack/orbit-validation

[![npm version](https://img.shields.io/npm/v/@galaxy-stack/orbit-validation.svg)](https://www.npmjs.com/package/@galaxy-stack/orbit-validation)
[![docs](https://img.shields.io/badge/docs-galaxy--orbit--framework.vercel.app-blue)](https://galaxy-orbit-framework.vercel.app)

Part of the [Orbit framework](https://github.com/galaxy-orbit/packages) — a NestJS-style backend framework for [Bun](https://bun.sh).

## Installation

```bash
bun add @galaxy-stack/orbit-validation
```
## Mô tả
Module validation cho Orbit với ValidationPipe và tích hợp Zod.

## Tính năng chính

### 1. ValidationPipe
```typescript
import { ValidationPipe, UsePipes } from '@galaxy-stack/orbit-validation';

@Controller('users')
@UsePipes(ValidationPipe)
class UserController {
  @Post()
  createUser(@Body() data: CreateUserDto) {
    return data;
  }
}
```

### 2. ZodValidationPipe
```typescript
import { z } from 'zod';
import { ZodValidationPipe } from '@galaxy-stack/orbit-validation';

const CreateUserSchema = z.object({
  name: z.string().min(2).max(50),
  email: z.string().email(),
  age: z.number().int().positive().optional(),
});

@Controller('users')
class UserController {
  @Post()
  @UsePipes(new ZodValidationPipe(CreateUserSchema))
  createUser(@Body() data: z.infer<typeof CreateUserSchema>) {
    return data;
  }
}
```

### 3. Transform Decorators
```typescript
import { Transform, ToInt, ToBoolean, Trim } from '@galaxy-stack/orbit-validation';

class QueryDto {
  @ToInt()
  page!: number;

  @ToInt()
  limit!: number;

  @ToBoolean()
  active!: boolean;

  @Trim()
  search!: string;
}
```

## Cấu hình Global

```typescript
import { ValidationModule } from '@galaxy-stack/orbit-validation';

@Module({
  imports: [
    ValidationModule.forRoot({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  ],
})
class AppModule {}
```

## Validation Options

```typescript
interface ValidationOptions {
  transform?: boolean;           // Auto transform types
  whitelist?: boolean;           // Strip unknown properties
  forbidNonWhitelisted?: boolean; // Throw on unknown properties
  skipMissingProperties?: boolean;
  skipNullProperties?: boolean;
  skipUndefinedProperties?: boolean;
}
```

## Custom Validators

```typescript
import { ValidatorConstraint, Validate } from '@galaxy-stack/orbit-validation';

@ValidatorConstraint({ name: 'isUnique', async: true })
class IsUniqueConstraint {
  async validate(value: string) {
    const exists = await checkIfExists(value);
    return !exists;
  }

  defaultMessage() {
    return 'Value already exists';
  }
}

class CreateUserDto {
  @Validate(IsUniqueConstraint)
  email!: string;
}
```

## Error Response

ValidationPipe/ZodValidationPipe ném `BadRequestException` (HTTP 400). Message được format từ các
issue của Zod theo dạng `path: message; path: message` (issue không có path dùng `value`):

- `ValidationPipe` (với `schema` / `metadata.schema` / DTO class): message là
  `"email: Invalid email; age: Expected number, received string"`.
  - `disableErrorMessages: true` → message chỉ còn `'Validation failed'`.
  - `exceptionFactory(errors: string[])` nhận mảng `["email: ...", "age: ..."]` và trả exception tùy ý.
- `ZodValidationPipe`: message có prefix `'Validation failed: '`, vd
  `"Validation failed: email: Invalid email; age: Expected number, received string"`.
- HTTP 400 mặc định của pipeline Orbit (không có filter) chỉ gồm `statusCode` + `message`:

```json
{
  "statusCode": 400,
  "message": "email: Invalid email; age: Expected number, received string"
}
```

  Muốn body giàu chi tiết hơn (hoặc `error: 'Bad Request'`) hãy dùng `exceptionFactory` / filter tùy
  chỉnh; `exception.toJSON()` của `HttpException` trả `{ statusCode, message, error }`.
- Mỗi issue gồm `path` (nối bằng dấu chấm, vd `user.email`) và `message`; `path` rỗng → `value`.
- `ValidationPipe` mặc định `transform: true` (trả dữ liệu đã parse). `scope` giới hạn loại tham số
  được validate. `whitelist`, `forbidNonWhitelisted` và `errorHttpStatusCode` được chấp nhận để tương
  thích NestJS nhưng **không được thực thi** (Zod 4 đã tự strip unknown keys theo mặc định); lỗi luôn
  ném `BadRequestException` (400) trừ khi `exceptionFactory` trả lỗi khác.
- Khi không truyền schema nào (không có option `schema`, không có `metadata.schema`, metatype không có
  `.schema`), `ValidationPipe` trả nguyên giá trị; `ZodValidationPipe` chỉ bỏ qua `undefined`.

### Zod 4

Package hỗ trợ **Zod 3 và Zod 4**:

```json
"peerDependencies": {
  "zod": "^3.0.0 || ^4.6.6"
},
"peerDependenciesMeta": {
  "zod": { "optional": true }
}
```

- `ZodValidationPipe` / `createZodDto` (re-export từ `@galaxy-stack/orbit-common`) chỉ yêu cầu schema có
  `safeParse` (và `.parse` cho `createZodDto`), nên hoạt động với cả Zod 3 và Zod 4 mà không cần cấu hình.
- Với Zod 4, lỗi nằm ở `error.issues` (Zod 3 dùng `error.errors`); pipe đọc đúng cả hai.
- Zod 4 transform/coercion (`z.coerce.number()`, `.transform()`, `.default()`) được áp dụng: pipe trả
  về dữ liệu đã parse/transform thay vì dữ liệu gốc.
- Zod 4 mặc định strip unknown keys khi `z.object(...)` parse (không cần `whitelist`); muốn giữ unknown
  keys dùng `z.looseObject()` / `.passthrough()`.
- Dev/test của package chạy trên `zod@^4.6.6`; test suite có bộ test Zod 4 riêng
  (`src/zod4.test.ts`).
- Nếu ứng dụng dùng Zod 3, không cần đổi gì — peer range vẫn bao gồm `^3.0.0`.

Ví dụ với Zod 4:

```typescript
import { z } from 'zod';
import { ZodValidationPipe, createZodDto } from '@galaxy-stack/orbit-validation';

const CreateUserSchema = z.object({
  name: z.string().min(2),
  age: z.coerce.number().int().positive().optional(),
});
type CreateUserDto = z.infer<typeof CreateUserSchema>;

@Controller('users')
class UserController {
  @Post()
  createUser(@Body(new ZodValidationPipe(CreateUserSchema)) data: CreateUserDto) {
    return data;
  }
}

// createZodDto: class DTO bọc schema, .parse() ném ZodError, dùng được với ValidationPipe
class CreateUserDtoClass extends createZodDto(CreateUserSchema) {}
```
