import type { WxPayResponse, UploadMarketingImageResponse } from '../types/index.js';
import { WxPayClient } from '../core/client.js';

/**
 * 媒体文件上传服务
 *
 * 提供微信支付通用商户图片上传与营销专用图片上传 API 封装：
 * - 通用商户图片上传：`POST /v3/merchant/media/upload`（返回 `media_id`）
 * - 营销专用图片上传：`POST /v3/marketing/favor/media/image-upload`（返回 `media_url`，用于代金券/支付有礼等）
 *
 * 请求体 `meta` 字段由 `WxPayClient.upload()` 自动构造为 `{ filename, sha256 }` 并参与签名。
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012791899 (图片上传 API)
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012286130 (营销图片上传 API)
 */
export class MediaService {
  private readonly client: WxPayClient;

  constructor(client: WxPayClient) {
    this.client = client;
  }

  /**
   * 通用商户图片上传
   *
   * 上传图片文件至微信支付（`POST /v3/merchant/media/upload`），获取 `media_id`。
   * 图片大小限制：≤ 2MB，格式：JPG、BMP、PNG、JPEG。
   *
   * @param file - 图片文件 Buffer
   * @param filename - 文件名（需包含扩展名，如 image.jpg）
   * @returns 上传成功后的 `media_id`
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012791899
   */
  async uploadImage(
    file: Buffer,
    filename: string,
  ): Promise<WxPayResponse<UploadMarketingImageResponse>> {
    return this.client.upload<UploadMarketingImageResponse>(
      '/v3/merchant/media/upload',
      file,
      filename,
    );
  }

  /**
   * 营销专用图片上传
   *
   * 上传营销活动图片至微信支付（`POST /v3/marketing/favor/media/image-upload`），
   * 获取 `media_url` 用于代金券、商家券、支付有礼等营销活动。
   * 图片大小限制：≤ 2MB，格式：JPG、BMP、PNG、JPEG。
   *
   * @param file - 图片文件 Buffer
   * @param filename - 文件名（需包含扩展名，如 banner.png）
   * @returns 上传成功后的 `media_url`
   *
   * @see https://pay.weixin.qq.com/doc/v3/merchant/4012286130
   */
  async uploadMarketingImage(
    file: Buffer,
    filename: string,
  ): Promise<WxPayResponse<UploadMarketingImageResponse>> {
    return this.client.upload<UploadMarketingImageResponse>(
      '/v3/marketing/favor/media/image-upload',
      file,
      filename,
    );
  }
}
