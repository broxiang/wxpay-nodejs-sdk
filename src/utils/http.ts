import os from 'node:os';
import type { WxPayResponse } from '../types/index.js';
import { SDK_VERSION } from '../version.js';
import {
  WxPayError,
  ServiceException,
  ValidationException,
  MalformedMessageException,
  type WxPayErrorDetail,
} from './exceptions.js';

export { WxPayError, ServiceException, ValidationException, MalformedMessageException };

/** 微信支付平台验签探测流量前缀（必须验签失败并拒绝） */
export const WECHATPAY_SIGNTEST_PREFIX = 'WECHATPAY/SIGNTEST/';

/** 生成动态 User-Agent 字符串 */
export function getUserAgent(): string {
  const platform = os.platform();
  const arch = os.arch();
  const nodeVersion = process.version;
  return `wxpay-nodejs-sdk/${SDK_VERSION} (${platform} ${arch}) Node.js/${nodeVersion}`;
}

/**
 * 构建完整的请求 URL
 */
export function buildUrl(base: string, path: string, params?: Record<string, unknown>): string {
  const url = new URL(path, base);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        // searchParams.append 内部会调用 toString，此处显式转换是安全的
        // eslint-disable-next-line @typescript-eslint/no-base-to-string
        url.searchParams.append(key, String(value));
      }
    });
  }

  return url.toString();
}

/**
 * 安全编码 URL 路径参数，防止路径穿越或参数注入
 */
export function encodePathSegment(value: string, fieldName = 'path parameter'): string {
  if (!value) {
    throw new Error(`${fieldName} 不能为空`);
  }
  return encodeURIComponent(value);
}

/**
 * 从微信支付响应头中提取关键信息
 */
export function parseResponseHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  const keys = [
    'wechatpay-serial',
    'wechatpay-signature',
    'wechatpay-signature-type',
    'wechatpay-timestamp',
    'wechatpay-nonce',
    'request-id',
  ];

  for (const key of keys) {
    const value = headers.get(key);
    if (value) {
      result[key] = value;
    }
  }

  return result;
}

/**
 * 创建 HTTP 请求头
 */
export function createRequestHeaders(options: {
  authorization: string;
  accept?: string;
  contentType?: string;
  wechatPaySerial?: string;
  additional?: Record<string, string>;
}): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: options.authorization,
    Accept: options.accept ?? 'application/json',
    'Content-Type': options.contentType ?? 'application/json',
    'User-Agent': getUserAgent(),
  };
  if (options.wechatPaySerial) {
    headers['Wechatpay-Serial'] = options.wechatPaySerial;
  }
  return { ...headers, ...options.additional };
}

/**
 * 将 JSON 对象转换为微信支付 API 所需的格式
 */
export function toWxPayBody(data: Record<string, unknown>): string {
  return JSON.stringify(data);
}

/**
 * 微信支付应答验签函数类型
 *
 * @param body - 原始响应体字符串
 * @param signature - Wechatpay-Signature 头的值
 * @param timestamp - Wechatpay-Timestamp 头的值
 * @param nonce - Wechatpay-Nonce 头的值
 * @param serial - Wechatpay-Serial 头的值（证书序列号或公钥ID）
 * @returns 验签是否通过
 */
export type ResponseVerifier = (
  body: string,
  signature: string,
  timestamp: string,
  nonce: string,
  serial: string,
) => boolean;

/**
 * 解析微信支付 API 的 JSON 响应
 *
 * - 启用应答验签时采用 Fail-Closed 策略：缺失任一签名头或验签失败立即抛出 ValidationException
 * - 正确支持 HTTP 204 No Content 与空响应体（如关单、投诉回复、积分同步等接口）
 *
 * @param response - Fetch Response 对象
 * @param verify - 可选的验签函数，传入时将严格验证应答签名
 */
export async function parseResponse<T>(
  response: Response,
  verify?: ResponseVerifier,
): Promise<WxPayResponse<T>> {
  const headers = parseResponseHeaders(response.headers);

  const rawBody = await response.text();

  if (!response.ok) {
    let errorDetail: WxPayErrorDetail;
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (parsed && typeof parsed === 'object' && 'code' in parsed && 'message' in parsed) {
        errorDetail = parsed as WxPayErrorDetail;
      } else {
        errorDetail = {
          code: 'HTTP_ERROR',
          message: `HTTP ${response.status}: ${response.statusText}`,
        };
      }
    } catch {
      errorDetail = {
        code: 'HTTP_ERROR',
        message: `HTTP ${response.status}: ${response.statusText}`,
      };
    }
    throw new ServiceException(response.status, headers, errorDetail);
  }

  if (verify) {
    const signature = headers['wechatpay-signature'];
    const timestamp = headers['wechatpay-timestamp'];
    const nonce = headers['wechatpay-nonce'];
    const serial = headers['wechatpay-serial'];

    const missingHeaders: string[] = [];
    if (!signature) missingHeaders.push('Wechatpay-Signature');
    if (!timestamp) missingHeaders.push('Wechatpay-Timestamp');
    if (!nonce) missingHeaders.push('Wechatpay-Nonce');
    if (!serial) missingHeaders.push('Wechatpay-Serial');

    if (missingHeaders.length > 0) {
      throw new ValidationException(`应答缺少必需的签名头: ${missingHeaders.join(', ')}`);
    }

    if (signature?.startsWith(WECHATPAY_SIGNTEST_PREFIX)) {
      throw new ValidationException('拒绝微信支付验签探测流量（WECHATPAY/SIGNTEST/）');
    }

    let valid = false;
    try {
      valid = verify(rawBody, signature ?? '', timestamp ?? '', nonce ?? '', serial ?? '');
    } catch (error) {
      if (error instanceof ValidationException) {
        throw error;
      }
      throw new ValidationException(error instanceof Error ? error.message : '应答签名验证异常');
    }

    if (!valid) {
      throw new ValidationException('应答签名验证失败');
    }
  }

  // HTTP 204 No Content 或成功空响应体（如关单、删除回调、智慧商圈积分同步等）
  if (response.status === 204 || rawBody.trim() === '') {
    return {
      status: response.status,
      headers,
      data: undefined as T,
    };
  }

  let data: T;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (parsed === null || parsed === undefined || typeof parsed !== 'object') {
      throw new Error('响应数据格式错误');
    }
    data = parsed as T;
  } catch (error) {
    throw new MalformedMessageException(
      error instanceof Error ? error.message : '响应数据解析失败',
    );
  }

  return {
    status: response.status,
    headers,
    data,
  };
}
