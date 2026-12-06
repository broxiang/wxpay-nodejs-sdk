# wxpay-nodejs-sdk

<p align="center">
  <strong>Zero-dependency, strictly-typed WeChat Pay API v3 SDK for Node.js</strong>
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
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a> | <a href="./llms.txt">llms.txt (AI Agents)</a>
</p>

> **Disclaimer**: `wxpay-nodejs-sdk` is an independent, community-maintained open-source SDK and is **not** affiliated with or endorsed by WeChat Pay / Tencent. Please review the [Official WeChat Pay API v3 Documentation](https://pay.weixin.qq.com/doc/v3/merchant/4012062524) before deploying to production.

---

## Why `wxpay-nodejs-sdk`?

- **Zero Runtime Dependencies**: Built purely on native Node.js `>= 18` APIs (`fetch`, `node:crypto`, `node:fs`, `node:zlib`) — no `axios`, no heavy polyfills, minimal supply-chain surface.
- **42 Strongly-Typed API v3 Services**: Covers Direct Merchant Payments, Service Provider (Partner) Payments, Combine Payments, Refunds, Profit Sharing, E-Commerce Platform, Merchant & Batch Transfers, Pay Score, Parking, Coupons, Bills, Media Upload, Complaints, and more.
- **Fail-Closed Verification & Secret Isolation**: Enforces Fail-Closed response signature verification (rejects missing `Wechatpay-*` headers and `WECHATPAY/SIGNTEST/` probe traffic), supports **WeChat Pay Public Key**, **Platform Certificate** (snake_case & camelCase), and **Hybrid** verification with strict serial routing, and stores `privateKey`/`apiV3Key` in ES private fields with `toJSON()` / `util.inspect` redaction.
- **Built-In Production Resilience**: Idempotent-only cross-region failover (`api.mch.weixin.qq.com` -> `api2.mch.weixin.qq.com`, never retries non-idempotent POST/PUT/PATCH/DELETE), HTTP 204 support, automatic path segment encoding, RSA-OAEP nested sensitive-field encryption, and structured exception classes.
- **Dual ESM & CommonJS + Strict TypeScript**: Ships full `.d.ts` / `.d.mts` declarations, enforced 90%+ v8 coverage thresholds, API surface snapshot guards, and `fast-check` property-based tests.
- **AI & Coding Agent Ready**: Includes [`llms.txt`](./llms.txt) and a zero-dependency [xAI Grok Function Calling example](./examples/grok-payment-agent.mts) for building agentic payment workflows safely.

---

## Installation

```bash
npm install wxpay-nodejs-sdk
```

Requires **Node.js `>= 18.0.0`**. Both ESM (`import`) and CommonJS (`require`) are supported out of the box.

---

## Quick Start

### 1. Initialize Client & Create a JSAPI / Mini Program Order

```ts
import fs from 'node:fs';
import { WxPayClient, JsapiService, buildJsapiBridgeConfig } from 'wxpay-nodejs-sdk';

const privateKey = fs.readFileSync(process.env.WXPAY_PRIVATE_KEY_PATH!, 'utf-8');

const client = new WxPayClient({
  mchid: process.env.WXPAY_MCHID!,
  apiV3Key: process.env.WXPAY_API_V3_KEY!,
  serialNo: process.env.WXPAY_SERIAL_NO!,
  privateKey,
  // Recommended: WeChat Pay Public Key mode
  wxpayPublicKeyId: process.env.WXPAY_PUBLIC_KEY_ID,
  wxpayPublicKey: process.env.WXPAY_PUBLIC_KEY_PATH,
});

const jsapi = new JsapiService(client);

// Create a prepay order
const { data } = await jsapi.createOrder({
  appid: process.env.WXPAY_APPID!,
  mchid: process.env.WXPAY_MCHID!,
  description: 'Pro Plan Subscription',
  out_trade_no: `ORDER_${Date.now()}`,
  amount: { total: 100 }, // in CNY cents (100 = 1.00 CNY)
  payer: { openid: '<user-openid>' },
  notify_url: 'https://api.example.com/wxpay/notify',
});

// Generate signed parameters for WeixinJSBridge / wx.requestPayment
const bridgeConfig = buildJsapiBridgeConfig(process.env.WXPAY_APPID!, data.prepay_id, privateKey);
console.log(bridgeConfig);
```

> Tip: You can also use `jsapi.prepayWithRequestPayment(request, privateKey)` to create the order and generate the signed client bridge parameters in one call.

### 2. Verify & Decrypt Webhook Callbacks

Always pass the **unmodified raw UTF-8 HTTP request body** (for Express, mount `express.raw({ type: 'application/json' })` on the webhook route):

```ts
import { CallbackHandler } from 'wxpay-nodejs-sdk';

const handler = new CallbackHandler(process.env.WXPAY_API_V3_KEY!, client.certificates);

const callback = handler.processTransactionCallback(headers, rawBody);
console.log(callback.data.out_trade_no, callback.data.trade_state);
```

### 3. Platform Certificate Auto-Refresh (Optional)

If you use Platform Certificates (or Hybrid mode during migration to WeChat Pay Public Key):

```ts
import { CertificateService } from 'wxpay-nodejs-sdk';

const certService = new CertificateService(client);

// Download and cache immediately
await certService.downloadAndUpdate();

// Or schedule automatic hourly refresh
const stopAutoUpdate = client.certificates.startAutoUpdate(
  async () => {
    const { data: certs } = await certService.downloadCertificates();
    return new Map(certs.map((cert) => [cert.serialNo, cert.certificatePem]));
  },
  { intervalMs: 60 * 60 * 1000 },
);
```

### 4. Structured Error Handling

```ts
import { WxPayError, ServiceException, ValidationException } from 'wxpay-nodejs-sdk';

try {
  await jsapi.queryOrderByOutTradeNo('ORDER_123456');
} catch (error) {
  if (error instanceof ServiceException) {
    console.error('WeChat Pay API error:', error.status, error.code, error.message);
  } else if (error instanceof ValidationException) {
    console.error('Signature verification failed:', error.message);
  } else if (error instanceof WxPayError) {
    console.error('SDK error:', error.code, error.message);
  }
}
```

---

## Supported API Services (42 Services)

Every service maps directly to the [Official WeChat Pay API v3 specification](https://pay.weixin.qq.com/doc/v3/merchant/4012062524).

| Category                            | Exported Services                                                                                                                                                                        | Capabilities                                                                                                                                                   |
| :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Payments & Refunds (5)**     | `JsapiService`, `AppService`, `H5Service`, `NativeService`, `RefundService`                                                                                                              | JSAPI / Mini Program, App, H5, Native QR orders, order query/close, refunds & abnormal refunds                                                                 |
| **Combine Payments (5)**            | `CombineService`, `CombineMiniProgramService`, `CombineH5Service`, `CombineAppService`, `CombineNativeService`                                                                           | Multi-sub-order combine checkout across JSAPI, Mini Program, H5, App, and Native                                                                               |
| **Service Provider / Partner (4)**  | `PartnerJsapiService`, `PartnerAppService`, `PartnerH5Service`, `PartnerNativeService`                                                                                                   | Partner-mode orders (`sp_appid` / `sp_mchid` / `sub_mchid`), query, close, and bridge signing                                                                  |
| **Transfers (4)**                   | `MerchantTransferService`, `TransferBatchService`, `PartnerTransferService`, `PartnerTransferBatchService`                                                                               | Merchant transfers, authorization, electronic receipts, and batch transfers (direct & partner)                                                                 |
| **Profit Sharing & E-Commerce (5)** | `ProfitSharingService`, `BrandProfitSharingService`, `EcommerceProfitSharingService`, `EcommerceRefundService`, `EcommerceSubsidyService`                                                | Merchant/brand/e-commerce profit sharing, receivers, unfreeze, return orders, e-commerce refunds & subsidies                                                   |
| **Marketing & Operations (8)**      | `CouponService`, `MerchantExclusiveCouponService`, `PayGiftActivityService`, `PartnershipService`, `GoldPlanService`, `RetailStoreService`, `BusinessCircleService`, `SmartGuideService` | Favor coupons, merchant exclusive coupons, pay-gift campaigns, partnerships, Gold Plan, retail store, business circles, smart guide                            |
| **Industry & Credit (6)**           | `PayScoreService`, `ParkingService`, `ScanAndRideService`, `MedInsService`, `PayrollCardService`, `LoveFeastService`                                                                     | WeChat Pay Score, smart parking, ETC transit authorization & highway billing, medical insurance, payroll card, Love Feast                                      |
| **Platform & Utilities (5)**        | `BillService`, `MediaService`, `ComplaintService`, `SecurityService`, `CertificateService`                                                                                               | Trade/fund-flow/profit-sharing bills (SHA-1 verify raw bytes then gunzip), merchant & marketing media upload, complaints 2.0, echo test, platform certificates |

### Additional Exports

- **Core**: `WxPayClient`, `CertificateManager`, `CallbackHandler` (21 typed callback processors covering transactions, combine orders, refunds, profit sharing, Pay Score, parking, transfers, coupons, complaints, medical insurance, and business circles).
- **Client Payment Bridges (23 helpers)**: `buildJsapiBridgeConfig`, `buildMiniProgramBridgeConfig`, `buildAppBridgeConfig`, `buildPayScore*BridgeConfig`, `buildMerchantTransfer*BridgeConfig`, `buildParking*Bridge*`, `buildMedIns*BridgeConfig`, `buildH5CouponUrl`, and raw sign helpers (`generatePaySign`, `generateAppPaySign`, `generatePayScorePaySign`, `generateNonceStr`).
- **Cryptography & PEM Utilities**: `sign`, `verifySignature`, `buildSignString`, `buildAuthorization`, `oaepEncrypt`, `oaepDecrypt`, `registerSensitiveFields`, `encryptSensitiveFields`, `decryptSensitiveFields`, `loadCertificate`, `loadPrivateKey`, `loadPublicKey`, `getCertificateSerialNumber`, `isCertificateValid`.
- **Exception Hierarchy**: `WxPayError`, `ServiceException`, `ValidationException`, `HttpException`, `DecryptionException`, `MalformedMessageException`.

---

## AI / Coding Agent Integration

- **[`llms.txt`](./llms.txt)**: Compact, hallucination-free SDK reference formatted for AI coding agents (Grok Build, Claude, Cursor, etc.).
- **[Grok Function Calling Example](./examples/grok-payment-agent.mts)**: End-to-end TypeScript example demonstrating how to connect xAI's **Grok API** (`https://api.x.ai/v1/chat/completions`) to `wxpay-nodejs-sdk` via structured tool calling with safety guardrails and a local `--mock` mode. See [`examples/README.md`](./examples/README.md).

---

## Documentation

- [Quick Start Guide](./docs/quickstart.md)
- [Express End-to-End Example](./docs/example.md)
- [Webhook Callback Verification Guide](./docs/callback.md)
- [AI Agent Examples](./examples/README.md)
- [Changelog](./CHANGELOG.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Security Policy](./SECURITY.md)

---

## Development

```bash
npm ci
npm run typecheck      # Strict TypeScript check
npm run lint           # ESLint (zero warnings)
npm run format:check   # Prettier check
npm run test:coverage  # Vitest + v8 coverage (>= 90% lines/functions/branches)
npm run build          # tsup dual ESM + CJS + DTS build
```

---

## Disclaimer

1. This is a **community open-source project** maintained independently and is **not an official WeChat Pay SDK**.
2. This SDK wraps WeChat Pay API v3 HTTP interfaces and cryptographic specifications; it does not guarantee completeness or real-time alignment with all WeChat Pay policy changes.
3. Always consult the [Official WeChat Pay API v3 Documentation](https://pay.weixin.qq.com/doc/v3/merchant/4012062524) and thoroughly test in staging before production deployment.
4. The authors and contributors assume no liability for financial or operational losses resulting from the use of this SDK.

## License

[MIT](./LICENSE)
