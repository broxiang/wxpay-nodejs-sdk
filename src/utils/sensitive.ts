import { oaepEncrypt, oaepDecrypt } from './sign.js';

/**
 * 敏感信息加密标记与自动加解密工具
 *
 * 支持顶层字段（如 `'name'`）、嵌套对象路径（如 `'payer.name'`）
 * 以及数组通配路径（如 `'receivers[].name'`、`'transfer_detail_list[].user_name'`）。
 * 对应官方 Go SDK 的 `encryption:"EM_APIV3"` 结构体标签。
 */

/** 敏感字段注册表 */
const sensitiveFields = new Map<string, Set<string>>();

/**
 * 注册敏感字段
 *
 * @param typeName - 类型名称（通常是接口名）
 * @param fields - 敏感字段名或路径列表（支持 `'name'`、`'payer.name'`、`'receivers[].name'`）
 */
export function registerSensitiveFields(typeName: string, fields: string[]): void {
  sensitiveFields.set(typeName, new Set(fields));
}

/**
 * 获取已注册的敏感字段
 */
export function getSensitiveFields(typeName: string): Set<string> {
  return sensitiveFields.get(typeName) ?? new Set();
}

/**
 * 沿路径数组不可变地转换对象中的字符串字段
 */
function transformAtPath(
  target: unknown,
  segments: string[],
  transform: (value: string) => string,
): unknown {
  if (
    segments.length === 0 ||
    target === null ||
    target === undefined ||
    typeof target !== 'object'
  ) {
    return target;
  }

  const [head, ...rest] = segments;
  if (!head) return target;

  const isArraySegment = head.endsWith('[]');
  const key = isArraySegment ? head.slice(0, -2) : head;

  if (Array.isArray(target)) {
    return target.map((item) => transformAtPath(item, segments, transform));
  }

  const record = target as Record<string, unknown>;
  if (!(key in record)) {
    return target;
  }

  const currentVal = record[key];

  if (isArraySegment) {
    if (!Array.isArray(currentVal)) {
      return target;
    }
    const items: unknown[] = currentVal;
    const nextArray =
      rest.length === 0
        ? items.map((item) =>
            typeof item === 'string' && item.length > 0 ? transform(item) : item,
          )
        : items.map((item) => transformAtPath(item, rest, transform));
    return { ...record, [key]: nextArray };
  }

  if (rest.length === 0) {
    if (typeof currentVal === 'string' && currentVal.length > 0) {
      return { ...record, [key]: transform(currentVal) };
    }
    return target;
  }

  const nextNested = transformAtPath(currentVal, rest, transform);
  if (nextNested === currentVal) {
    return target;
  }
  return { ...record, [key]: nextNested };
}

/**
 * 自动加密对象中的敏感字段（支持顶层、嵌套对象与数组路径）
 */
export function encryptSensitiveFields<T extends Record<string, unknown>>(
  obj: T,
  typeName: string,
  publicKey: string | Buffer,
): T {
  const fields = getSensitiveFields(typeName);
  if (fields.size === 0) return obj;

  let result: unknown = { ...obj };
  for (const fieldPath of fields) {
    const segments = fieldPath.split('.');
    result = transformAtPath(result, segments, (val) => oaepEncrypt(val, publicKey));
  }
  return result as T;
}

/**
 * 自动解密对象中的敏感字段（支持顶层、嵌套对象与数组路径）
 */
export function decryptSensitiveFields<T extends Record<string, unknown>>(
  obj: T,
  typeName: string,
  privateKey: string | Buffer,
): T {
  const fields = getSensitiveFields(typeName);
  if (fields.size === 0) return obj;

  let result: unknown = { ...obj };
  for (const fieldPath of fields) {
    const segments = fieldPath.split('.');
    result = transformAtPath(result, segments, (val) => {
      try {
        return oaepDecrypt(val, privateKey);
      } catch {
        return val;
      }
    });
  }
  return result as T;
}

/**
 * 批量加密数组中的对象敏感字段
 */
export function encryptSensitiveFieldsInArray<T extends Record<string, unknown>>(
  items: T[],
  typeName: string,
  publicKey: string | Buffer,
): T[] {
  return items.map((item) => encryptSensitiveFields(item, typeName, publicKey));
}

/**
 * 批量解密数组中的对象敏感字段
 */
export function decryptSensitiveFieldsInArray<T extends Record<string, unknown>>(
  items: T[],
  typeName: string,
  privateKey: string | Buffer,
): T[] {
  return items.map((item) => decryptSensitiveFields(item, typeName, privateKey));
}
