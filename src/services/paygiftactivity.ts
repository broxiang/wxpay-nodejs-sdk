import type {
  WxPayResponse,
  CreatePayGiftActivityRequest,
  CreatePayGiftActivityResponse,
  QueryPayGiftActivitiesParams,
  QueryPayGiftActivitiesResponse,
  QueryPayGiftActivityResponse,
  GetPayGiftActivityMerchantsResponse,
  AddPayGiftActivityMerchantsRequest,
  DeletePayGiftActivityMerchantsRequest,
  PayGiftActivityMerchantsMutationResponse,
  GetPayGiftActivityGoodsResponse,
} from '../types/index.js';
import { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 支付有礼服务
 *
 * 严格遵循微信支付支付有礼官方 API v3 规范：
 * - 创建全场满额送活动：`POST /v3/marketing/paygiftactivity/unique-threshold-activity`
 * - 获取活动详情：`GET /v3/marketing/paygiftactivity/activities/{activity_id}`
 * - 获取活动列表：`GET /v3/marketing/paygiftactivity/activities`
 * - 终止活动：`POST /v3/marketing/paygiftactivity/activities/{activity_id}/terminate`
 * - 获取活动发券商户号：`GET /v3/marketing/paygiftactivity/activities/{activity_id}/merchants`
 * - 新增活动发券商户号：`POST /v3/marketing/paygiftactivity/activities/{activity_id}/merchants/add`
 * - 删除活动发券商户号：`POST /v3/marketing/paygiftactivity/activities/{activity_id}/merchants/delete`
 * - 获取活动指定商品列表：`GET /v3/marketing/paygiftactivity/activities/{activity_id}/goods`
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012487898
 */
export class PayGiftActivityService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 创建全场满额送活动
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012487898
   */
  async create(
    request: CreatePayGiftActivityRequest,
  ): Promise<WxPayResponse<CreatePayGiftActivityResponse>> {
    return this.client.post<CreatePayGiftActivityResponse>(
      '/v3/marketing/paygiftactivity/unique-threshold-activity',
      request,
    );
  }

  /**
   * 获取活动详情
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012487971
   */
  async get(activityId: string): Promise<WxPayResponse<QueryPayGiftActivityResponse>> {
    return this.client.get<QueryPayGiftActivityResponse>(
      `/v3/marketing/paygiftactivity/activities/${encodePathSegment(activityId)}`,
    );
  }

  /**
   * 获取支付有礼活动列表
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012489126
   */
  async list(
    params?: QueryPayGiftActivitiesParams,
  ): Promise<WxPayResponse<QueryPayGiftActivitiesResponse>> {
    const queryParams: Record<string, string | number | boolean | undefined> = {};
    if (params?.activity_state) {
      queryParams['activity_state'] = params.activity_state;
    }
    if (params?.limit !== undefined) {
      queryParams['limit'] = params.limit;
    }
    if (params?.offset !== undefined) {
      queryParams['offset'] = params.offset;
    }
    return this.client.get<QueryPayGiftActivitiesResponse>(
      '/v3/marketing/paygiftactivity/activities',
      queryParams,
    );
  }

  /**
   * 终止活动
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012466523
   */
  async terminate(activityId: string): Promise<WxPayResponse> {
    return this.client.post(
      `/v3/marketing/paygiftactivity/activities/${encodePathSegment(activityId)}/terminate`,
    );
  }

  /**
   * 获取活动发券商户号
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012466149
   */
  async getMerchants(
    activityId: string,
    params?: { offset?: number; limit?: number },
  ): Promise<WxPayResponse<GetPayGiftActivityMerchantsResponse>> {
    return this.client.get<GetPayGiftActivityMerchantsResponse>(
      `/v3/marketing/paygiftactivity/activities/${encodePathSegment(activityId)}/merchants`,
      params,
    );
  }

  /**
   * 新增活动发券商户号
   *
   * @param activityId - 活动ID
   * @param request - 包含 `merchant_id_list` 和幂等单号 `add_request_no`
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012466671
   */
  async addMerchant(
    activityId: string,
    request: AddPayGiftActivityMerchantsRequest,
  ): Promise<WxPayResponse<PayGiftActivityMerchantsMutationResponse>> {
    return this.client.post<PayGiftActivityMerchantsMutationResponse>(
      `/v3/marketing/paygiftactivity/activities/${encodePathSegment(activityId)}/merchants/add`,
      request,
    );
  }

  /**
   * 删除活动发券商户号
   *
   * @param activityId - 活动ID
   * @param request - 包含 `merchant_id_list` 和幂等单号 `delete_request_no`
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012466787
   */
  async deleteMerchant(
    activityId: string,
    request: DeletePayGiftActivityMerchantsRequest,
  ): Promise<WxPayResponse<PayGiftActivityMerchantsMutationResponse>> {
    return this.client.post<PayGiftActivityMerchantsMutationResponse>(
      `/v3/marketing/paygiftactivity/activities/${encodePathSegment(activityId)}/merchants/delete`,
      request,
    );
  }

  /**
   * 获取活动指定商品列表
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012466448
   */
  async getGoods(
    activityId: string,
    params?: { offset?: number; limit?: number },
  ): Promise<WxPayResponse<GetPayGiftActivityGoodsResponse>> {
    return this.client.get<GetPayGiftActivityGoodsResponse>(
      `/v3/marketing/paygiftactivity/activities/${encodePathSegment(activityId)}/goods`,
      params,
    );
  }
}
