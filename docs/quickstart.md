# 快速开始 / Quick Start

## 前置条件

- 微信支付商户号（`mchid`）、AppID（`appid`）、32 位 APIv3 密钥（`apiV3Key`）、商户 API 证书序列号与私钥（`apiclient_key.pem`）
- 微信支付公钥（推荐，`wxpayPublicKeyId` + `wxpayPublicKey`）或平台证书（[官方申请指南](https://pay.weixin.qq.com/doc/v3/merchant/4012062524)）
- Node.js `>= 18.0.0`

## 安装

```bash
npm install wxpay-nodejs-sdk
```

## 初始化客户端

### 方式一：微信支付公钥模式（官方推荐）

```ts
import fs from 'node:fs';
import { WxPayClient, JsapiService } from 'wxpay-nodejs-sdk';

const privateKey = fs.readFileSync(process.env.WXPAY_PRIVATE_KEY_PATH!, 'utf-8');

const client = new WxPayClient({
  mchid: process.env.WXPAY_MCHID!,
  apiV3Key: process.env.WXPAY_API_V3_KEY!,
  serialNo: process.env.WXPAY_SERIAL_NO!,
  privateKey,
  wxpayPublicKeyId: process.env.WXPAY_PUBLIC_KEY_ID!,
  wxpayPublicKey: process.env.WXPAY_PUBLIC_KEY_PATH!,
});

const jsapi = new JsapiService(client);
```

### 方式二：平台证书模式 / 组合验签过渡模式

```ts
import { CertificateService } from 'wxpay-nodejs-sdk';

const certService = new CertificateService(client);

// 启动时下载并解密缓存平台证书
await certService.downloadAndUpdate();

// 如果同时配置了 wxpayPublicKeyId + wxpayPublicKey，client.certificates.isCombinedMode() 将返回 true，
// 自动兼容平台证书向微信支付公钥的灰度迁移。
```

## 发起 JSAPI / 小程序下单

```ts
const { data, bridgeConfig } = await jsapi.prepayWithRequestPayment(
  {
    appid: process.env.WXPAY_APPID!,
    mchid: process.env.WXPAY_MCHID!,
    description: '测试商品',
    out_trade_no: `ORDER_${Date.now()}`,
    notify_url: 'https://your-domain.com/api/wxpay/notify',
    amount: { total: 100 }, // 单位：分
    payer: { openid: '<user-openid>' },
  },
  privateKey,
);

console.log('prepay_id:', data.prepay_id);
console.log('前端调起参数:', bridgeConfig);
```

> 参数说明请参考 [微信支付官方文档 - JSAPI 下单](https://pay.weixin.qq.com/doc/v3/merchant/4012791856)。

## 下一步

- [Express 完整示例](./example.md) — 包含下单、生成调起参数与回调验签
- [回调通知指南](./callback.md) — 支付、退款与常见回调处理规范
- [AI Agent 集成示例](../examples/README.md) — Grok Function Calling 工具调用示例
- [微信支付官方文档](https://pay.weixin.qq.com/doc/v3/merchant/4012062524)
