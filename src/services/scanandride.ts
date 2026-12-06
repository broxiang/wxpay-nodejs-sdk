import type {
  WxPayResponse,
  EtcPreopenRequest,
  EtcHighwayTransactionRequest,
} from '../types/index.js';
import type { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 智慧交通 / ETC 授权代扣服务（Vehicle ETC）
 *
 * 严格遵循微信支付车主服务 ETC 授权与高速扣费官方 API v3 规范：
 * - 预开通用户 ETC 扣费：`POST /v3/vehicle/etc/preopen`
 * - 查询用户 ETC 签约状态：`GET /v3/vehicle/etc/users/{openid}/contracts`
 * - 通过签约协议号查询 ETC 签约：`GET /v3/vehicle/etc/contracts/{contract_id}`
 * - 高速场景商户扣款：`POST /v3/vehicle/etc/transactions/highway`
 * - 商户订单号查单：`GET /v3/vehicle/etc/transactions/out-trade-no/{out_trade_no}`
 * - 微信订单号查单：`GET /v3/vehicle/etc/transactions/id/{transaction_id}`
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012062524
 */
export class ScanAndRideService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 预开通用户 ETC 扣费
   */
  async preopen(request: EtcPreopenRequest): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/vehicle/etc/preopen', request);
  }

  /**
   * 通过用户 openid 查询 ETC 签约状态
   */
  async queryUserContracts(
    openid: string,
    params: { plan_id: string; plate_number?: string; sub_mchid?: string },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(`/v3/vehicle/etc/users/${encodePathSegment(openid)}/contracts`, params);
  }

  /**
   * 通过商户 ETC 绑定签约号查询签约状态
   */
  async queryContract(
    contractId: string,
    params?: { sub_mchid?: string },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(`/v3/vehicle/etc/contracts/${encodePathSegment(contractId)}`, params);
  }

  /**
   * 高速场景商户扣款
   */
  async createHighwayTransaction(
    request: EtcHighwayTransactionRequest,
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.post('/v3/vehicle/etc/transactions/highway', request);
  }

  /**
   * 通过商户订单号查询 ETC 扣费订单
   */
  async queryTransactionByOutTradeNo(
    outTradeNo: string,
    params?: { sub_mchid?: string },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/vehicle/etc/transactions/out-trade-no/${encodePathSegment(outTradeNo)}`,
      params,
    );
  }

  /**
   * 通过微信支付订单号查询 ETC 扣费订单
   */
  async queryTransactionById(
    transactionId: string,
    params?: { sub_mchid?: string },
  ): Promise<WxPayResponse<Record<string, unknown>>> {
    return this.client.get(
      `/v3/vehicle/etc/transactions/id/${encodePathSegment(transactionId)}`,
      params,
    );
  }
}
