import crypto from 'node:crypto';
import util from 'node:util';
import { verifySignature } from '../utils/sign.js';
import {
  DecryptionException,
  MalformedMessageException,
  ValidationException,
} from '../utils/exceptions.js';
import type {
  CallbackNotification,
  CallbackHeaders,
  TransactionCallbackData,
  CombineTransactionCallbackData,
  RefundCallbackData,
  ProfitSharingCallbackData,
  PayScoreUserConfirmCallbackData,
  PayScoreUserPaidCallbackData,
  PayScoreRefundCallbackData,
  ParkingEntryStatusCallbackData,
  ParkingTransactionCallbackData,
  MerchantTransferCallbackData,
  MerchantTransferAuthorizationCallbackData,
  CouponUseCallbackData,
  ComplaintCallbackData,
  MedInsSuccessCallbackData,
  MedInsRefundCallbackData,
  BusinessCircleAuthorizeCallbackData,
  BusinessCircleTransactionCallbackData,
  BusinessCircleRefundCallbackData,
} from '../types/index.js';
import { CertificateManager } from '../core/certificate.js';

/**
 * 回调通知解密后的结果
 */
export interface DecryptedCallback<T = unknown> {
  /** 通知ID */
  id: string;
  /** 通知创建时间 */
  create_time: string;
  /** 通知类型 */
  event_type: string;
  /** 通知数据类型 */
  resource_type: string;
  /** 回调摘要 */
  summary: string;
  /** 解密后的业务数据 */
  data: T;
}

/**
 * 支持的签名类型
 */
export type SignatureType = string;

/** 已知的签名类型常量 */
const SUPPORTED_SIGNATURE_TYPES = new Set(['WECHATPAY2-SHA256-RSA2048']);

/** 默认签名类型 */
const DEFAULT_SIGNATURE_TYPE = 'WECHATPAY2-SHA256-RSA2048';

/** 已知的加密算法常量 */
const SUPPORTED_ALGORITHMS = new Set(['AEAD_AES_256_GCM']);

/** 微信支付验签探测压测签名特征前缀，必须拒绝 */
const SIGN_TEST_PREFIX = 'WECHATPAY/SIGNTEST/';

/**
 * 将请求头键名统一归一化为小写，兼容 Express/Koa/Fastify/Fetch 等不同框架
 */
function normalizeHeaders(headers: CallbackHeaders): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === 'string') {
      result[key.toLowerCase()] = value;
    } else if (Array.isArray(value) && typeof value[0] === 'string') {
      result[key.toLowerCase()] = value[0];
    }
  }
  return result;
}

/**
 * 微信支付回调通知处理器
 *
 * 负责验证回调签名并解密回调通知中的业务数据：
 * - 自动归一化大小写 HTTP 请求头
 * - 严格校验 Wechatpay-Serial / Signature / Timestamp / Nonce / Signature-Type
 * - 主动拒绝 `WECHATPAY/SIGNTEST/` 探测流量
 * - 使用 ES 私有字段保护 APIv3 密钥，防止日志序列化泄露
 * - 统一抛出类型化异常（ValidationException / DecryptionException / MalformedMessageException）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012791861
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012075249
 */
export class CallbackHandler {
  readonly #apiV3Key: string;
  private readonly certificates: CertificateManager;

  constructor(apiV3Key: string, certificates: CertificateManager) {
    this.#apiV3Key = apiV3Key;
    this.certificates = certificates;
  }

  /**
   * 验证回调通知签名
   *
   * 使用微信支付平台公钥或微信支付公钥验证回调通知签名。
   * 支持大小写不敏感请求头及 `Wechatpay-Signature-Type` 头校验。
   *
   * @param headers - 回调请求头
   * @param body - 回调请求体（原始 JSON 字符串）
   * @returns 签名验证是否通过
   * @throws ValidationException 必填请求头缺失、探测签名、签名类型不支持或找不到对应证书时
   */
  verifySignature(headers: CallbackHeaders, body: string): boolean {
    const normalized = normalizeHeaders(headers);

    const serialNo = normalized['wechatpay-serial'];
    const signature = normalized['wechatpay-signature'];
    const timestamp = normalized['wechatpay-timestamp'];
    const nonce = normalized['wechatpay-nonce'];

    if (!serialNo) {
      throw new ValidationException('回调头 wechatpay-serial 不能为空');
    }
    if (!signature) {
      throw new ValidationException('回调头 wechatpay-signature 不能为空');
    }
    if (!timestamp) {
      throw new ValidationException('回调头 wechatpay-timestamp 不能为空');
    }
    if (!nonce) {
      throw new ValidationException('回调头 wechatpay-nonce 不能为空');
    }

    if (signature.startsWith(SIGN_TEST_PREFIX)) {
      throw new ValidationException('检测到微信支付验签探测请求（WECHATPAY/SIGNTEST/），已拒绝');
    }

    const signatureType = normalized['wechatpay-signature-type'] ?? DEFAULT_SIGNATURE_TYPE;
    if (!SUPPORTED_SIGNATURE_TYPES.has(signatureType)) {
      throw new ValidationException(`不支持的签名类型: ${signatureType}`);
    }

    const publicKey = this.certificates.getPublicKey(serialNo);
    if (!publicKey) {
      throw new ValidationException(`未找到序列号为 ${serialNo} 的平台证书，请确保已配置平台证书`);
    }

    return verifySignature(body, signature, timestamp, nonce, publicKey);
  }

  /**
   * 解密回调通知中的业务数据
   *
   * 使用 AES-256-GCM 算法和 API V3 密钥解密 `resource.ciphertext`。
   *
   * @param notification - 回调通知 JSON 对象
   * @returns 解密后的业务数据
   * @throws MalformedMessageException 通知结构无效或解密后非 JSON 对象时
   * @throws DecryptionException 算法不支持或 AES-256-GCM 解密失败时
   */
  decryptNotification<T = unknown>(notification: CallbackNotification): DecryptedCallback<T> {
    const maybeNotification = notification as Partial<CallbackNotification> | null | undefined;
    if (
      !maybeNotification ||
      typeof maybeNotification !== 'object' ||
      !maybeNotification.resource
    ) {
      throw new MalformedMessageException('回调通知缺少 resource 字段');
    }

    const { resource } = maybeNotification;

    if (!resource.algorithm) {
      throw new MalformedMessageException('回调通知 resource 缺少 algorithm 字段');
    }
    if (!resource.ciphertext) {
      throw new MalformedMessageException('回调通知 resource 缺少 ciphertext 字段');
    }
    if (!resource.nonce) {
      throw new MalformedMessageException('回调通知 resource 缺少 nonce 字段');
    }

    if (!SUPPORTED_ALGORITHMS.has(resource.algorithm)) {
      throw new DecryptionException(`不支持的加密算法: ${resource.algorithm}`);
    }

    const plaintext = this.aesGcmDecrypt(
      resource.ciphertext,
      resource.associated_data ?? '',
      resource.nonce,
    );

    let parsed: unknown;
    try {
      parsed = JSON.parse(plaintext);
    } catch (error) {
      throw new MalformedMessageException(
        `回调数据 JSON 解析失败: ${error instanceof Error ? error.message : '未知错误'}`,
      );
    }

    if (parsed === null || parsed === undefined || typeof parsed !== 'object') {
      throw new MalformedMessageException(`回调数据格式无效: 期望对象，实际为 ${typeof parsed}`);
    }

    const data = parsed as T;

    return {
      id: notification.id,
      create_time: notification.create_time,
      event_type: notification.event_type,
      resource_type: notification.resource_type,
      summary: notification.summary,
      data,
    };
  }

  /**
   * 处理回调通知（验证签名 + 解密数据）
   *
   * @param headers - 回调请求头
   * @param body - 回调请求体（原始 JSON 字符串）
   * @returns 解密后的回调数据
   */
  process<T = unknown>(headers: CallbackHeaders, body: string): DecryptedCallback<T> {
    const valid = this.verifySignature(headers, body);
    if (!valid) {
      throw new ValidationException('回调通知签名验证失败');
    }

    let notification: CallbackNotification;
    try {
      notification = JSON.parse(body) as CallbackNotification;
    } catch (error) {
      throw new MalformedMessageException(
        `回调请求体 JSON 解析失败: ${error instanceof Error ? error.message : '未知错误'}`,
      );
    }

    return this.decryptNotification<T>(notification);
  }

  /** 处理支付成功回调通知 */
  processTransactionCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<TransactionCallbackData> {
    return this.process<TransactionCallbackData>(headers, body);
  }

  /** 处理退款回调通知 */
  processRefundCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<RefundCallbackData> {
    return this.process<RefundCallbackData>(headers, body);
  }

  /**
   * 处理分账动账回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012289679
   */
  processProfitSharingCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<ProfitSharingCallbackData> {
    return this.process<ProfitSharingCallbackData>(headers, body);
  }

  /**
   * 处理支付分用户确认订单回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587953
   */
  processPayScoreUserConfirmCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<PayScoreUserConfirmCallbackData> {
    return this.process<PayScoreUserConfirmCallbackData>(headers, body);
  }

  /**
   * 处理支付分支付成功回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587960
   */
  processPayScoreUserPaidCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<PayScoreUserPaidCallbackData> {
    return this.process<PayScoreUserPaidCallbackData>(headers, body);
  }

  /**
   * 处理停车入场状态变更回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012284177
   */
  processParkingEntryStatusCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<ParkingEntryStatusCallbackData> {
    return this.process<ParkingEntryStatusCallbackData>(headers, body);
  }

  /**
   * 处理停车订单支付结果回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012284311
   */
  processParkingTransactionCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<ParkingTransactionCallbackData> {
    return this.process<ParkingTransactionCallbackData>(headers, body);
  }

  /**
   * 处理停车退款结果回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012083103
   */
  processParkingRefundCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<RefundCallbackData> {
    return this.process<RefundCallbackData>(headers, body);
  }

  /**
   * 处理代金券核销事件回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012285250
   */
  processCouponUseCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<CouponUseCallbackData> {
    return this.process<CouponUseCallbackData>(headers, body);
  }

  /**
   * 处理合单支付成功回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4013421231
   */
  processCombineTransactionCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<CombineTransactionCallbackData> {
    return this.process<CombineTransactionCallbackData>(headers, body);
  }

  /**
   * 处理商家转账状态变更回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012712115
   */
  processMerchantTransferCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<MerchantTransferCallbackData> {
    return this.process<MerchantTransferCallbackData>(headers, body);
  }

  /**
   * 处理免确认收款授权变更回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4014512908
   */
  processMerchantTransferAuthorizationCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<MerchantTransferAuthorizationCallbackData> {
    return this.process<MerchantTransferAuthorizationCallbackData>(headers, body);
  }

  /**
   * 处理支付分退款结果回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587976
   */
  processPayScoreRefundCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<PayScoreRefundCallbackData> {
    return this.process<PayScoreRefundCallbackData>(headers, body);
  }

  /**
   * 处理消费者投诉通知回调
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012289719
   */
  processComplaintCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<ComplaintCallbackData> {
    return this.process<ComplaintCallbackData>(headers, body);
  }

  /**
   * 处理医保支付成功回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781502
   */
  processMedInsSuccessCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<MedInsSuccessCallbackData> {
    return this.process<MedInsSuccessCallbackData>(headers, body);
  }

  /**
   * 处理医保退款回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781502
   */
  processMedInsRefundCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<MedInsRefundCallbackData> {
    return this.process<MedInsRefundCallbackData>(headers, body);
  }

  /**
   * 处理商圈会员积分服务授权结果回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012285836
   */
  processBusinessCircleAuthorizeCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<BusinessCircleAuthorizeCallbackData> {
    return this.process<BusinessCircleAuthorizeCallbackData>(headers, body);
  }

  /**
   * 处理商圈会员场内支付结果回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012285856
   */
  processBusinessCircleTransactionCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<BusinessCircleTransactionCallbackData> {
    return this.process<BusinessCircleTransactionCallbackData>(headers, body);
  }

  /**
   * 处理商圈会员场内退款结果回调通知
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012285869
   */
  processBusinessCircleRefundCallback(
    headers: CallbackHeaders,
    body: string,
  ): DecryptedCallback<BusinessCircleRefundCallbackData> {
    return this.process<BusinessCircleRefundCallbackData>(headers, body);
  }

  /**
   * AES-256-GCM 解密
   */
  private aesGcmDecrypt(ciphertext: string, associatedData: string, nonce: string): string {
    if (!ciphertext) {
      throw new DecryptionException('密文(ciphertext)不能为空');
    }
    if (!nonce) {
      throw new DecryptionException('随机串(nonce)不能为空');
    }

    const key = Buffer.from(this.#apiV3Key, 'utf-8');
    if (key.length !== 32) {
      throw new DecryptionException('APIv3 密钥无效，UTF-8 字节长度必须为 32 个字节');
    }

    const ciphertextBuffer = Buffer.from(ciphertext, 'base64');
    if (ciphertextBuffer.length <= 16) {
      throw new DecryptionException('密文长度无效，必须大于 16 字节（含 AuthTag）');
    }

    try {
      const authTag = ciphertextBuffer.subarray(-16);
      const encryptedData = ciphertextBuffer.subarray(0, -16);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'utf-8'));

      decipher.setAuthTag(authTag);
      decipher.setAAD(Buffer.from(associatedData, 'utf-8'));

      const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
      return decrypted.toString('utf-8');
    } catch (error) {
      throw new DecryptionException(
        `回调数据 AES-256-GCM 解密失败: ${error instanceof Error ? error.message : '未知错误'}`,
      );
    }
  }

  /** 安全序列化，隐藏 APIv3 密钥 */
  toJSON(): Record<string, unknown> {
    return {
      certificates: this.certificates.toJSON(),
    };
  }

  [util.inspect.custom](): Record<string, unknown> {
    return this.toJSON();
  }
}
