import type {
  WxPayResponse,
  UseBusifavorCouponRequest,
  ReturnBusifavorCouponRequest,
  DeactivateBusifavorCouponRequest,
  UpdateBusifavorStockBudgetRequest,
  AssociateBusifavorOrderRequest,
} from '../types/index.js';
import type { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 商家券服务（Busifavor）
 *
 * 严格遵循微信支付商家券官方 API v3 规范：
 * - 创建商家券批次：`POST /v3/marketing/busifavor/stocks`
 * - 查询商家券批次详情：`GET /v3/marketing/busifavor/stocks/{stock_id}`
 * - 核销用户券：`POST /v3/marketing/busifavor/coupons/use`
 * - 根据过滤条件查询用户券：`GET /v3/marketing/busifavor/users/{openid}/coupons`
 * - 查询用户单张券详情：`GET /v3/marketing/busifavor/users/{openid}/coupons/{coupon_code}/appids/{appid}`
 * - 申请退券：`POST /v3/marketing/busifavor/coupons/return`
 * - 使券失效：`POST /v3/marketing/busifavor/coupons/deactivate`
 * - 修改批次预算：`PATCH /v3/marketing/busifavor/stocks/{stock_id}/budget`
 * - 关联订单信息：`POST /v3/marketing/busifavor/coupons/associate`
 * - 取消关联订单信息：`POST /v3/marketing/busifavor/coupons/disassociate`
 *
 * 注意：商家券面向用户的领券发券通过小程序发券插件或 H5 发券链接（见 `buildH5CouponUrl`）完成。
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012084079
 */
export class MerchantExclusiveCouponService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 创建商家券批次
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838237
   */
  async createCouponStock(
    request: Record<string, unknown>,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/marketing/busifavor/stocks', request);
  }

  /**
   * 查询商家券批次详情
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838251
   */
  async queryCouponStock(stockId: string): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(`/v3/marketing/busifavor/stocks/${encodePathSegment(stockId)}`);
  }

  /**
   * 核销用户商家券
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838259
   */
  async useCoupon(
    request: UseBusifavorCouponRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/marketing/busifavor/coupons/use', request);
  }

  /**
   * 根据过滤条件查询用户商家券列表
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838267
   */
  async queryUserCoupons(
    openid: string,
    params: {
      appid: string;
      stock_id?: string;
      coupon_state?: 'SENDED' | 'USED' | 'EXPIRED';
      creator_merchant?: string;
      belong_merchant?: string;
      sender_merchant?: string;
      offset?: number;
      limit?: number;
    },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/marketing/busifavor/users/${encodePathSegment(openid)}/coupons`,
      params,
    );
  }

  /**
   * 查询用户单张商家券详情
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838274
   */
  async queryUserCoupon(
    openid: string,
    couponCode: string,
    appid: string,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/marketing/busifavor/users/${encodePathSegment(openid)}/coupons/${encodePathSegment(couponCode)}/appids/${encodePathSegment(appid)}`,
    );
  }

  /**
   * 申请退券
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838343
   */
  async returnCoupon(
    request: ReturnBusifavorCouponRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/marketing/busifavor/coupons/return', request);
  }

  /**
   * 使券失效
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838353
   */
  async deactivateCoupon(
    request: DeactivateBusifavorCouponRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/marketing/busifavor/coupons/deactivate', request);
  }

  /**
   * 修改批次预算
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838314
   */
  async updateStockBudget(
    stockId: string,
    request: UpdateBusifavorStockBudgetRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.patch(
      `/v3/marketing/busifavor/stocks/${encodePathSegment(stockId)}/budget`,
      request,
    );
  }

  /**
   * 关联订单信息
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838282
   */
  async associateOrder(
    request: AssociateBusifavorOrderRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/marketing/busifavor/coupons/associate', request);
  }

  /**
   * 取消关联订单信息
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012838292
   */
  async disassociateOrder(
    request: AssociateBusifavorOrderRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/marketing/busifavor/coupons/disassociate', request);
  }
}
