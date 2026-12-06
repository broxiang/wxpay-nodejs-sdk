import type {
  WxPayResponse,
  QueryComplaintsParams,
  QueryComplaintsResponse,
  QueryComplaintResponse,
  ComplaintNegotiationHistoryResponse,
  ReplyComplaintRequest,
  CompleteComplaintRequest,
  UpdateComplaintRefundRequest,
  ReplyImmediateServiceRequest,
  UploadComplaintImageResponse,
  ComplaintCallbackUrlRequest,
  ComplaintCallbackUrlResponse,
} from '../types/index.js';
import { WxPayClient } from '../core/client.js';
import { encodePathSegment } from '../utils/http.js';

/**
 * 消费者投诉 2.0 服务
 *
 * 严格遵循微信支付消费者投诉 2.0 官方 API v3 路径与参数规范：
 * - 查询投诉单列表：`GET /v3/merchant-service/complaints-v2`（查询参数 `complainted_mchid`）
 * - 查询投诉单详情：`GET /v3/merchant-service/complaints-v2/{complaint_id}`
 * - 查询协商历史：`GET /v3/merchant-service/complaints-v2/{complaint_id}/negotiation-historys`
 * - 回复用户：`POST /v3/merchant-service/complaints-v2/{complaint_id}/response`
 * - 反馈处理完成：`POST /v3/merchant-service/complaints-v2/{complaint_id}/complete`
 * - 更新退款审批结果：`POST /v3/merchant-service/complaints-v2/{complaint_id}/update-refund-progress`
 * - 回复即时服务投诉：`POST /v3/merchant-service/complaints-v2/{complaint_id}/response-immediate-service`
 * - 商户上传反馈图片：`POST /v3/merchant-service/images/upload`
 * - 图片请求下载：`GET /v3/merchant-service/images/{media_id}`
 * - 投诉回调地址管理：`/v3/merchant-service/complaint-notifications`
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012533431
 */
export class ComplaintService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  // ============= 主动查询投诉信息 =============

  /**
   * 查询投诉单列表
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012533431
   */
  async queryComplaints(
    params: QueryComplaintsParams,
  ): Promise<WxPayResponse<QueryComplaintsResponse>> {
    const queryParams: Record<string, string | number | boolean | undefined> = {
      begin_date: params.begin_date,
      end_date: params.end_date,
    };
    if (params.complaint_state) {
      queryParams['complaint_state'] = params.complaint_state;
    }
    const complaintedMchid = params.complainted_mchid ?? params.mchid;
    if (complaintedMchid) {
      queryParams['complainted_mchid'] = complaintedMchid;
    }
    if (params.offset !== undefined) {
      queryParams['offset'] = params.offset;
    }
    if (params.limit !== undefined) {
      queryParams['limit'] = params.limit;
    }
    return this.client.get<QueryComplaintsResponse>(
      '/v3/merchant-service/complaints-v2',
      queryParams,
    );
  }

  /**
   * 查询投诉单详情
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012533436
   */
  async queryComplaint(complaintId: string): Promise<WxPayResponse<QueryComplaintResponse>> {
    return this.client.get<QueryComplaintResponse>(
      `/v3/merchant-service/complaints-v2/${encodePathSegment(complaintId)}`,
    );
  }

  /**
   * 查询投诉单协商历史
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012533439
   */
  async queryNegotiationHistory(
    complaintId: string,
    params?: { offset?: number; limit?: number },
  ): Promise<WxPayResponse<ComplaintNegotiationHistoryResponse>> {
    return this.client.get<ComplaintNegotiationHistoryResponse>(
      `/v3/merchant-service/complaints-v2/${encodePathSegment(complaintId)}/negotiation-historys`,
      params,
    );
  }

  // ============= 商户处理用户投诉 =============

  /**
   * 回复用户
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012467254
   */
  async replyComplaint(request: ReplyComplaintRequest): Promise<WxPayResponse> {
    const { complaint_id, ...body } = request;
    return this.client.post(
      `/v3/merchant-service/complaints-v2/${encodePathSegment(complaint_id)}/response`,
      body,
    );
  }

  /**
   * 反馈处理完成
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012467255
   */
  async completeComplaint(request: CompleteComplaintRequest): Promise<WxPayResponse> {
    const { complaint_id, ...body } = request;
    return this.client.post(
      `/v3/merchant-service/complaints-v2/${encodePathSegment(complaint_id)}/complete`,
      body,
    );
  }

  /**
   * 更新退款审批结果
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012467256
   */
  async updateRefundResult(request: UpdateComplaintRefundRequest): Promise<WxPayResponse> {
    const { complaint_id, ...body } = request;
    return this.client.post(
      `/v3/merchant-service/complaints-v2/${encodePathSegment(complaint_id)}/update-refund-progress`,
      body,
    );
  }

  /**
   * 回复需要即时服务的投诉单
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4017151596
   */
  async replyImmediateService(request: ReplyImmediateServiceRequest): Promise<WxPayResponse> {
    const { complaint_id, ...body } = request;
    return this.client.post(
      `/v3/merchant-service/complaints-v2/${encodePathSegment(complaint_id)}/response-immediate-service`,
      body,
    );
  }

  // ============= 商户反馈图片 =============

  /**
   * 商户上传反馈图片
   *
   * 上传投诉处理相关图片至 `/v3/merchant-service/images/upload`，
   * 由 `WxPayClient.upload()` 自动计算 `sha256` 并构造 `{ filename, sha256 }`。
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012467250
   */
  async uploadImage(
    file: Buffer,
    filename: string,
  ): Promise<WxPayResponse<UploadComplaintImageResponse>> {
    return this.client.upload<UploadComplaintImageResponse>(
      '/v3/merchant-service/images/upload',
      file,
      filename,
    );
  }

  /**
   * 图片请求接口
   *
   * 通过 `media_id` 下载投诉相关图片原始二进制流（`GET /v3/merchant-service/images/{media_id}`）。
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012467251
   */
  async getImage(mediaId: string): Promise<WxPayResponse<Buffer>> {
    return this.client.downloadRaw(`/v3/merchant-service/images/${encodePathSegment(mediaId)}`);
  }

  // ============= 投诉通知回调地址管理 =============

  /**
   * 创建投诉通知回调地址
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012458679
   */
  async createCallbackUrl(request: ComplaintCallbackUrlRequest): Promise<WxPayResponse> {
    return this.client.post('/v3/merchant-service/complaint-notifications', request);
  }

  /**
   * 查询投诉通知回调地址
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012459014
   */
  async queryCallbackUrl(): Promise<WxPayResponse<ComplaintCallbackUrlResponse>> {
    return this.client.get<ComplaintCallbackUrlResponse>(
      '/v3/merchant-service/complaint-notifications',
    );
  }

  /**
   * 更新投诉通知回调地址
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012459282
   */
  async updateCallbackUrl(request: ComplaintCallbackUrlRequest): Promise<WxPayResponse> {
    return this.client.put('/v3/merchant-service/complaint-notifications', request);
  }

  /**
   * 删除投诉通知回调地址
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012460452
   */
  async deleteCallbackUrl(): Promise<WxPayResponse> {
    return this.client.delete('/v3/merchant-service/complaint-notifications');
  }
}
