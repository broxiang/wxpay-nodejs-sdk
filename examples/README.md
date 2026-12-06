# Examples

## xAI Grok Function Calling Payment Agent (`grok-payment-agent.mts`)

Demonstrates how to wire xAI's **Grok API** (`https://api.x.ai/v1/chat/completions`) to `wxpay-nodejs-sdk` using native `fetch` and structured tool calling — with **zero extra runtime dependencies**.

### Safety Guardrails Built In

- **Read-only by default**: `wxpay_query_order` and `wxpay_query_refund` are available by default; order creation (`wxpay_create_native_order`) requires explicit `ALLOW_WRITE_TOOLS=true`.
- **Hard amount cap**: Agent-created orders are capped at `10000` fen (`100.00 CNY`) to prevent runaway charges.
- **No hardcoded credentials**: All keys are read from environment variables or bypassed via `--mock`.

### Run Locally in Zero-Credential Mock Mode

Requires Node.js `>= 22.6` (native TypeScript execution) or `tsx`:

```bash
npm run build
node examples/grok-payment-agent.mts --mock
```

### Run Against Live xAI Grok API (with Mock WeChat Pay)

```bash
XAI_API_KEY=xai-your-key \
XAI_MODEL=grok-4-fast-reasoning \
node examples/grok-payment-agent.mts --mock-wxpay "Check the payment status of ORDER_20261206_001"
```

### Run Against Both Live Grok API and WeChat Pay

```bash
XAI_API_KEY=xai-your-key \
WXPAY_MCHID=your_mchid \
WXPAY_API_V3_KEY=your_32_char_api_v3_key \
WXPAY_SERIAL_NO=your_cert_serial_no \
WXPAY_PRIVATE_KEY_PATH=/path/to/apiclient_key.pem \
WXPAY_PUBLIC_KEY_ID=PUB_KEY_ID_xxx \
WXPAY_PUBLIC_KEY_PATH=/path/to/pub_key.pem \
node examples/grok-payment-agent.mts "Check order ORDER_20261206_001"
```
