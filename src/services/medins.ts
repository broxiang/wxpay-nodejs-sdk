import type {
  WxPayResponse,
  CreateMedInsOrderRequest,
  MedInsOrderResponse,
  NotifyMedInsRefundRequest,
} from '../types/index.js';
import { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 医保支付服务
 *
 * 严格遵循微信支付医保自费混合支付官方 API v3 规范：
 * - 医保自费混合收款下单：`POST /v3/med-ins/orders`
 * - 使用混合订单号查询订单：`GET /v3/med-ins/orders/mix-trade-no/{mix_trade_no}`
 * - 使用商户订单号查询订单：`GET /v3/med-ins/orders/out-trade-no/{out_trade_no}`
 * - 医保退款通知：`POST /v3/med-ins/refunds/notify`
 *
 * 注意：`payer` 和 `relative` 中的敏感字段（如姓名、证件摘要）需使用微信支付公钥加密。
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781466
 */
export class MedInsService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 医保自费混合收款下单
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781466
   */
  async createOrder(
    request: CreateMedInsOrderRequest,
  ): Promise<WxPayResponse<MedInsOrderResponse>> {
    return this.client.post<MedInsOrderResponse>('/v3/med-ins/orders', request);
  }

  /**
   * 使用医保自费混合订单号查看下单结果
   *
   * @param mixTradeNo - 医保自费混合订单号
   * @param params - 可选查询参数（如服务商场景下的 `sub_mchid`）
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781479
   */
  async queryByMixTradeNo(
    mixTradeNo: string,
    params?: { sub_mchid?: string },
  ): Promise<WxPayResponse<MedInsOrderResponse>> {
    return this.client.get<MedInsOrderResponse>(
      `/v3/med-ins/orders/mix-trade-no/${encodePathSegment(mixTradeNo)}`,
      params,
    );
  }

  /**
   * 使用商户订单号查看下单结果
   *
   * @param outTradeNo - 商户订单号
   * @param params - 可选查询参数（如服务商场景下的 `sub_mchid`）
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781490
   */
  async queryByOutTradeNo(
    outTradeNo: string,
    params?: { sub_mchid?: string },
  ): Promise<WxPayResponse<MedInsOrderResponse>> {
    return this.client.get<MedInsOrderResponse>(
      `/v3/med-ins/orders/out-trade-no/${encodePathSegment(outTradeNo)}`,
      params,
    );
  }

  /**
   * 通知微信医保后台退款结果
   *
   * @param request - 医保退款通知参数
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781502
   */
  async notifyRefund(
    request: NotifyMedInsRefundRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post<Record<string, unknown>>('/v3/med-ins/refunds/notify', request);
  }
}
