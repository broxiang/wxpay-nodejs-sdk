import crypto from 'node:crypto';
import util from 'node:util';
import type { WxPayResponse, PlatformCertificate, RawPlatformCertificate } from '../types/index.js';
import type { WxPayClient } from '../core/client.js';
import { CertificateManager, normalizePlatformCertificate } from '../core/certificate.js';
import { DecryptionException, MalformedMessageException } from '../utils/exceptions.js';

/**
 * 平台证书下载响应（兼容官方 API snake_case 与 SDK camelCase 格式）
 */
interface DownloadCertificatesApiResponse {
  data: (RawPlatformCertificate | PlatformCertificate)[];
}

/**
 * 解密后的平台证书信息
 */
export interface DecryptedCertificate {
  /** 证书序列号 */
  serialNo: string;
  /** 证书生效时间 */
  effectiveTime: string;
  /** 证书过期时间 */
  expireTime: string;
  /** PEM 格式的证书内容 */
  certificatePem: string;
}

/**
 * 微信支付平台证书服务
 *
 * 提供平台证书的下载和管理功能，支持：
 * - 调用 `GET /v3/certificates` 接口下载平台证书列表（跳过首次无证书时的应答验签）
 * - 完整兼容官方 snake_case (`serial_no` / `encrypt_certificate`) 与 camelCase 字段格式
 * - 使用 APIv3 密钥（AEAD_AES_256_GCM）解密并认证证书内容
 * - 与 CertificateManager 集成更新本地证书缓存（保留真实生效/过期时间）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012551764
 */
export class CertificateService {
  private readonly client: WxPayClient;
  readonly #apiV3Key?: string;
  private readonly certificateManager: CertificateManager;

  constructor(client: WxPayClient, apiV3Key?: string, certificateManager?: CertificateManager) {
    this.client = client;
    this.#apiV3Key = apiV3Key;
    this.certificateManager = certificateManager ?? client.certificates;
  }

  /**
   * 下载平台证书列表
   *
   * 调用微信支付 `/v3/certificates` 接口获取当前可用的平台证书。
   * 首次拉取时允许跳过 HTTP 应答头验签，证书完整性由 AEAD_AES_256_GCM 与 APIv3 密钥认证保护。
   *
   * @returns 解密后的平台证书列表
   */
  async downloadCertificates(): Promise<WxPayResponse<DecryptedCertificate[]>> {
    const response = await this.client.get<DownloadCertificatesApiResponse>(
      '/v3/certificates',
      undefined,
      { skipVerification: true },
    );

    const body = response.data as Partial<DownloadCertificatesApiResponse> | null | undefined;
    const rawList = body?.data;
    if (!Array.isArray(rawList)) {
      throw new MalformedMessageException('平台证书响应格式无效：缺少 data 数组');
    }

    const decryptedCerts: DecryptedCertificate[] = rawList.map((rawCert) => {
      const cert = normalizePlatformCertificate(rawCert);
      const pem = this.decryptCertificate(cert.encryptCertificate);
      return {
        serialNo: cert.serialNo,
        effectiveTime: cert.effectiveTime,
        expireTime: cert.expireTime,
        certificatePem: pem,
      };
    });

    return {
      status: response.status,
      headers: response.headers,
      data: decryptedCerts,
    };
  }

  /**
   * 下载并更新本地平台证书缓存
   *
   * 下载最新的平台证书列表，解密后自动更新 CertificateManager 中的缓存
   * （同时写入 `effectiveTime` 与 `expireTime`，确保 `getNewestSerial()` 准确选择未过期最新证书）。
   *
   * @returns 更新后的证书列表
   */
  async downloadAndUpdate(): Promise<DecryptedCertificate[]> {
    const response = await this.downloadCertificates();

    for (const cert of response.data) {
      this.certificateManager.setPublicKey(cert.serialNo, cert.certificatePem, {
        effectiveTime: cert.effectiveTime,
        expireTime: cert.expireTime,
      });
    }

    return response.data;
  }

  /**
   * 使用 AES-256-GCM 解密证书内容
   */
  private decryptCertificate(encrypted: PlatformCertificate['encryptCertificate']): string {
    if (this.#apiV3Key === undefined) {
      return this.certificateManager.decryptAesGcm(
        encrypted.ciphertext,
        encrypted.associatedData,
        encrypted.nonce,
      );
    }

    const key = Buffer.from(this.#apiV3Key, 'utf-8');
    if (key.length !== 32) {
      throw new DecryptionException('APIv3 密钥无效，UTF-8 字节长度必须为 32 字节');
    }

    const ciphertextBuffer = Buffer.from(encrypted.ciphertext, 'base64');
    if (ciphertextBuffer.length <= 16) {
      throw new DecryptionException('证书密文长度无效，必须大于 16 字节（含 AuthTag）');
    }

    try {
      const authTag = ciphertextBuffer.subarray(-16);
      const encryptedData = ciphertextBuffer.subarray(0, -16);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(encrypted.nonce, 'utf-8'),
      );
      decipher.setAuthTag(authTag);
      decipher.setAAD(Buffer.from(encrypted.associatedData || '', 'utf-8'));

      const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
      return decrypted.toString('utf-8');
    } catch (error) {
      throw new DecryptionException(
        `平台证书解密失败: ${error instanceof Error ? error.message : '未知错误'}`,
      );
    }
  }

  /** 安全序列化，隐藏 APIv3 密钥 */
  toJSON(): Record<string, unknown> {
    return {
      certificates: this.certificateManager.toJSON(),
    };
  }

  [util.inspect.custom](): Record<string, unknown> {
    return this.toJSON();
  }
}
