/**
 * xAI Grok Function Calling + wxpay-nodejs-sdk Example
 *
 * Demonstrates how an AI agent powered by xAI's Grok API
 * (https://api.x.ai/v1/chat/completions) can safely invoke WeChat Pay API v3
 * tools through `wxpay-nodejs-sdk` with zero additional runtime dependencies.
 *
 * Usage:
 *   1. Build the SDK first:
 *      npm run build
 *
 *   2. Run in zero-credential mock mode (verifies the full tool-calling loop locally):
 *      node examples/grok-payment-agent.mts --mock
 *
 *   3. Run against live xAI Grok API (and WeChat Pay / mock WeChat Pay):
 *      XAI_API_KEY=xai-... node examples/grok-payment-agent.mts --mock-wxpay "Check order ORDER_20261206_001"
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  JsapiService,
  NativeService,
  RefundService,
  WxPayClient,
  WxPayError,
} from 'wxpay-nodejs-sdk';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}

interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface GrokChatCompletionResponse {
  choices: {
    message: ChatMessage;
    finish_reason: string;
  }[];
}

const MAX_ORDER_AMOUNT_FEN = 10_000; // Safety guardrail: 100.00 CNY max for agent-created orders

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'wxpay_query_order',
      description: 'Query a WeChat Pay order status by merchant order number (out_trade_no).',
      parameters: {
        type: 'object',
        properties: {
          out_trade_no: {
            type: 'string',
            description: 'Merchant order ID, e.g. ORDER_20261206_001',
          },
        },
        required: ['out_trade_no'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'wxpay_query_refund',
      description: 'Query a WeChat Pay refund record by merchant refund number (out_refund_no).',
      parameters: {
        type: 'object',
        properties: {
          out_refund_no: {
            type: 'string',
            description: 'Merchant refund ID, e.g. REFUND_20261206_001',
          },
        },
        required: ['out_refund_no'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'wxpay_create_native_order',
      description:
        'Create a WeChat Pay Native QR checkout order and return code_url. Guarded by ALLOW_WRITE_TOOLS=true and an amount cap.',
      parameters: {
        type: 'object',
        properties: {
          description: {
            type: 'string',
            description: 'Short product description shown in WeChat checkout',
          },
          out_trade_no: {
            type: 'string',
            description: 'Unique merchant order number',
          },
          total_fen: {
            type: 'integer',
            description: 'Order amount in CNY cents (100 = 1.00 CNY)',
          },
        },
        required: ['description', 'out_trade_no', 'total_fen'],
      },
    },
  },
] as const;

function createMockWxPayFetch(): typeof fetch {
  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    if (url.includes('/v3/pay/transactions/out-trade-no/')) {
      const outTradeNo = new URL(url).pathname.split('/').pop() ?? 'UNKNOWN';
      return new Response(
        JSON.stringify({
          appid: 'wx_demo_appid',
          mchid: 'DEMO_MCHID',
          out_trade_no: outTradeNo,
          transaction_id: '420000202612060000000001',
          trade_type: 'JSAPI',
          trade_state: 'SUCCESS',
          trade_state_desc: '支付成功',
          success_time: '2026-12-06T12:00:00+08:00',
          amount: { total: 2990, payer_total: 2990, currency: 'CNY', payer_currency: 'CNY' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/v3/refund/domestic/refunds/')) {
      const outRefundNo = new URL(url).pathname.split('/').pop() ?? 'UNKNOWN';
      return new Response(
        JSON.stringify({
          refund_id: '503000202612060000000001',
          out_refund_no: outRefundNo,
          transaction_id: '420000202612060000000001',
          out_trade_no: 'ORDER_20261206_001',
          status: 'SUCCESS',
          amount: { total: 2990, refund: 2990, currency: 'CNY' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/v3/pay/transactions/native')) {
      return new Response(
        JSON.stringify({
          code_url: 'weixin://wxpay/bizpayurl?pr=demoMockQrCode2026',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'Mock endpoint not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return mockFetch;
}

function createWxPayClient(useMockWxPay: boolean): WxPayClient {
  if (useMockWxPay) {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });

    return new WxPayClient({
      mchid: 'DEMO_MCHID',
      apiV3Key: 'demo_apiv3_key_32_chars_padding!',
      serialNo: 'DEMO_SERIAL_NO',
      privateKey,
      enableResponseVerification: false,
      customFetch: createMockWxPayFetch(),
    });
  }

  const mchid = process.env['WXPAY_MCHID'];
  const apiV3Key = process.env['WXPAY_API_V3_KEY'];
  const serialNo = process.env['WXPAY_SERIAL_NO'];
  const privateKeyPath = process.env['WXPAY_PRIVATE_KEY_PATH'];

  if (!mchid || !apiV3Key || !serialNo || !privateKeyPath) {
    throw new Error(
      'Missing WeChat Pay env vars (WXPAY_MCHID, WXPAY_API_V3_KEY, WXPAY_SERIAL_NO, WXPAY_PRIVATE_KEY_PATH). Pass --mock or --mock-wxpay to run without live credentials.',
    );
  }

  return new WxPayClient({
    mchid,
    apiV3Key,
    serialNo,
    privateKey: fs.readFileSync(privateKeyPath, 'utf-8'),
    wxpayPublicKeyId: process.env['WXPAY_PUBLIC_KEY_ID'],
    wxpayPublicKey: process.env['WXPAY_PUBLIC_KEY_PATH'],
  });
}

async function executePaymentTool(
  client: WxPayClient,
  toolName: string,
  rawArgs: string,
  allowWriteTools: boolean,
): Promise<string> {
  const args = JSON.parse(rawArgs) as Record<string, unknown>;
  const jsapi = new JsapiService(client);
  const nativePay = new NativeService(client);
  const refund = new RefundService(client);

  try {
    if (toolName === 'wxpay_query_order') {
      const outTradeNo = String(args['out_trade_no'] ?? '');
      const { data } = await jsapi.queryOrderByOutTradeNo(outTradeNo);
      return JSON.stringify({ ok: true, order: data });
    }

    if (toolName === 'wxpay_query_refund') {
      const outRefundNo = String(args['out_refund_no'] ?? '');
      const { data } = await refund.queryByOutRefundNo({ outRefundNo });
      return JSON.stringify({ ok: true, refund: data });
    }

    if (toolName === 'wxpay_create_native_order') {
      if (!allowWriteTools) {
        return JSON.stringify({
          ok: false,
          error: 'Write tools are disabled. Set ALLOW_WRITE_TOOLS=true to enable order creation.',
        });
      }

      const totalFen = Number(args['total_fen']);
      if (!Number.isInteger(totalFen) || totalFen <= 0 || totalFen > MAX_ORDER_AMOUNT_FEN) {
        return JSON.stringify({
          ok: false,
          error: `total_fen must be an integer between 1 and ${MAX_ORDER_AMOUNT_FEN} (100.00 CNY cap).`,
        });
      }

      const { data } = await nativePay.createOrder({
        appid: process.env['WXPAY_APPID'] ?? 'wx_demo_appid',
        mchid: client.mchid,
        description: String(args['description'] ?? 'Order'),
        out_trade_no: String(args['out_trade_no'] ?? `ORDER_${Date.now()}`),
        notify_url: process.env['WXPAY_NOTIFY_URL'] ?? 'https://api.example.com/wxpay/notify',
        amount: { total: totalFen },
      });

      return JSON.stringify({ ok: true, code_url: data.code_url });
    }

    return JSON.stringify({ ok: false, error: `Unknown tool: ${toolName}` });
  } catch (error) {
    if (error instanceof WxPayError) {
      return JSON.stringify({
        ok: false,
        status: error.status,
        code: error.code,
        message: error.message,
      });
    }
    return JSON.stringify({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function callGrokApi(messages: ChatMessage[]): Promise<GrokChatCompletionResponse> {
  const apiKey = process.env['XAI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'Missing XAI_API_KEY. Pass --mock to simulate Grok locally without an API key.',
    );
  }

  const baseUrl = process.env['XAI_BASE_URL'] ?? 'https://api.x.ai/v1';
  const model = process.env['XAI_MODEL'] ?? 'grok-4-fast-reasoning';

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: 0,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`xAI Grok API error (${response.status}): ${errorText}`);
  }

  return (await response.json()) as GrokChatCompletionResponse;
}

function createMockGrokCompletion(messages: ChatMessage[]): GrokChatCompletionResponse {
  const hasToolResult = messages.some((m) => m.role === 'tool');

  if (!hasToolResult) {
    return {
      choices: [
        {
          finish_reason: 'tool_calls',
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'call_mock_order_001',
                type: 'function',
                function: {
                  name: 'wxpay_query_order',
                  arguments: JSON.stringify({ out_trade_no: 'ORDER_20261206_001' }),
                },
              },
            ],
          },
        },
      ],
    };
  }

  const lastTool = [...messages].reverse().find((m) => m.role === 'tool');
  return {
    choices: [
      {
        finish_reason: 'stop',
        message: {
          role: 'assistant',
          content: `Order lookup completed via wxpay-nodejs-sdk.\nTool output: ${lastTool?.content ?? '{}'}`,
        },
      },
    ],
  };
}

async function main(): Promise<void> {
  const cliArgs = process.argv.slice(2);
  const fullMock = cliArgs.includes('--mock');
  const mockWxPay = fullMock || cliArgs.includes('--mock-wxpay');
  const allowWriteTools = process.env['ALLOW_WRITE_TOOLS'] === 'true';
  const userPrompt =
    cliArgs.find((arg) => !arg.startsWith('--')) ??
    'Check the payment status of WeChat Pay order ORDER_20261206_001.';

  const client = createWxPayClient(mockWxPay);

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'You are a WeChat Pay operations assistant backed by wxpay-nodejs-sdk. Use tools to inspect order or refund states accurately and report amounts in CNY (total / 100).',
    },
    { role: 'user', content: userPrompt },
  ];

  for (let turn = 0; turn < 4; turn += 1) {
    const completion = fullMock ? createMockGrokCompletion(messages) : await callGrokApi(messages);
    const choice = completion.choices[0];
    if (!choice) {
      throw new Error('Grok returned an empty choices array.');
    }

    const assistantMessage = choice.message;
    messages.push(assistantMessage);

    if (!assistantMessage.tool_calls || assistantMessage.tool_calls.length === 0) {
      console.log('\n[Grok Assistant]\n');
      console.log(assistantMessage.content ?? '(empty response)');
      return;
    }

    for (const toolCall of assistantMessage.tool_calls) {
      console.log(`[Tool Call] ${toolCall.function.name}(${toolCall.function.arguments})`);
      const result = await executePaymentTool(
        client,
        toolCall.function.name,
        toolCall.function.arguments,
        allowWriteTools,
      );
      console.log(`[Tool Result] ${result}`);
      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: result,
      });
    }
  }
}

void main().catch((error: unknown) => {
  console.error('Agent execution failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
