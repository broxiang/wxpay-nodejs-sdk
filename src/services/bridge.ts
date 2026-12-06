import crypto from 'node:crypto';
import type {
  AppBridgeConfig,
  JsapiBridgeConfig,
  MiniProgramBridgeConfig,
  PayScoreJsapiBridgeConfig,
  PayScoreMiniProgramBridgeConfig,
  PayScoreAppBridgeConfig,
  PayScoreDetailJsapiBridgeConfig,
  PayScoreDetailMiniProgramBridgeConfig,
  PayScoreDetailAppBridgeConfig,
  MerchantTransferJsapiBridgeConfig,
  MerchantTransferAuthorizationJsapiBridgeConfig,
  PlateColor,
  ParkingMiniProgramBridgeConfig,
  ParkingRepayBridgeConfig,
  MedInsMiniProgramBridgeConfig,
  MedInsJsapiBridgeConfig,
} from '../types/index.js';

/**
 * 调起支付参数生成工具
 *
 * 严格遵循微信支付官方调起签名规范：
 * - APP 支付：`appId\ntimeStamp\nnonceStr\nprepayId\n`（不含 `prepay_id=` 前缀）RSA-SHA256 签名
 * - JSAPI / 小程序支付：`appId\ntimeStamp\nnonceStr\nprepay_id=${prepayId}\n` RSA-SHA256 签名
 * - 微信支付分调起：`mch_id`/`service_id`/`out_order_no`/`timestamp`/`nonce_str`/`sign_type` ASCII 字典序 HMAC-SHA256（APIv2 密钥）
 * - 医保自费混合支付：`wx.requestMedicalInsurancePay` RSA-SHA256 签名参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4013070351 (APP 调起支付)
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012365340 (APP 调起支付签名)
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012791857 (JSAPI 调起支付)
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012791898 (小程序调起支付)
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587949 (支付分调起确认订单)
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781466 (医保混合支付)
 */

/**
 * 生成 APP 调起支付的 sign
 *
 * 签名算法：使用商户私钥对签名串进行 RSA-SHA256 签名
 * 官方签名串格式：`appId\ntimeStamp\nnonceStr\nprepayId\n`（注意第4行仅为原始 prepayId，不含 `prepay_id=` 前缀）
 *
 * @param appId - 应用ID
 * @param timeStamp - 时间戳（秒）
 * @param nonceStr - 随机字符串
 * @param prepayId - 预支付ID（纯 prepay_id 值）
 * @param privateKey - 商户私钥
 * @returns Base64 编码的签名
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012365340
 */
export function generateAppPaySign(
  appId: string,
  timeStamp: string,
  nonceStr: string,
  prepayId: string,
  privateKey: string | Buffer,
): string {
  const signString = `${appId}\n${timeStamp}\n${nonceStr}\n${prepayId}\n`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signString);
  signer.end();
  return signer.sign(privateKey, 'base64');
}

/**
 * 生成 APP 调起支付所需的完整配置
 *
 * 用于生成 OpenSDK sendReq 方法中 PayReq 对象所需的全部参数。
 * sign 使用商户 API 证书私钥进行 RSA-SHA256 签名。
 *
 * @param appId - 应用ID（下单时传入的 appid）
 * @param partnerId - 商户号（下单时传入的 mchid）
 * @param prepayId - 预支付ID（从 APP 下单接口获取）
 * @param privateKey - 商户私钥
 * @returns PayReq 对象所需的参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4013070351
 */
export function buildAppBridgeConfig(
  appId: string,
  partnerId: string,
  prepayId: string,
  privateKey: string | Buffer,
): AppBridgeConfig {
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = generateNonceStr();
  const sign = generateAppPaySign(appId, timeStamp, nonceStr, prepayId, privateKey);

  return {
    appId,
    partnerId,
    prepayId,
    packageValue: 'Sign=WXPay',
    nonceStr,
    timeStamp,
    sign,
  };
}

/**
 * 生成 JSAPI / 小程序调起支付的 paySign
 *
 * 签名算法：使用商户私钥对签名串进行 RSA-SHA256 签名
 * 官方签名串格式：`appId\ntimeStamp\nnonceStr\nprepay_id=${prepayId}\n`
 *
 * @param appId - 应用ID
 * @param timeStamp - 时间戳（秒）
 * @param nonceStr - 随机字符串
 * @param prepayId - 预支付ID（package 参数为 prepay_id=xxx）
 * @param privateKey - 商户私钥
 * @returns Base64 编码的签名
 */
export function generatePaySign(
  appId: string,
  timeStamp: string,
  nonceStr: string,
  prepayId: string,
  privateKey: string | Buffer,
): string {
  const signString = `${appId}\n${timeStamp}\n${nonceStr}\nprepay_id=${prepayId}\n`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signString);
  signer.end();
  return signer.sign(privateKey, 'base64');
}

/**
 * 生成随机 nonce 字符串（32 位十六进制字符）
 */
export function generateNonceStr(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

/**
 * 生成 JSAPI 调起支付所需的完整配置
 *
 * @param appId - 应用ID
 * @param prepayId - 预支付ID（从下单接口获取）
 * @param privateKey - 商户私钥
 * @returns WeixinJSBridge.invoke() 所需的参数对象
 */
export function buildJsapiBridgeConfig(
  appId: string,
  prepayId: string,
  privateKey: string | Buffer,
): JsapiBridgeConfig {
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = generateNonceStr();
  const paySign = generatePaySign(appId, timeStamp, nonceStr, prepayId, privateKey);

  return {
    appId,
    timeStamp,
    nonceStr,
    package: `prepay_id=${prepayId}`,
    signType: 'RSA',
    paySign,
  };
}

/**
 * 生成小程序调起支付所需的完整配置
 *
 * 与 JSAPI 支付不同的是，小程序通过 `wx.requestPayment()` 调起支付，
 * 不需要传递 appId 字段（由小程序运行环境隐式提供）。
 * 但签名时仍然需要使用 appId 参与计算。
 *
 * @param appId - 小程序 AppID
 * @param prepayId - 预支付ID（从下单接口获取）
 * @param privateKey - 商户私钥
 * @returns wx.requestPayment() 所需的参数对象
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012791898
 */
export function buildMiniProgramBridgeConfig(
  appId: string,
  prepayId: string,
  privateKey: string | Buffer,
): MiniProgramBridgeConfig {
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = generateNonceStr();
  const paySign = generatePaySign(appId, timeStamp, nonceStr, prepayId, privateKey);

  return {
    timeStamp,
    nonceStr,
    package: `prepay_id=${prepayId}`,
    signType: 'RSA',
    paySign,
  };
}

// ============= 微信支付分调起（官方 HMAC-SHA256 规范） =============

/**
 * 生成微信支付分前端调起确认订单页 / 订单详情页签名（HMAC-SHA256）
 *
 * 严格遵循微信支付分官方调起签名规则：
 * 1. 将参与签名的字段（`mch_id`, `nonce_str`, `out_order_no`, `service_id`, `sign_type`, `timestamp`）
 *    按参数名 ASCII 码从小到大排序（字典序）
 * 2. 拼接为 `k1=v1&k2=v2...&key=${apiV2Key}`
 * 3. 使用商户 **APIv2 密钥**计算 HMAC-SHA256 并转为大写十六进制字符串
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param timestamp - 时间戳（秒）
 * @param nonceStr - 随机字符串
 * @param apiV2Key - 商户 APIv2 密钥（32位密钥）
 * @returns 大写十六进制 HMAC-SHA256 签名
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587949
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587945
 */
export function generatePayScorePaySign(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  timestamp: string,
  nonceStr: string,
  apiV2Key: string,
): string {
  const signFields: Record<string, string> = {
    mch_id: mchId,
    nonce_str: nonceStr,
    out_order_no: outOrderNo,
    service_id: serviceId,
    sign_type: 'HMAC-SHA256',
    timestamp,
  };

  const sortedKeys = Object.keys(signFields).sort();
  const signStr = `${sortedKeys.map((k) => `${k}=${signFields[k]}`).join('&')}&key=${apiV2Key}`;

  return crypto.createHmac('sha256', apiV2Key).update(signStr).digest('hex').toUpperCase();
}

function buildPayScoreBridgePayload(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreMiniProgramBridgeConfig {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = generateNonceStr();
  const sign = generatePayScorePaySign(mchId, serviceId, outOrderNo, timestamp, nonceStr, apiV2Key);

  return {
    mch_id: mchId,
    service_id: serviceId,
    out_order_no: outOrderNo,
    timestamp,
    nonce_str: nonceStr,
    sign_type: 'HMAC-SHA256',
    sign,
  };
}

/**
 * 生成支付分 JSAPI 调起确认订单页所需参数
 *
 * 用于 `WeixinJSBridge.invoke('openBusinessView', { businessType: 'wxpayScoreUse', queryString })` 调起。
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param apiV2Key - 商户 APIv2 密钥
 * @returns JSAPI 调起支付分确认订单页所需参数（HMAC-SHA256 签名）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587945
 */
export function buildPayScoreJsapiBridgeConfig(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreJsapiBridgeConfig {
  return buildPayScoreBridgePayload(mchId, serviceId, outOrderNo, apiV2Key);
}

/**
 * 生成支付分小程序调起确认订单页所需参数
 *
 * 用于 `wx.openBusinessView({ businessType: 'wxpayScoreUse', extraData })` 调起支付分确认订单页。
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param apiV2Key - 商户 APIv2 密钥
 * @returns 小程序 `extraData` 所需参数（HMAC-SHA256 签名）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587949
 */
export function buildPayScoreMiniProgramBridgeConfig(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreMiniProgramBridgeConfig {
  return buildPayScoreBridgePayload(mchId, serviceId, outOrderNo, apiV2Key);
}

/**
 * 生成支付分 APP 调起确认订单页所需参数
 *
 * 用于 APP 端通过 OpenSDK 调起支付分确认订单页。
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param apiV2Key - 商户 APIv2 密钥
 * @returns APP 调起支付分确认订单页所需参数（HMAC-SHA256 签名）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587909
 */
export function buildPayScoreAppBridgeConfig(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreAppBridgeConfig {
  return buildPayScoreBridgePayload(mchId, serviceId, outOrderNo, apiV2Key);
}

// ============= 商家转账 =============

/**
 * 生成商家转账 JSAPI 调起用户确认收款所需配置
 *
 * 用于 `WeixinJSBridge.invoke('requestMerchantTransfer', config)` 调起确认收款页。
 * 仅当转账单状态为 `WAIT_USER_CONFIRM` 时，发起转账接口才会返回 `package_info`。
 *
 * @param mchId - 商户号
 * @param appId - 商户AppID
 * @param packageInfo - 发起转账接口返回的 package_info
 * @returns JSAPI 调起用户确认收款所需参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012716430
 */
export function buildMerchantTransferJsapiBridgeConfig(
  mchId: string,
  appId: string,
  packageInfo: string,
): MerchantTransferJsapiBridgeConfig {
  return {
    mchId,
    appId,
    package: packageInfo,
  };
}

/**
 * 生成商家转账小程序调起用户确认收款所需配置
 *
 * 用于 `wx.requestMerchantTransfer(config)` 调起确认收款页。
 *
 * @param mchId - 商户号
 * @param appId - 商户AppID
 * @param packageInfo - 发起转账接口返回的 package_info
 * @returns 小程序调起用户确认收款所需参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012716430
 */
export function buildMerchantTransferMiniProgramBridgeConfig(
  mchId: string,
  appId: string,
  packageInfo: string,
): MerchantTransferJsapiBridgeConfig {
  return {
    mchId,
    appId,
    package: packageInfo,
  };
}

/**
 * 生成 JSAPI 调起免确认收款授权页面所需配置
 *
 * 用于 `WeixinJSBridge.invoke('requestMerchantTransfer', config)` 调起授权确认页。
 *
 * @param mchId - 商户号
 * @param appId - 商户AppID
 * @param packageInfo - 发起授权接口返回的 package_info
 * @returns JSAPI 调起授权页面所需参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4015930512
 */
export function buildMerchantTransferAuthorizationJsapiBridgeConfig(
  mchId: string,
  appId: string,
  packageInfo: string,
): MerchantTransferAuthorizationJsapiBridgeConfig {
  return {
    mchId,
    appId,
    package: packageInfo,
  };
}

// ============= 支付分停车服务 =============

/** 支付分停车服务开通页目标小程序 AppID（微信车主服务官方小程序） */
const PARKING_SERVICE_APPID = 'wxbcad394b3d99dac9';

/** 支付分停车服务开通页目标小程序路径 */
const PARKING_SERVICE_PATH = '/pages/auth-creditpay/auth-creditpay';

/** 微信垫资还款小程序 AppID（微信官方还款小程序） */
const PARKING_REPAY_APPID = 'wx5e73c65404eee268';

/** 微信垫资还款小程序路径 */
const PARKING_REPAY_PATH = 'pages/invest_list/invest_list';

function buildParkingQueryString(
  mchid: string,
  openid: string,
  plateNumber: string,
  plateColor: PlateColor,
): string {
  const params = new URLSearchParams({
    mchid,
    openid,
    plate_number: plateNumber,
    plate_color: plateColor,
    trade_scene: 'PARKING',
  });
  return params.toString();
}

/**
 * 生成小程序调起支付分停车服务开通页配置
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012284186
 */
export function buildParkingMiniProgramBridgeConfig(
  mchid: string,
  openid: string,
  plateNumber: string,
  plateColor: PlateColor,
): ParkingMiniProgramBridgeConfig {
  return {
    appId: PARKING_SERVICE_APPID,
    path: PARKING_SERVICE_PATH,
    extraData: {
      mchid,
      openid,
      plate_number: plateNumber,
      plate_color: plateColor,
      trade_scene: 'PARKING',
    },
  };
}

/**
 * 生成 H5 调起支付分停车服务开通页 URL
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012284235
 */
export function buildParkingH5BridgeUrl(
  mchid: string,
  openid: string,
  plateNumber: string,
  plateColor: PlateColor,
): string {
  const queryString = buildParkingQueryString(mchid, openid, plateNumber, plateColor);
  return `${PARKING_SERVICE_PATH}?${queryString}`;
}

/**
 * 生成 App 拉起支付分停车服务开通页路径
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012284257
 */
export function buildParkingAppBridgePath(
  mchid: string,
  openid: string,
  plateNumber: string,
  plateColor: PlateColor,
): string {
  const queryString = buildParkingQueryString(mchid, openid, plateNumber, plateColor);
  return `${PARKING_SERVICE_PATH}?${queryString}`;
}

/**
 * 生成微信垫资还款小程序跳转配置
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012284369
 */
export function buildParkingRepayBridgeConfig(
  mchid: string,
  openid?: string,
): ParkingRepayBridgeConfig {
  return {
    appId: PARKING_REPAY_APPID,
    path: PARKING_REPAY_PATH,
    extraData: {
      mchid,
      nonce_str: generateNonceStr(),
      openid,
    },
  };
}

// ============= H5 发券 =============

/** H5 发券目标 URL */
const H5_COUPON_URL = 'https://action.weixin.qq.com/busifavor/getcouponinfo';

/**
 * 生成 H5 发券跳转 URL
 *
 * 签名方式为 HMAC-SHA256（V2 签名规则），
 * 参与签名的字段：stock_id、out_request_no、send_coupon_merchant、open_id，
 * 以及可选的 coupon_code。
 *
 * @param params - H5 发券参数
 * @param signKey - V2 签名密钥（APIv2 signkey）
 * @returns 完整的 H5 发券跳转 URL
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012285783
 */
export function buildH5CouponUrl(
  params: {
    stock_id: string;
    out_request_no: string;
    send_coupon_merchant: string;
    open_id: string;
    coupon_code?: string;
    customize_send_time?: string;
  },
  signKey: string,
): string {
  const signFields: Record<string, string> = {
    stock_id: params.stock_id,
    out_request_no: params.out_request_no,
    send_coupon_merchant: params.send_coupon_merchant,
    open_id: params.open_id,
  };
  if (params.coupon_code) {
    signFields['coupon_code'] = params.coupon_code;
  }

  const sortedKeys = Object.keys(signFields).sort();
  const signStr = `${sortedKeys.map((k) => `${k}=${signFields[k]}`).join('&')}&key=${signKey}`;

  const sign = crypto.createHmac('sha256', signKey).update(signStr).digest('hex').toUpperCase();

  const urlParams = new URLSearchParams({
    stock_id: params.stock_id,
    out_request_no: params.out_request_no,
    sign,
    send_coupon_merchant: params.send_coupon_merchant,
    open_id: params.open_id,
  });
  if (params.coupon_code) {
    urlParams.set('coupon_code', params.coupon_code);
  }
  if (params.customize_send_time) {
    urlParams.set('customize_send_time', params.customize_send_time);
  }

  return `${H5_COUPON_URL}?${urlParams.toString()}#wechat_pay&wechat_redirect`;
}

// ============= 支付分 - 订单详情页 =============

/**
 * 生成支付分 JSAPI 调起订单详情页所需参数
 *
 * 用于 `WeixinJSBridge.invoke('openBusinessView', { businessType: 'wxpayScoreDetail', queryString })`。
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param apiV2Key - 商户 APIv2 密钥
 * @returns JSAPI 调起支付分订单详情页所需参数（HMAC-SHA256 签名）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587945
 */
export function buildPayScoreDetailJsapiBridgeConfig(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreDetailJsapiBridgeConfig {
  return buildPayScoreBridgePayload(mchId, serviceId, outOrderNo, apiV2Key);
}

/**
 * 生成支付分小程序调起订单详情页所需参数
 *
 * 用于 `wx.openBusinessView({ businessType: 'wxpayScoreDetail', extraData })`。
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param apiV2Key - 商户 APIv2 密钥
 * @returns 小程序 `extraData` 所需参数（HMAC-SHA256 签名）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587949
 */
export function buildPayScoreDetailMiniProgramBridgeConfig(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreDetailMiniProgramBridgeConfig {
  return buildPayScoreBridgePayload(mchId, serviceId, outOrderNo, apiV2Key);
}

/**
 * 生成支付分 APP 调起订单详情页所需参数
 *
 * @param mchId - 商户号
 * @param serviceId - 服务ID
 * @param outOrderNo - 商户服务订单号
 * @param apiV2Key - 商户 APIv2 密钥
 * @returns APP 调起支付分订单详情页所需参数（HMAC-SHA256 签名）
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4012587909
 */
export function buildPayScoreDetailAppBridgeConfig(
  mchId: string,
  serviceId: string,
  outOrderNo: string,
  apiV2Key: string,
): PayScoreDetailAppBridgeConfig {
  return buildPayScoreBridgePayload(mchId, serviceId, outOrderNo, apiV2Key);
}

// ============= 医保自费混合支付（wx.requestMedicalInsurancePay） =============

function buildMedInsBridgePayload(
  mixTradeNo: string,
  appId: string,
  prepayId: string,
  privateKey: string | Buffer,
): MedInsMiniProgramBridgeConfig {
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = generateNonceStr();
  const paySign = generatePaySign(appId, timeStamp, nonceStr, prepayId, privateKey);

  return {
    mixTradeNo,
    appId,
    timeStamp,
    nonceStr,
    package: `prepay_id=${prepayId}`,
    signType: 'RSA',
    paySign,
  };
}

/**
 * 生成小程序调起医保自费混合支付配置（`wx.requestMedicalInsurancePay`）
 *
 * 严格遵循微信支付医保自费混合支付前端调起规范。
 *
 * @param mixTradeNo - 医保自费混合订单号
 * @param appId - 小程序 AppID
 * @param prepayId - 预支付会话 ID（`prepay_id`）
 * @param privateKey - 商户 API 证书私钥
 * @returns `wx.requestMedicalInsurancePay` 所需参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781466
 */
export function buildMedInsMiniProgramBridgeConfig(
  mixTradeNo: string,
  appId: string,
  prepayId: string,
  privateKey: string | Buffer,
): MedInsMiniProgramBridgeConfig {
  return buildMedInsBridgePayload(mixTradeNo, appId, prepayId, privateKey);
}

/**
 * 生成 JSAPI 调起医保自费混合支付配置
 *
 * 严格遵循微信支付医保自费混合支付前端调起规范。
 *
 * @param mixTradeNo - 医保自费混合订单号
 * @param appId - 公众号/应用 AppID
 * @param prepayId - 预支付会话 ID（`prepay_id`）
 * @param privateKey - 商户 API 证书私钥
 * @returns JSAPI 调起医保支付所需参数
 *
 * @see https://pay.weixin.qq.com/doc/v3/merchant/4016781466
 */
export function buildMedInsJsapiBridgeConfig(
  mixTradeNo: string,
  appId: string,
  prepayId: string,
  privateKey: string | Buffer,
): MedInsJsapiBridgeConfig {
  return buildMedInsBridgePayload(mixTradeNo, appId, prepayId, privateKey);
}
