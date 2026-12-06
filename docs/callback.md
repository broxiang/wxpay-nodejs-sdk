# 回调通知处理 / Webhook Callbacks

## 基本用法

```ts
import { CallbackHandler } from 'wxpay-nodejs-sdk';

const handler = new CallbackHandler(process.env.WXPAY_API_V3_KEY!, client.certificates);

// 支付成功回调
const callback = handler.processTransactionCallback(headers, rawBody);
console.log(callback.data.out_trade_no, callback.data.trade_state);

// 退款回调
const refund = handler.processRefundCallback(headers, rawBody);
console.log(refund.data.out_refund_no, refund.data.refund_status);
```

## Express 示例

> 关键点：必须使用 `express.raw({ type: 'application/json' })` 保留原始 HTTP 请求体用于 RSA-SHA256 验签，切勿先经 `express.json()` 解析再 `JSON.stringify`。

```ts
import express from 'express';

app.use('/api/wxpay/notify', express.raw({ type: 'application/json' }));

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
    const callback = handler.processTransactionCallback(headers, rawBody);

    // 根据 callback.data.out_trade_no 做幂等更新，校验金额与商户号...

    res.status(200).json({ code: 'SUCCESS', message: '成功' });
  } catch {
    res.status(500).json({ code: 'FAIL', message: '失败' });
  }
});
```

## 注意事项

- 回调通知必须在 **5 秒内** 返回 HTTP 200 应答，否则微信支付会按退避策略重复通知。
- 业务处理必须基于 `out_trade_no` / `out_refund_no` 做幂等控制，并校验订单金额是否一致。
- 详细规范请参考 [微信支付官方文档 - 支付通知](https://pay.weixin.qq.com/doc/v3/merchant/4012791861)。
