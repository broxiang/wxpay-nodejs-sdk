import crypto from 'node:crypto';
import util from 'node:util';
import type { PlatformCertificate, RawPlatformCertificate } from '../types/index.js';
import { DecryptionException } from '../utils/exceptions.js';

/**
 * 自动更新配置选项
 */
export interface AutoUpdateOptions {
  /** 更新间隔（毫秒），默认 60 分钟 */
  intervalMs?: number;
  /** 更新失败时的回调 */
  onError?: (error: Error) => void;
  /** 更新成功时的回调 */
  onSuccess?: (serialNos: string[]) => void;
}

/** 兼容 camelCase 与官方 API snake_case 的平台证书输入 */
export type PlatformCertificateInput = PlatformCertificate | RawPlatformCertificate;

/**
 * 归一化平台证书字段（同时兼容官方 API snake_case 与 SDK camelCase 格式）
 */
export function normalizePlatformCertificate(input: PlatformCertificateInput): PlatformCertificate {
  if ('serial_no' in input) {
    return {
      serialNo: input.serial_no,
      effectiveTime: input.effective_time,
      expireTime: input.expire_time,
      encryptCertificate: {
        algorithm: input.encrypt_certificate.algorithm,
        nonce: input.encrypt_certificate.nonce,
        associatedData: input.encrypt_certificate.associated_data ?? '',
        ciphertext: input.encrypt_certificate.ciphertext,
      },
    };
  }
  return input;
}

/**
 * 微信支付平台证书管理器
 *
 * 支持三种验签模式：
 * - 微信支付公钥模式（推荐）：通过 wxpayPublicKeyId + wxpayPublicKey 配置微信支付公钥
 * - 平台证书模式：通过 platformCertificates / CertificateService 维护平台证书
 * - 组合验签模式：同时配置两者，按 Wechatpay-Serial 精确路由（用于平台证书→公钥灰度迁移期）
 *
 * apiV3Key 使用真正的 ES 私有字段存储，避免在日志/序列化时泄露。
 */
export class CertificateManager {
  /** 平台证书缓存 Map<序列号, 证书信息> */
  private certificates = new Map<string, PlatformCertificate>();

  /** 微信支付公钥（PEM 格式），支持公钥模式 */
  private wxpayPublicKey: string | null = null;

  /** 微信支付公钥ID */
  private wxpayPublicKeyId: string | null = null;

  /** API V3 密钥（ES 真正私有字段，防止 console.log / JSON.stringify 泄露） */
  readonly #apiV3Key: string;

  /** 自动更新定时器 */
  private autoUpdateTimer: ReturnType<typeof setInterval> | null = null;

  constructor(apiV3Key: string, certificates?: PlatformCertificateInput[]) {
    this.#apiV3Key = apiV3Key;
    if (certificates) {
      this.updateCertificates(certificates);
    }
  }

  /**
   * 获取证书序列号列表
   */
  get serialNos(): string[] {
    return Array.from(this.certificates.keys());
  }

  /**
   * 获取最新的有效证书序列号或微信支付公钥 ID
   *
   * 优先返回微信支付公钥 ID（公钥模式）；
   * 平台证书模式下，优先从尚未过期的证书中选择 expireTime 最晚（最新签发）的证书序列号；
   * 若所有证书均已过期或无法解析时间，则回退返回最新的一张。
   *
   * @returns 序列号字符串，无配置时返回 undefined
   */
  getNewestSerial(): string | undefined {
    if (this.wxpayPublicKeyId) {
      return this.wxpayPublicKeyId;
    }

    const certs = Array.from(this.certificates.values());
    if (certs.length === 0) {
      return undefined;
    }

    const nowMs = Date.now();
    const validCerts = certs.filter((c) => {
      const expireMs = Date.parse(c.expireTime);
      return Number.isNaN(expireMs) || expireMs > nowMs;
    });

    const candidates = validCerts.length > 0 ? validCerts : certs;
    candidates.sort((a, b) => {
      const expireA = Date.parse(a.expireTime);
      const expireB = Date.parse(b.expireTime);
      if (!Number.isNaN(expireA) && !Number.isNaN(expireB) && expireA !== expireB) {
        return expireB - expireA;
      }
      const effA = Date.parse(a.effectiveTime);
      const effB = Date.parse(b.effectiveTime);
      if (!Number.isNaN(effA) && !Number.isNaN(effB)) {
        return effB - effA;
      }
      return 0;
    });

    return candidates[0]?.serialNo;
  }

  /**
   * 设置微信支付公钥（公钥模式）
   *
   * @param publicKeyId - 微信支付公钥ID（从商户平台获取，通常以 PUB_KEY_ID_ 开头）
   * @param publicKey - PEM 格式的微信支付公钥
   */
  setWxPayPublicKey(publicKeyId: string, publicKey: string): void {
    this.wxpayPublicKeyId = publicKeyId;
    this.wxpayPublicKey = publicKey;
  }

  /**
   * 获取用于验签的公钥（严格匹配序列号，遵循官方 CombinedVerifier 规范）
   *
   * - 若 serialNo 与已配置的 wxpayPublicKeyId 精确匹配，返回微信支付公钥
   * - 否则按 serialNo 查找平台证书并解密返回其 PEM 公钥
   * - 严禁对未知 PUB_KEY_ID 或未知平台证书序列号进行盲目回退
   *
   * @param serialNo - 证书序列号或公钥 ID
   * @returns PEM 格式的公钥/证书，不存在或解密失败则返回 null
   */
  getPublicKey(serialNo: string): string | null {
    // 严格匹配已配置的微信支付公钥 ID
    if (this.wxpayPublicKey && this.wxpayPublicKeyId === serialNo) {
      return this.wxpayPublicKey;
    }

    // PUB_KEY_ID_ 前缀但与已配置 ID 不匹配时，拒绝盲目回退
    if (serialNo.startsWith('PUB_KEY_ID_')) {
      return null;
    }

    const cert = this.certificates.get(serialNo);
    if (!cert) {
      return null;
    }

    const { ciphertext, nonce, associatedData, algorithm } = cert.encryptCertificate;

    // 已解密后的明文公钥/证书
    if (algorithm === 'RAW_PUBLIC_KEY') {
      return Buffer.from(ciphertext, 'base64').toString('utf-8');
    }

    try {
      return this.decryptAesGcm(ciphertext, associatedData, nonce);
    } catch {
      return null;
    }
  }

  /**
   * 使用内部 APIv3 密钥解密 AES-256-GCM 密文（供 CertificateService 等内部协作使用）
   */
  decryptAesGcm(ciphertext: string, associatedData: string | undefined, nonce: string): string {
    if (!ciphertext) {
      throw new DecryptionException('证书密文(ciphertext)不能为空');
    }
    if (!nonce) {
      throw new DecryptionException('证书随机串(nonce)不能为空');
    }

    const key = Buffer.from(this.#apiV3Key, 'utf-8');
    if (key.length !== 32) {
      throw new DecryptionException('APIv3 密钥无效，UTF-8 字节长度必须为 32 字节');
    }

    const ciphertextBuffer = Buffer.from(ciphertext, 'base64');
    if (ciphertextBuffer.length <= 16) {
      throw new DecryptionException('密文长度无效，必须大于 16 字节（含 16 字节 AuthTag）');
    }

    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'utf-8'));

      decipher.setAAD(Buffer.from(associatedData ?? '', 'utf-8'));
      decipher.setAuthTag(ciphertextBuffer.subarray(-16));

      const encryptedData = ciphertextBuffer.subarray(0, -16);
      const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
      return decrypted.toString('utf-8');
    } catch (error) {
      throw new DecryptionException(
        `AES-256-GCM 解密失败: ${error instanceof Error ? error.message : '未知错误'}`,
      );
    }
  }

  /**
   * 判断当前是否为组合验签模式
   *
   * 当同时配置了微信支付公钥和平台证书时，返回 true。
   * 组合模式用于平台证书→微信支付公钥的灰度迁移期间。
   */
  isCombinedMode(): boolean {
    return this.wxpayPublicKey !== null && this.certificates.size > 0;
  }

  /**
   * 更新平台证书（同时支持官方 snake_case 与 SDK camelCase 格式）
   */
  updateCertificates(certificates: PlatformCertificateInput[]): void {
    for (const rawCert of certificates) {
      const cert = normalizePlatformCertificate(rawCert);
      this.certificates.set(cert.serialNo, cert);
    }
  }

  /**
   * 直接设置证书公钥（用于已解密后的证书）
   *
   * @param serialNo - 证书序列号
   * @param publicKey - PEM 格式的公钥或证书
   * @param meta - 可选的生效/过期时间元数据（用于选择最新证书）
   */
  setPublicKey(
    serialNo: string,
    publicKey: string,
    meta?: { effectiveTime?: string; expireTime?: string },
  ): void {
    const cert: PlatformCertificate = {
      serialNo,
      effectiveTime: meta?.effectiveTime ?? new Date().toISOString(),
      expireTime: meta?.expireTime ?? new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
      encryptCertificate: {
        algorithm: 'RAW_PUBLIC_KEY',
        nonce: '',
        associatedData: '',
        ciphertext: Buffer.from(publicKey, 'utf-8').toString('base64'),
      },
    };
    this.certificates.set(serialNo, cert);
  }

  /**
   * 清空证书缓存
   */
  clear(): void {
    this.certificates.clear();
    this.wxpayPublicKey = null;
    this.wxpayPublicKeyId = null;
  }

  /**
   * 启动自动更新
   *
   * 定期调用更新函数刷新平台证书，定时器默认调用 unref() 避免阻塞进程退出。
   */
  startAutoUpdate(
    updateFn: () => Promise<Map<string, string>>,
    options?: AutoUpdateOptions,
  ): () => void {
    const intervalMs = options?.intervalMs ?? 60 * 60 * 1000;

    this.stopAutoUpdate();

    const doUpdate = async () => {
      try {
        const certs = await updateFn();
        for (const [serialNo, publicKey] of certs) {
          this.setPublicKey(serialNo, publicKey);
        }
        options?.onSuccess?.(Array.from(certs.keys()));
      } catch (error) {
        options?.onError?.(error instanceof Error ? error : new Error(String(error)));
      }
    };

    void doUpdate();

    this.autoUpdateTimer = setInterval(() => {
      void doUpdate();
    }, intervalMs);
    this.autoUpdateTimer.unref();

    return () => {
      this.stopAutoUpdate();
    };
  }

  /**
   * 停止自动更新
   */
  stopAutoUpdate(): void {
    if (this.autoUpdateTimer) {
      clearInterval(this.autoUpdateTimer);
      this.autoUpdateTimer = null;
    }
  }

  /** 安全序列化，防止敏感密钥泄露 */
  toJSON(): Record<string, unknown> {
    return {
      wxpayPublicKeyId: this.wxpayPublicKeyId,
      certificateCount: this.certificates.size,
      serialNos: this.serialNos,
      combinedMode: this.isCombinedMode(),
    };
  }

  /** 自定义 Node.js util.inspect 输出，隐藏敏感字段 */
  [util.inspect.custom](): Record<string, unknown> {
    return this.toJSON();
  }
}
