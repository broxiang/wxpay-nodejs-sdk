import type {
  WxPayResponse,
  ChangeGoldPlanStatusRequest,
  ChangeCustomPageStatusRequest,
  SetAdvertisingIndustryFilterRequest,
  GoldPlanAdvertisingShowRequest,
  GoldPlanStatusResponse,
} from '../types/index.js';
import type { WxPayClient } from '../core/client.js';

/**
 * 点金计划服务（GoldPlan）
 *
 * 严格遵循微信支付服务商点金计划官方 API v3 规范：
 * - 点金计划管理：`POST /v3/goldplan/merchants/changegoldplanstatus`
 * - 商家小票管理：`POST /v3/goldplan/merchants/changecustompagestatus`
 * - 同业过滤标签管理：`POST /v3/goldplan/merchants/set-advertising-industry-filter`
 * - 开通广告展示：`POST /v3/goldplan/merchants/open-advertising-show`
 * - 关闭广告展示：`POST /v3/goldplan/merchants/close-advertising-show`
 *
 * @see https://pay.weixin.qq.com/doc/v3/partner/4012476511
 */
export class GoldPlanService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 点金计划管理（开通或关闭特约商户点金计划）
   *
   * @see https://pay.weixin.qq.com/doc/v3/partner/4012476511
   */
  async changeGoldPlanStatus(
    request: ChangeGoldPlanStatusRequest,
  ): Promise<WxPayResponse<GoldPlanStatusResponse>> {
    return this.client.post<GoldPlanStatusResponse>(
      '/v3/goldplan/merchants/changegoldplanstatus',
      request,
    );
  }

  /**
   * 商家小票管理（开通或关闭特约商户自定义小票功能）
   *
   * @see https://pay.weixin.qq.com/doc/v3/partner/4012476524
   */
  async changeCustomPageStatus(
    request: ChangeCustomPageStatusRequest,
  ): Promise<WxPayResponse<GoldPlanStatusResponse>> {
    return this.client.post<GoldPlanStatusResponse>(
      '/v3/goldplan/merchants/changecustompagestatus',
      request,
    );
  }

  /**
   * 同业过滤标签管理（屏蔽竞争对手行业广告展示）
   *
   * @see https://pay.weixin.qq.com/doc/v3/partner/4012476533
   */
  async setAdvertisingIndustryFilter(
    request: SetAdvertisingIndustryFilterRequest,
  ): Promise<WxPayResponse> {
    return this.client.post('/v3/goldplan/merchants/set-advertising-industry-filter', request);
  }

  /**
   * 开通广告展示
   *
   * @see https://pay.weixin.qq.com/doc/v3/partner/4012476542
   */
  async openAdvertisingShow(request: GoldPlanAdvertisingShowRequest): Promise<WxPayResponse> {
    return this.client.post('/v3/goldplan/merchants/open-advertising-show', request);
  }

  /**
   * 关闭广告展示
   *
   * @see https://pay.weixin.qq.com/doc/v3/partner/4012476550
   */
  async closeAdvertisingShow(
    request: Pick<GoldPlanAdvertisingShowRequest, 'sub_mchid'>,
  ): Promise<WxPayResponse> {
    return this.client.post('/v3/goldplan/merchants/close-advertising-show', request);
  }
}
