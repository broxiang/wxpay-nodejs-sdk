import type {
  WxPayResponse,
  RetailStoreRepresentativeRequest,
  RetailStoreBatchStoresRequest,
  CreateRetailStoreMaterialsRequest,
} from '../types/index.js';
import type { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 品牌小店 / 零售小店活动服务（RetailStore）
 *
 * 严格遵循微信支付零售小店商品补贴活动官方 API v3 规范：
 * - 添加业务代理：`PUT /v3/marketing/goods-subsidy-activity/retail-store-act/{activity_id}/representative`
 * - 删除业务代理：`DELETE /v3/marketing/goods-subsidy-activity/retail-store-act/{activity_id}/representative`
 * - 查询业务代理列表：`GET /v3/marketing/goods-subsidy-activity/retail-store-act/{activity_id}/representatives`
 * - 添加活动门店：`POST /v3/marketing/goods-subsidy-activity/retail-store-act/{brand_id}/stores`
 * - 删除活动门店：`DELETE /v3/marketing/goods-subsidy-activity/retail-store-act/{brand_id}/stores`
 * - 查询活动门店列表：`GET /v3/marketing/goods-subsidy-activity/retail-store-act/{brand_id}/stores`
 * - 查询单个活动门店：`GET /v3/marketing/goods-subsidy-activity/retail-store-act/{brand_id}/stores/{store_code}`
 * - 生成物料码：`POST /v3/marketing/goods-subsidy-activity/retail-store-act/{brand_id}/materials`
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012064295
 */
export class RetailStoreService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 添加零售小店活动业务代理
   */
  async addRepresentative(
    activityId: string,
    request: RetailStoreRepresentativeRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.put(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(activityId)}/representative`,
      request,
    );
  }

  /**
   * 删除零售小店活动业务代理
   */
  async deleteRepresentative(
    activityId: string,
    request: RetailStoreRepresentativeRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.delete(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(activityId)}/representative`,
      undefined,
      request,
    );
  }

  /**
   * 查询零售小店活动业务代理列表
   */
  async listRepresentatives(
    activityId: string,
    params?: { offset?: number; limit?: number },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(activityId)}/representatives`,
      params,
    );
  }

  /**
   * 添加零售小店活动门店
   */
  async addStores(
    brandId: string,
    request: RetailStoreBatchStoresRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(brandId)}/stores`,
      request,
    );
  }

  /**
   * 删除零售小店活动门店
   */
  async deleteStores(
    brandId: string,
    request: RetailStoreBatchStoresRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.delete(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(brandId)}/stores`,
      undefined,
      request,
    );
  }

  /**
   * 查询零售小店活动门店列表
   */
  async listStores(
    brandId: string,
    params?: { offset?: number; limit?: number },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(brandId)}/stores`,
      params,
    );
  }

  /**
   * 查询单个零售小店活动门店详情
   */
  async getStore(
    brandId: string,
    storeCode: string,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(brandId)}/stores/${encodePathSegment(storeCode)}`,
    );
  }

  /**
   * 生成零售小店活动物料码
   */
  async createMaterials(
    brandId: string,
    request: CreateRetailStoreMaterialsRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post(
      `/v3/marketing/goods-subsidy-activity/retail-store-act/${encodePathSegment(brandId)}/materials`,
      request,
    );
  }
}
