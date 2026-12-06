# 使用示例 / End-to-End Express Example

一个完整的微信支付后端示例（Express + `wxpay-nodejs-sdk`），采用微信支付公钥模式并覆盖下单、调起签名与回调验签解密。

> 完整的前后端集成规范请参考 [微信支付官方文档](https://pay.weixin.qq.com/doc/v3/merchant/4012062524)。

## 后端代码

```ts
import fs from 'node:fs';
import express from 'express';
import {
  WxPayClient,
  JsapiService,
  CallbackHandler,
  buildJsapiBridgeConfig,
} from 'wxpay-nodejs-sdk';

const privateKey = fs.readFileSync(process.env.WXPAY_PRIVATE_KEY_PATH!, 'utf-8');

const client = new WxPayClient({
  mchid: process.env.WXPAY_MCHID!,
  apiV3Key: process.env.WXPAY_API_V3_KEY!,
  serialNo: process.env.WXPAY_SERIAL_NO!,
  privateKey,
  wxpayPublicKeyId: process.env.WXPAY_PUBLIC_KEY_ID,
  wxpayPublicKey: process.env.WXPAY_PUBLIC_KEY_PATH,
});

const jsapi = new JsapiService(client);
const callbackHandler = new CallbackHandler(process.env.WXPAY_API_V3_KEY!, client.certificates);

const app = express();

// 注意：回调路由必须在 express.json() 之前挂载 express.raw()，确保验签拿到原始请求体
app.use('/api/wxpay/notify', express.raw({ type: 'application/json' }));
app.use(express.json());

// 1. 下单
app.post('/api/pay/create-order', async (req, res) => {
  const { data } = await jsapi.createOrder({
    appid: process.env.WXPAY_APPID!,
    mchid: process.env.WXPAY_MCHID!,
    description: '商品描述',
    out_trade_no: `ORDER_${Date.now()}`,
    notify_url: 'https://your-domain.com/api/wxpay/notify',
    amount: { total: Number(req.body.amount) || 100 },
    payer: { openid: String(req.body.openid) },
  });
  res.json({ prepayId: data.prepay_id });
});

// 2. 生成调起支付参数
app.post('/api/pay/bridge-config', (req, res) => {
  const config = buildJsapiBridgeConfig(
    process.env.WXPAY_APPID!,
    String(req.body.prepayId),
    privateKey,
  );
  res.json(config);
});

// 3. 支付回调
app.post('/api/wxpay/notify', (req, res) => {
  try {
    const headers = {
      'wechatpay-signature': req.headers['wechatpay-signature'] as string,
      'wechatpay-timestamp': req.headers['wechatpay-timestamp'] as string,
      'wechatpay-nonce': req.headers['wechatpay-nonce'] as string,
      'wechatpay-serial': req.headers['wechatpay-serial'] as string,
      'wechatpay-signature-type': req.headers['wechatpay-signature-type'] as string | undefined,
    };
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf-8') : String(req.body);
    const callback = callbackHandler.processTransactionCallback(headers, rawBody);

    // 幂等处理业务逻辑（核对 callback.data.out_trade_no 与金额）...
    console.log('Payment notified:', callback.data.out_trade_no, callback.data.trade_state);

    res.status(200).json({ code: 'SUCCESS', message: '成功' });
  } catch {
    res.status(500).json({ code: 'FAIL', message: '失败' });
  }
});

app.listen(3000, () => {
  console.log('WeChat Pay demo server listening on http://localhost:3000');
});
```
