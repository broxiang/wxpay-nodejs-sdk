import type { WxPayResponse, ListLoveFeastUserOrdersParams } from '../types/index.js';
import type { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 爱心餐服务（LoveFeast）
 *
 * 严格遵循微信支付爱心餐公益计划官方 API v3 规范：
 * - 查询爱心餐品牌信息：`GET /v3/lovefeast/brands/{brand_id}`
 * - 查询用户捐赠单列表：`GET /v3/lovefeast/users/{openid}/orders/brand-id/{brand_id}`
 * - 查询用户捐赠单详情：`GET /v3/lovefeast/users/{openid}/orders/out-trade-no/{out_trade_no}`
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012064295
 */
export class LoveFeastService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 查询爱心餐品牌信息
   *
   * @param brandId - 品牌ID
   */
  async getBrand(brandId: string): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(`/v3/lovefeast/brands/${encodePathSegment(brandId)}`);
  }

  /**
   * 查询用户在指定品牌下的爱心餐捐赠单列表
   *
   * @param openid - 用户在商户 AppID 下的唯一标识
   * @param brandId - 品牌ID
   * @param params - 分页参数（offset / limit）
   */
  async listUserOrders(
    openid: string,
    brandId: string,
    params?: ListLoveFeastUserOrdersParams,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/lovefeast/users/${encodePathSegment(openid)}/orders/brand-id/${encodePathSegment(brandId)}`,
      params as Record<string, unknown> | undefined,
    );
  }

  /**
   * 查询用户的单笔爱心餐捐赠单详情
   *
   * @param openid - 用户在商户 AppID 下的唯一标识
   * @param outTradeNo - 商户订单号
   */
  async getUserOrder(
    openid: string,
    outTradeNo: string,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/lovefeast/users/${encodePathSegment(openid)}/orders/out-trade-no/${encodePathSegment(outTradeNo)}`,
    );
  }
}
