# wxpay-nodejs-sdk

<p align="center">
  <strong>零运行时依赖、严格类型安全的微信支付 API V3 Node.js SDK</strong>
</p>

<p align="center">
  <a href="https://github.com/broxiang/wxpay-nodejs-sdk/actions/workflows/ci.yml"><img src="https://github.com/broxiang/wxpay-nodejs-sdk/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://www.npmjs.com/package/wxpay-nodejs-sdk"><img src="https://img.shields.io/npm/v/wxpay-nodejs-sdk.svg" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/wxpay-nodejs-sdk"><img src="https://img.shields.io/npm/dt/wxpay-nodejs-sdk.svg" alt="npm total downloads" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/node/v/wxpay-nodejs-sdk.svg" alt="Node.js version" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="Zero dependencies" />
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/broxiang/wxpay-nodejs-sdk.svg" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong> | <a href="./llms.txt">llms.txt (AI Agents)</a>
</p>

> **免责声明**：本项目为社区开源项目，由开发者独立维护，**非微信支付官方 SDK**。生产使用前请阅读 [微信支付 API V3 官方文档](https://pay.weixin.qq.com/doc/v3/merchant/4012062524)。

---

## 核心特性

- **零第三方运行时依赖**：完全基于 Node.js `>= 18` 原生 `fetch`、`node:crypto`、`node:fs`、`node:zlib` 实现，无冗余依赖，供应链风险最小化。
- **42 个强类型业务 Service**：完整覆盖直连支付、服务商支付、合单支付、退款、分账、电商收付通、商家转账/批量转账、微信支付分、智慧停车、代金券/商家券、账单下载、媒体上传、消费者投诉与安全服务。
- **Fail-Closed 验签与凭据零泄露**：默认强制开启 Fail-Closed 应答验签（缺失 `Wechatpay-*` 头或收到 `WECHATPAY/SIGNTEST/` 探测流量直接拒绝）；支持 **微信支付公钥模式**、**平台证书模式**（原生兼容官方 snake_case 响应）及严格路由的 **组合验签模式**；`privateKey` / `apiV3Key` 采用 ES 私有字段存储并实现 `toJSON()` / `util.inspect` 脱敏。
- **生产级稳定性与安全**：主备域名跨城容灾仅对幂等请求（`GET`/`HEAD`/`OPTIONS`）生效，杜绝重复下单/扣款；原生支持 HTTP 204、全量路径参数编码、RSA-OAEP 嵌套/数组敏感字段加解密及分级异常体系。
- **ESM + CJS 双格式与高测试覆盖**：通过 `tsup` 输出完整 `.d.ts` / `.d.mts` 类型声明，配置 >= 90% v8 覆盖率门禁、API Surface 契约快照测试与 `fast-check` 属性测试。
- **AI / Coding Agent 友好**：内置 [`llms.txt`](./llms.txt) 与零依赖的 [xAI Grok Function Calling 示例](./examples/grok-payment-agent.mts)，帮助 AI 编程助手或 Agent 安全接入微信支付。

---

## 安装

```bash
npm install wxpay-nodejs-sdk
```

要求 **Node.js `>= 18.0.0`**，同时支持 ESM（`import`）与 CommonJS（`require`）。

---

## 快速开始

### 1. 初始化客户端并发起 JSAPI / 小程序下单

```ts
import fs from 'node:fs';
import { WxPayClient, JsapiService, buildJsapiBridgeConfig } from 'wxpay-nodejs-sdk';

const privateKey = fs.readFileSync(process.env.WXPAY_PRIVATE_KEY_PATH!, 'utf-8');

const client = new WxPayClient({
  mchid: process.env.WXPAY_MCHID!,
  apiV3Key: process.env.WXPAY_API_V3_KEY!,
  serialNo: process.env.WXPAY_SERIAL_NO!,
  privateKey,
  // 推荐：微信支付公钥模式
  wxpayPublicKeyId: process.env.WXPAY_PUBLIC_KEY_ID,
  wxpayPublicKey: process.env.WXPAY_PUBLIC_KEY_PATH,
});

const jsapi = new JsapiService(client);

// 下单获取 prepay_id
const { data } = await jsapi.createOrder({
  appid: process.env.WXPAY_APPID!,
  mchid: process.env.WXPAY_MCHID!,
  description: '专业版订阅服务',
  out_trade_no: `ORDER_${Date.now()}`,
  amount: { total: 100 }, // 单位：分（100 = 1.00 元）
  payer: { openid: '<user-openid>' },
  notify_url: 'https://api.example.com/wxpay/notify',
});

// 生成前端 WeixinJSBridge / wx.requestPayment 调起参数
const bridgeConfig = buildJsapiBridgeConfig(process.env.WXPAY_APPID!, data.prepay_id, privateKey);
console.log(bridgeConfig);
```

> 提示：也可直接调用 `jsapi.prepayWithRequestPayment(request, privateKey)` 一步完成下单与调起签名参数生成。

### 2. 回调通知验签与解密

验签时必须传入**未经解析修改的原始 UTF-8 请求体字符串**（Express 需使用 `express.raw({ type: 'application/json' })`）：

```ts
import { CallbackHandler } from 'wxpay-nodejs-sdk';

const handler = new CallbackHandler(process.env.WXPAY_API_V3_KEY!, client.certificates);

const callback = handler.processTransactionCallback(headers, rawBody);
console.log(callback.data.out_trade_no, callback.data.trade_state);
```

### 3. 平台证书自动刷新（可选）

若使用平台证书模式（或平台证书切公钥的组合验签模式）：

```ts
import { CertificateService } from 'wxpay-nodejs-sdk';

const certService = new CertificateService(client);

// 立即下载并缓存平台证书
await certService.downloadAndUpdate();

// 或开启每小时自动刷新
const stopAutoUpdate = client.certificates.startAutoUpdate(
  async () => {
    const { data: certs } = await certService.downloadCertificates();
    return new Map(certs.map((cert) => [cert.serialNo, cert.certificatePem]));
  },
  { intervalMs: 60 * 60 * 1000 },
);
```

### 4. 分级异常处理

```ts
import { WxPayError, ServiceException, ValidationException } from 'wxpay-nodejs-sdk';

try {
  await jsapi.queryOrderByOutTradeNo('ORDER_123456');
} catch (error) {
  if (error instanceof ServiceException) {
    console.error('微信支付服务端错误:', error.status, error.code, error.message);
  } else if (error instanceof ValidationException) {
    console.error('应答验签失败:', error.message);
  } else if (error instanceof WxPayError) {
    console.error('SDK 错误:', error.code, error.message);
  }
}
```

---

## 支持的 API（42 个业务 Service）

所有方法与参数命名均与 [微信支付 API V3 官方文档](https://pay.weixin.qq.com/doc/v3/merchant/4012062524) 一一对应。

| 分类                            | 导出的 Service                                                                                                                                                                           | 核心能力                                                                                                           |
| :------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| **直连基础支付与退款（5）**     | `JsapiService`、`AppService`、`H5Service`、`NativeService`、`RefundService`                                                                                                              | JSAPI / 小程序、APP、H5、Native 扫码下单、查单、关单、退款与异常退款                                               |
| **合单支付（5）**               | `CombineService`、`CombineMiniProgramService`、`CombineH5Service`、`CombineAppService`、`CombineNativeService`                                                                           | 多子单合单下单、查单与关单（覆盖 JSAPI / 小程序 / H5 / APP / Native）                                              |
| **服务商支付（4）**             | `PartnerJsapiService`、`PartnerAppService`、`PartnerH5Service`、`PartnerNativeService`                                                                                                   | 服务商模式（`sp_appid` / `sp_mchid` / `sub_mchid`）下单、查单、关单与调起签名                                      |
| **商家转账与批量转账（4）**     | `MerchantTransferService`、`TransferBatchService`、`PartnerTransferService`、`PartnerTransferBatchService`                                                                               | 商家转账、用户授权、电子回单与直连/服务商批量转账                                                                  |
| **分账与电商收付通（5）**       | `ProfitSharingService`、`BrandProfitSharingService`、`EcommerceProfitSharingService`、`EcommerceRefundService`、`EcommerceSubsidyService`                                                | 普通/品牌/电商分账、分账接收方管理、解冻、分账回退、电商退款与补差                                                 |
| **营销与运营工具（8）**         | `CouponService`、`MerchantExclusiveCouponService`、`PayGiftActivityService`、`PartnershipService`、`GoldPlanService`、`RetailStoreService`、`BusinessCircleService`、`SmartGuideService` | 代金券、商家券、支付有礼、委托营销、点金计划、零售小店、智慧商圈、智慧导购                                         |
| **行业与信用场景（6）**         | `PayScoreService`、`ParkingService`、`ScanAndRideService`、`MedInsService`、`PayrollCardService`、`LoveFeastService`                                                                     | 微信支付分、智慧停车、智慧交通 ETC 授权代扣、医保自费/统筹混合支付、微工卡、爱心餐                                 |
| **账单、媒体、投诉与基础（5）** | `BillService`、`MediaService`、`ComplaintService`、`SecurityService`、`CertificateService`                                                                                               | 交易/资金/分账账单申请下载（先校验原始 SHA-1 再 GZIP 解压）、商户/营销图片上传、消费者投诉 2.0、安全测试与平台证书 |

### 配套导出能力

- **核心类**：`WxPayClient`、`CertificateManager`、`CallbackHandler`（内置 21 个强类型回调处理方法，覆盖交易、合单、退款、分账、支付分、停车、商家转账、代金券、投诉、医保与商圈）。
- **前端调起与签名工具（23 个函数）**：`buildJsapiBridgeConfig`、`buildMiniProgramBridgeConfig`、`buildAppBridgeConfig`、`buildPayScore*BridgeConfig`、`buildMerchantTransfer*BridgeConfig`、`buildParking*Bridge*`、`buildMedIns*BridgeConfig`、`buildH5CouponUrl` 等。
- **加解密与 PEM 工具**：`sign`、`verifySignature`、`oaepEncrypt`、`oaepDecrypt`、`registerSensitiveFields`、`encryptSensitiveFields`、`decryptSensitiveFields`、`loadCertificate`、`loadPrivateKey`、`loadPublicKey`、`isCertificateValid` 等。
- **异常体系**：`WxPayError`、`ServiceException`、`ValidationException`、`HttpException`、`DecryptionException`、`MalformedMessageException`。

---

## AI / Coding Agent 集成

- **[`llms.txt`](./llms.txt)**：面向 Grok Build、Claude、Cursor 等 AI 编程助手的精简结构化 SDK 索引，降低接口幻觉。
- **[Grok Function Calling 示例](./examples/grok-payment-agent.mts)**：演示如何通过 xAI Grok API（`https://api.x.ai/v1/chat/completions`）以受控工具调用方式结合 `wxpay-nodejs-sdk` 查询订单、查退款和创建受金额保护的预付单，支持本地 `--mock` 零密钥运行。详见 [`examples/README.md`](./examples/README.md)。

---

## 文档导航

- [快速入门](./docs/quickstart.md)
- [Express 完整示例](./docs/example.md)
- [回调通知指南](./docs/callback.md)
- [AI Agent 集成示例](./examples/README.md)
- [变更日志](./CHANGELOG.md)
- [贡献指南](./CONTRIBUTING.md)
- [安全策略](./SECURITY.md)

---

## 本地开发

```bash
npm ci
npm run typecheck      # 严格 TypeScript 类型检查
npm run lint           # ESLint 检查（零警告）
npm run format:check   # Prettier 格式检查
npm run test:coverage  # Vitest 单元测试与覆盖率（>= 90% 门禁）
npm run build          # tsup 双格式（ESM + CJS + DTS）打包
```

---

## 免责声明

1. 本项目为**社区开源项目**，由开发者个人维护，**非微信支付官方 SDK**。
2. 本项目仅提供对微信支付 API V3 的接口与加解密封装，不保证与微信支付全部最新政策或接口变动的实时同步。
3. 使用本 SDK 前，请务必阅读并遵守 [微信支付官方文档](https://pay.weixin.qq.com/doc/v3/merchant/4012062524) 中的规则与安全要求。
4. 因使用本 SDK 产生的任何直接或间接损失，本项目及作者不承担责任；生产上线前请充分测试验证。

## 许可证

[MIT](./LICENSE)
