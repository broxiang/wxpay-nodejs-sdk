import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import util from 'node:util';
import type { WxPayOptions, WxPayResponse, WxPayErrorDetail } from '../types/index.js';
import { CertificateManager } from './certificate.js';
import {
  WxPayError,
  buildUrl,
  createRequestHeaders,
  getUserAgent,
  parseResponse,
  type ResponseVerifier,
} from '../utils/http.js';
import { HttpException, ServiceException, ValidationException } from '../utils/exceptions.js';
import {
  buildSignString,
  sign,
  generateNonce,
  buildAuthorization,
  verifySignature,
} from '../utils/sign.js';

/** 仅幂等请求允许在网络错误/超时时自动切换备用域名重试，避免重复下单/扣款 */
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** 根据文件扩展名推断微信支付媒体上传所需的 MIME 类型 */
function inferMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.bmp':
      return 'image/bmp';
    case '.mp4':
      return 'video/mp4';
    default:
      return 'application/octet-stream';
  }
}

/** 清理上传文件名，防止 multipart Content-Disposition 注入 */
function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[\r\n"\\]/g, '_');
  return base || 'upload.bin';
}

/**
 * 微信支付 API V3 客户端
 *
 * 敏感凭据（apiV3Key、privateKey）均采用 ES 私有字段存储，并实现了
 * `toJSON()` 与 `[util.inspect.custom]()` 脱敏，防止日志打印或序列化泄露私钥。
 */
export class WxPayClient {
  /** 生产环境 API 主域名 */
  private static readonly PRODUCTION_BASE = 'https://api.mch.weixin.qq.com';

  /** 生产环境 API 备用域名（跨城容灾） */
  private static readonly PRODUCTION_BACKUP = 'https://api2.mch.weixin.qq.com';

  /** 沙箱环境 API 地址 */
  private static readonly SANDBOX_BASE = 'https://api.mch.weixin.qq.com/sandboxnew';

  /** 商户号 */
  public readonly mchid: string;
  readonly #apiV3Key: string;
  private readonly serialNo: string;
  readonly #privateKey: string | Buffer;
  private readonly timeout: number;
  private readonly baseUrl: string;
  private readonly backupUrl: string | null;
  private readonly enableResponseVerification: boolean;
  private readonly customFetch: typeof fetch;

  /** 平台证书管理器 */
  public readonly certificates: CertificateManager;

  constructor(options: WxPayOptions) {
    this.mchid = options.mchid;
    this.#apiV3Key = options.apiV3Key;
    this.serialNo = options.serialNo;
    this.#privateKey = this.resolvePrivateKey(options.privateKey);
    this.timeout = options.timeout ?? 30000;
    this.baseUrl = options.sandbox ? WxPayClient.SANDBOX_BASE : WxPayClient.PRODUCTION_BASE;
    const enableFailover = options.enableFailover ?? true;
    this.backupUrl = !options.sandbox && enableFailover ? WxPayClient.PRODUCTION_BACKUP : null;
    this.enableResponseVerification = options.enableResponseVerification ?? true;
    this.customFetch = options.customFetch ?? fetch;

    this.certificates = new CertificateManager(this.#apiV3Key, options.platformCertificates);

    // 配置微信支付公钥（推荐模式）
    if (options.wxpayPublicKeyId && options.wxpayPublicKey) {
      const publicKey = this.resolvePublicKey(options.wxpayPublicKey);
      this.certificates.setWxPayPublicKey(options.wxpayPublicKeyId, publicKey);
    }
  }

  /**
   * 发起 GET 请求
   */
  async get<T = unknown>(
    reqPath: string,
    params?: Record<string, unknown>,
    options?: { skipVerification?: boolean },
  ): Promise<WxPayResponse<T>> {
    return this.request<T>('GET', reqPath, params, undefined, undefined, options?.skipVerification);
  }

  /**
   * 发起 POST 请求
   */
  async post<T = unknown>(
    reqPath: string,
    body?: object,
    params?: Record<string, unknown>,
    extraHeaders?: Record<string, string>,
  ): Promise<WxPayResponse<T>> {
    return this.request<T>('POST', reqPath, params, body, extraHeaders);
  }

  /**
   * 发起 PUT 请求
   */
  async put<T = unknown>(
    reqPath: string,
    body?: object,
    params?: Record<string, unknown>,
  ): Promise<WxPayResponse<T>> {
    return this.request<T>('PUT', reqPath, params, body);
  }

  /**
   * 发起 PATCH 请求
   */
  async patch<T = unknown>(
    reqPath: string,
    body?: object,
    params?: Record<string, unknown>,
  ): Promise<WxPayResponse<T>> {
    return this.request<T>('PATCH', reqPath, params, body);
  }

  /**
   * 发起 DELETE 请求
   */
  async delete<T = unknown>(
    reqPath: string,
    params?: Record<string, unknown>,
    body?: object,
  ): Promise<WxPayResponse<T>> {
    return this.request<T>('DELETE', reqPath, params, body);
  }

  /**
   * 下载原始二进制文件（账单下载、投诉图片下载等场景）
   *
   * 同时支持完整 URL（如账单接口返回的 download_url）和相对 API 路径（如 `/v3/merchant-service/images/{media_id}`）。
   *
   * @param urlOrPath - 完整的下载 URL 或 `/v3/...` 相对路径
   * @returns 包含原始 Buffer 数据和响应头的 WxPayResponse
   */
  async downloadRaw(urlOrPath: string): Promise<WxPayResponse<Buffer>> {
    const method = 'GET';
    const bodyStr = '';
    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = generateNonce();

    const urlObj =
      urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')
        ? new URL(urlOrPath)
        : new URL(urlOrPath, this.baseUrl);
    const targetUrl = urlObj.toString();
    const signPath = urlObj.pathname + urlObj.search;

    const signString = buildSignString({
      method,
      path: signPath,
      timestamp,
      nonce,
      body: bodyStr,
    });

    const signature = sign(signString, this.#privateKey);
    const authorization = buildAuthorization(
      this.mchid,
      this.serialNo,
      timestamp,
      nonce,
      signature,
    );

    const headers: Record<string, string> = {
      Authorization: authorization,
      Accept: 'application/json',
      'User-Agent': getUserAgent(),
    };

    const serial = this.certificates.getNewestSerial();
    if (serial) {
      headers['Wechatpay-Serial'] = serial;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, this.timeout);

    try {
      const response = await this.customFetch(targetUrl, {
        method,
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorDetail: WxPayErrorDetail;
        try {
          const data: unknown = await response.json();
          if (data && typeof data === 'object' && 'code' in data && 'message' in data) {
            errorDetail = data as WxPayErrorDetail;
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
        throw new ServiceException(response.status, {}, errorDetail);
      }

      const arrayBuffer = await response.arrayBuffer();
      const data = Buffer.from(arrayBuffer);

      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      return {
        status: response.status,
        headers: responseHeaders,
        data,
      };
    } catch (error) {
      if (error instanceof WxPayError) {
        throw error;
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new HttpException(`请求超时 (${this.timeout}ms)`, error, 'REQUEST_TIMEOUT');
      }
      throw new HttpException(
        error instanceof Error ? error.message : '网络请求失败',
        error instanceof Error ? error : undefined,
        'NETWORK_ERROR',
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 上传文件（multipart/form-data）
   *
   * 符合微信支付 API V3 媒体上传规范：
   * - 自动计算文件原始二进制的 SHA-256 摘要，并默认构造 `meta = { filename, sha256 }`
   * - 仅对 `meta` 的 JSON 字符串进行签名计算
   * - 清理 filename 防止 multipart 头部注入，并按扩展名推断正确的 Content-Type
   *
   * @param reqPath - API 路径
   * @param file - 文件内容 Buffer
   * @param filename - 文件名（需包含扩展名，如 image.jpg）
   * @param meta - 可选扩展 meta 字段（默认已自动填充 filename 与 sha256）
   */
  async upload<T = unknown>(
    reqPath: string,
    file: Buffer,
    filename: string,
    meta?: Record<string, unknown>,
  ): Promise<WxPayResponse<T>> {
    const safeFilename = sanitizeFilename(filename);
    const sha256 = crypto.createHash('sha256').update(file).digest('hex');
    const resolvedMeta: Record<string, unknown> = {
      filename: safeFilename,
      sha256,
      ...meta,
    };

    const url = buildUrl(this.baseUrl, reqPath);
    const metaStr = JSON.stringify(resolvedMeta);
    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = generateNonce();

    const urlObj = new URL(url);
    const signPath = urlObj.pathname + urlObj.search;

    const signString = buildSignString({
      method: 'POST',
      path: signPath,
      timestamp,
      nonce,
      body: metaStr,
    });

    const signature = sign(signString, this.#privateKey);
    const authorization = buildAuthorization(
      this.mchid,
      this.serialNo,
      timestamp,
      nonce,
      signature,
    );

    const boundary = `----WxPayNodeJSSDK${crypto.randomBytes(8).toString('hex')}`;
    const crlf = '\r\n';
    const fileMime = inferMimeType(safeFilename);

    const parts: Buffer[] = [];

    // meta part
    parts.push(
      Buffer.from(
        `--${boundary}${crlf}Content-Disposition: form-data; name="meta"${crlf}Content-Type: application/json${crlf}${crlf}${metaStr}${crlf}`,
      ),
    );

    // file part
    const fileHeader = Buffer.from(
      `--${boundary}${crlf}Content-Disposition: form-data; name="file"; filename="${safeFilename}"${crlf}Content-Type: ${fileMime}${crlf}${crlf}`,
    );
    parts.push(fileHeader);
    parts.push(file);
    parts.push(Buffer.from(crlf));

    // closing boundary
    parts.push(Buffer.from(`--${boundary}--${crlf}`));

    const body = Buffer.concat(parts);

    const headers: Record<string, string> = {
      Authorization: authorization,
      Accept: 'application/json',
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'User-Agent': getUserAgent(),
    };

    const serial = this.certificates.getNewestSerial();
    if (serial) {
      headers['Wechatpay-Serial'] = serial;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, this.timeout);

    try {
      const response = await this.customFetch(url, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      return await parseResponse<T>(response, this.createVerifier());
    } catch (error) {
      if (error instanceof WxPayError) {
        throw error;
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new HttpException(`请求超时 (${this.timeout}ms)`, error, 'REQUEST_TIMEOUT');
      }
      throw new HttpException(
        error instanceof Error ? error.message : '网络请求失败',
        error instanceof Error ? error : undefined,
        'NETWORK_ERROR',
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 通用 HTTP 请求方法
   *
   * 跨城容灾策略：
   * - 仅在启用 `enableFailover`（非沙箱默认开启）且为幂等请求（GET/HEAD/OPTIONS）时，
   *   主域名遇到网络异常或超时会自动切换到备用域名（api2.mch.weixin.qq.com）重试，
   *   每次尝试重新生成 timestamp 与 nonce。
   * - 非幂等请求（POST/PUT/PATCH/DELETE）不自动切换重试，避免引发重复下单/扣款风险。
   */
  private async request<T = unknown>(
    method: string,
    reqPath: string,
    params?: Record<string, unknown>,
    body?: object,
    extraHeaders?: Record<string, string>,
    skipVerification = false,
  ): Promise<WxPayResponse<T>> {
    const upperMethod = method.toUpperCase();
    const bodyStr = body ? JSON.stringify(body) : '';

    const urls = [this.baseUrl];
    if (this.backupUrl && IDEMPOTENT_METHODS.has(upperMethod)) {
      urls.push(this.backupUrl);
    }

    let lastError: unknown;

    for (let i = 0; i < urls.length; i += 1) {
      const baseUrl = urls[i];
      if (!baseUrl) continue;

      const timestamp = Math.floor(Date.now() / 1000);
      const nonce = generateNonce();
      const url = buildUrl(baseUrl, reqPath, params);
      const urlObj = new URL(url);
      const signPath = urlObj.pathname + urlObj.search;

      const signString = buildSignString({
        method: upperMethod,
        path: signPath,
        timestamp,
        nonce,
        body: bodyStr,
      });

      const signature = sign(signString, this.#privateKey);
      const headers = createRequestHeaders({
        authorization: buildAuthorization(this.mchid, this.serialNo, timestamp, nonce, signature),
        wechatPaySerial: this.certificates.getNewestSerial(),
        additional: extraHeaders,
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, this.timeout);

      try {
        const response = await this.customFetch(url, {
          method: upperMethod,
          headers,
          body: bodyStr || undefined,
          signal: controller.signal,
        });

        const verifier = skipVerification ? undefined : this.createVerifier();
        return await parseResponse<T>(response, verifier);
      } catch (error) {
        lastError = error;

        const isLastAttempt = i === urls.length - 1;
        const canRetry = !(error instanceof WxPayError);

        if (!canRetry || isLastAttempt) {
          if (error instanceof WxPayError) throw error;
          if (error instanceof DOMException && error.name === 'AbortError') {
            throw new HttpException(`请求超时 (${this.timeout}ms)`, error, 'REQUEST_TIMEOUT');
          }
          throw new HttpException(
            error instanceof Error ? error.message : '网络请求失败',
            error instanceof Error ? error : undefined,
            'NETWORK_ERROR',
          );
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw new HttpException(
      lastError instanceof Error ? lastError.message : '网络请求失败',
      lastError instanceof Error ? lastError : undefined,
      'NETWORK_ERROR',
    );
  }

  /**
   * 解析私钥：支持直接传入内容或文件路径
   */
  private resolvePrivateKey(key: string | Buffer): string | Buffer {
    if (Buffer.isBuffer(key)) return key;

    if (key.startsWith('-----BEGIN')) return key;

    try {
      return fs.readFileSync(key, 'utf-8');
    } catch {
      return key;
    }
  }

  /**
   * 解析公钥：支持直接传入内容或文件路径
   */
  private resolvePublicKey(key: string | Buffer): string {
    if (Buffer.isBuffer(key)) return key.toString('utf-8');

    if (key.startsWith('-----BEGIN')) return key;

    try {
      return fs.readFileSync(key, 'utf-8');
    } catch {
      return key;
    }
  }

  /**
   * 创建应答验签函数
   */
  private createVerifier(): ResponseVerifier | undefined {
    if (!this.enableResponseVerification) return undefined;

    return (
      body: string,
      signature: string,
      timestamp: string,
      nonce: string,
      serial: string,
    ): boolean => {
      const publicKey = this.certificates.getPublicKey(serial);
      if (!publicKey) {
        throw new ValidationException(`未找到序列号为 ${serial} 的平台证书或公钥，请确保已配置`);
      }
      return verifySignature(body, signature, timestamp, nonce, publicKey);
    };
  }

  /** 安全序列化，隐藏私钥与 APIv3 密钥 */
  toJSON(): Record<string, unknown> {
    return {
      mchid: this.mchid,
      serialNo: this.serialNo,
      baseUrl: this.baseUrl,
      backupUrl: this.backupUrl,
      timeout: this.timeout,
      enableResponseVerification: this.enableResponseVerification,
      certificates: this.certificates.toJSON(),
    };
  }

  /** 自定义 Node.js util.inspect 输出，防止日志泄露敏感密钥 */
  [util.inspect.custom](): Record<string, unknown> {
    return this.toJSON();
  }
}
