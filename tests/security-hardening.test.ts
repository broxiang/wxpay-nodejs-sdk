import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import util from 'node:util';
import { WxPayClient } from '../src/core/client.js';
import { CertificateManager } from '../src/core/certificate.js';
import { CertificateService } from '../src/services/certificate.js';
import { CallbackHandler } from '../src/services/callback.js';
import { PartnerJsapiService } from '../src/services/partner-jsapi.js';
import { PartnerAppService } from '../src/services/partner-app.js';
import { PartnerH5Service } from '../src/services/partner-h5.js';
import { PartnerNativeService } from '../src/services/partner-native.js';
import { PartnerTransferService } from '../src/services/partner-transfer.js';
import {
  registerSensitiveFields,
  encryptSensitiveFields,
  decryptSensitiveFields,
} from '../src/utils/sensitive.js';
import {
  ValidationException,
  DecryptionException,
  MalformedMessageException,
  HttpException,
  ServiceException,
} from '../src/utils/exceptions.js';
import { encodePathSegment, parseResponse } from '../src/utils/http.js';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const API_V3_KEY = '0123456789abcdef0123456789abcdef';
const CERT_SERIAL = '5157F09EFDC096DE15EBE81A47057A7232F1B8E1';

describe('Security Hardening & Protocol Compliance', () => {
  describe('Credential redaction (toJSON & util.inspect)', () => {
    it('should redact privateKey and apiV3Key on WxPayClient, CertificateManager, and CallbackHandler', () => {
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
      });

      const clientJson = JSON.stringify(client);
      const clientInspect = util.inspect(client);
      expect(clientJson).not.toContain(API_V3_KEY);
      expect(clientJson).not.toContain('BEGIN PRIVATE KEY');
      expect(clientInspect).not.toContain(API_V3_KEY);
      expect(clientInspect).not.toContain('BEGIN PRIVATE KEY');

      const handler = new CallbackHandler(API_V3_KEY, client.certificates);
      expect(JSON.stringify(handler)).not.toContain(API_V3_KEY);
      expect(util.inspect(handler)).not.toContain(API_V3_KEY);
    });
  });

  describe('Fail-Closed verification, Failover safety, relative downloadRaw, and upload sanitization', () => {
    it('should reject unsigned 200 responses when enableResponseVerification is true (default)', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      await expect(client.get('/v3/test')).rejects.toThrow(ValidationException);
    });

    it('should NOT retry non-idempotent POST requests on network failure (prevent duplicate charge)', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        enableResponseVerification: false,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      await expect(client.post('/v3/pay/transactions/jsapi', { amount: 1 })).rejects.toThrow(
        HttpException,
      );
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should respect enableFailover: false even for GET requests', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        enableFailover: false,
        enableResponseVerification: false,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      await expect(client.get('/v3/test')).rejects.toThrow(HttpException);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should support relative API paths in downloadRaw (e.g. complaint images)', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200 }));
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      const res = await client.downloadRaw('/v3/merchant-service/images/MEDIA_001');
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch.mock.calls[0]?.[0]).toBe(
        'https://api.mch.weixin.qq.com/v3/merchant-service/images/MEDIA_001',
      );
      expect(res.data.equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
    });

    it('should sanitize filename, auto-compute sha256 meta, and infer image MIME on upload', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ media_id: 'M1' }), { status: 200 }));
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        enableResponseVerification: false,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      const buf = Buffer.from('jpeg-binary-content');
      const expectedSha256 = crypto.createHash('sha256').update(buf).digest('hex');

      await client.upload('/v3/merchant/media/upload', buf, '../evil\r\n"photo.jpg');

      const init = mockFetch.mock.calls[0]?.[1] as RequestInit;
      const bodyStr = (init.body as Buffer).toString('utf-8');
      expect(bodyStr).toContain(expectedSha256);
      expect(bodyStr).toContain('Content-Type: image/jpeg');
      expect(bodyStr).not.toContain('evil\r\n');
    });

    it('should support DELETE requests with optional JSON body', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        enableResponseVerification: false,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      await client.delete('/v3/test/resource', undefined, { openid: 'u1' });
      const init = mockFetch.mock.calls[0]?.[1] as RequestInit;
      expect(init.method).toBe('DELETE');
      expect(init.body).toBe(JSON.stringify({ openid: 'u1' }));
    });
  });

  describe('CallbackHandler hardening', () => {
    function signBody(body: string, timestamp: string, nonce: string): string {
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(`${timestamp}\n${nonce}\n${body}\n`);
      signer.end();
      return signer.sign(privateKey, 'base64');
    }

    function encryptPayload(payload: object, nonce: string, aad?: string): string {
      const cipher = crypto.createCipheriv(
        'aes-256-gcm',
        Buffer.from(API_V3_KEY, 'utf-8'),
        Buffer.from(nonce, 'utf-8'),
      );
      cipher.setAAD(Buffer.from(aad ?? '', 'utf-8'));
      const encrypted = Buffer.concat([
        cipher.update(JSON.stringify(payload), 'utf-8'),
        cipher.final(),
      ]);
      return Buffer.concat([encrypted, cipher.getAuthTag()]).toString('base64');
    }

    it('should accept mixed-case HTTP headers and optional associated_data', () => {
      const certs = new CertificateManager(API_V3_KEY);
      certs.setPublicKey('SERIAL_001', publicKey);
      const handler = new CallbackHandler(API_V3_KEY, certs);

      const nonce = '123456789012';
      const notification = {
        id: 'EVT001',
        create_time: '2026-01-01T00:00:00+08:00',
        event_type: 'TRANSACTION.SUCCESS',
        resource_type: 'encrypt-resource',
        summary: '支付成功',
        resource: {
          original_type: 'transaction',
          algorithm: 'AEAD_AES_256_GCM',
          ciphertext: encryptPayload({ out_trade_no: 'ORD_1' }, nonce),
          nonce,
        },
      };
      const body = JSON.stringify(notification);
      const timestamp = String(Math.floor(Date.now() / 1000));
      const sig = signBody(body, timestamp, nonce);

      const result = handler.process<{ out_trade_no: string }>(
        {
          'Wechatpay-Serial': 'SERIAL_001',
          'Wechatpay-Signature': sig,
          'Wechatpay-Timestamp': timestamp,
          'Wechatpay-Nonce': nonce,
        },
        body,
      );
      expect(result.data.out_trade_no).toBe('ORD_1');
    });

    it('should reject WECHATPAY/SIGNTEST/ callback probe signatures with ValidationException', () => {
      const certs = new CertificateManager(API_V3_KEY);
      certs.setPublicKey('SERIAL_001', publicKey);
      const handler = new CallbackHandler(API_V3_KEY, certs);

      expect(() =>
        handler.verifySignature(
          {
            'wechatpay-serial': 'SERIAL_001',
            'wechatpay-signature': 'WECHATPAY/SIGNTEST/probe',
            'wechatpay-timestamp': '1700000000',
            'wechatpay-nonce': 'nonce',
          },
          '{}',
        ),
      ).toThrow(ValidationException);
    });

    it('should throw typed DecryptionException for multi-byte non-32-byte key and MalformedMessageException for missing resource', () => {
      const certs = new CertificateManager(API_V3_KEY);
      const badKeyHandler = new CallbackHandler('中文密钥会导致字节长度超过三十二字节哦', certs);

      expect(() =>
        badKeyHandler.decryptNotification({
          id: '1',
          create_time: '2026-01-01',
          event_type: 'TEST',
          resource_type: 'encrypt-resource',
          summary: '',
          resource: {
            original_type: 'test',
            algorithm: 'AEAD_AES_256_GCM',
            ciphertext: Buffer.alloc(32).toString('base64'),
            nonce: '123456789012',
          },
        }),
      ).toThrow(DecryptionException);

      expect(() =>
        badKeyHandler.decryptNotification(
          {} as unknown as Parameters<CallbackHandler['decryptNotification']>[0],
        ),
      ).toThrow(MalformedMessageException);
    });
  });

  describe('Path segment encoding & Partner sub_appid / partnerId compliance', () => {
    it('should encode special characters and slashes in path segments', () => {
      expect(encodePathSegment('ORDER/../../admin?x=1')).toBe('ORDER%2F..%2F..%2Fadmin%3Fx%3D1');
    });

    it('should prefer sub_appid in PartnerJsapiService and pair sub_appid with sub_mchid in PartnerAppService', async () => {
      const mockClient = {
        mchid: '1900000100',
        post: vi
          .fn()
          .mockResolvedValue({ status: 200, headers: {}, data: { prepay_id: 'PREPAY_1' } }),
        get: vi.fn(),
      } as unknown as WxPayClient;

      const jsapi = new PartnerJsapiService(mockClient);
      const jsapiRes = await jsapi.prepayWithRequestPayment(
        {
          sp_appid: 'wx_sp_app',
          sp_mchid: '1900000100',
          sub_appid: 'wx_sub_app',
          sub_mchid: '1900000200',
          description: 'test',
          out_trade_no: 'ORD1',
          notify_url: 'https://example.com/notify',
          amount: { total: 100 },
          payer: { sub_openid: 'openid_1' },
        },
        privateKey,
      );
      expect(jsapiRes.bridgeConfig.appId).toBe('wx_sub_app');

      const app = new PartnerAppService(mockClient);
      const appWithSub = await app.prepayWithRequestPayment(
        {
          sp_appid: 'wx_sp_app',
          sp_mchid: '1900000100',
          sub_appid: 'wx_sub_app',
          sub_mchid: '1900000200',
          description: 'test',
          out_trade_no: 'ORD2',
          notify_url: 'https://example.com/notify',
          amount: { total: 100 },
        },
        privateKey,
      );
      expect(appWithSub.bridgeConfig.appId).toBe('wx_sub_app');
      expect(appWithSub.bridgeConfig.partnerId).toBe('1900000200');

      const appWithoutSub = await app.prepayWithRequestPayment(
        {
          sp_appid: 'wx_sp_app',
          sp_mchid: '1900000100',
          sub_mchid: '1900000200',
          description: 'test',
          out_trade_no: 'ORD3',
          notify_url: 'https://example.com/notify',
          amount: { total: 100 },
        },
        privateKey,
      );
      expect(appWithoutSub.bridgeConfig.appId).toBe('wx_sp_app');
      expect(appWithoutSub.bridgeConfig.partnerId).toBe('1900000100');
    });

    it('should throw ValidationException when partner query omits out_trade_no or transaction_id', async () => {
      const mockClient = { get: vi.fn(), post: vi.fn() } as unknown as WxPayClient;
      const jsapi = new PartnerJsapiService(mockClient);
      const app = new PartnerAppService(mockClient);
      const h5 = new PartnerH5Service(mockClient);
      const native = new PartnerNativeService(mockClient);

      for (const svc of [jsapi, app, h5, native]) {
        await expect(svc.queryOrderByOutTradeNo({ sp_mchid: '1', sub_mchid: '2' })).rejects.toThrow(
          ValidationException,
        );
        await expect(
          svc.queryOrderByTransactionId({ sp_mchid: '1', sub_mchid: '2' }),
        ).rejects.toThrow(ValidationException);
      }
    });
  });

  describe('PartnerTransferService full coverage', () => {
    let mockClient: {
      post: ReturnType<typeof vi.fn>;
      get: ReturnType<typeof vi.fn>;
      downloadRaw: ReturnType<typeof vi.fn>;
    };
    let service: PartnerTransferService;

    beforeEach(() => {
      mockClient = {
        post: vi.fn().mockResolvedValue({ status: 200, headers: {}, data: { state: 'ACCEPTED' } }),
        get: vi.fn().mockResolvedValue({ status: 200, headers: {}, data: { state: 'SUCCESS' } }),
        downloadRaw: vi.fn().mockResolvedValue({
          status: 200,
          headers: {},
          data: Buffer.from('%PDF-1.4'),
        }),
      };
      service = new PartnerTransferService(mockClient as unknown as WxPayClient);
    });

    it('should cover transfer creation, query, cancel, elecsign, and authorization flows', async () => {
      await service.createTransfer({
        sub_mchid: '1900000200',
        out_bill_no: 'BILL_001',
        transfer_scene_id: '1000',
        openid: 'openid_1',
        transfer_amount: 100,
        transfer_remark: '佣金',
        transfer_scene_report_infos: [{ info_type: '岗位类型', info_content: '外卖员' }],
      });
      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/fund-app/mch-transfer/partner/transfer-bills',
        expect.objectContaining({ out_bill_no: 'BILL_001' }),
      );

      await service.queryTransferByOutBillNo('BILL/001', '1900000200');
      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/fund-app/mch-transfer/partner/transfer-bills/out-bill-no/BILL%2F001',
        { sub_mchid: '1900000200' },
      );

      await service.queryTransferByTransferBillNo('TB_001', '1900000200');
      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/fund-app/mch-transfer/partner/transfer-bills/transfer-bill-no/TB_001',
        { sub_mchid: '1900000200' },
      );

      await service.cancelTransfer('BILL_001', '1900000200');
      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/fund-app/mch-transfer/partner/transfer-bills/out-bill-no/BILL_001/cancel',
        { sub_mchid: '1900000200' },
      );

      await service.applyElecSignByOutBillNo({ sub_mchid: '1900000200', out_bill_no: 'BILL_001' });
      await service.queryElecSignByOutBillNo('BILL_001', '1900000200');
      await service.applyElecSignByTransferBillNo({
        sub_mchid: '1900000200',
        transfer_bill_no: 'TB_001',
      });
      await service.queryElecSignByTransferBillNo('TB_001', '1900000200');
      const pdf = await service.downloadElecSign('https://api.mch.weixin.qq.com/v3/receipt');
      expect(pdf.data.toString()).toContain('%PDF');

      await service.createTransferWithAuthorization({
        sub_mchid: '1900000200',
        appid: 'wx123',
        out_bill_no: 'BILL_002',
        transfer_scene_id: '1000',
        openid: 'openid_1',
        transfer_amount: 200,
        transfer_remark: '结算',
        out_authorization_no: 'AUTH_001',
        user_display_name: '商家',
        authorization_notify_url: 'https://example.com/auth',
        transfer_scene_report_infos: [{ info_type: '岗位类型', info_content: '主播' }],
      });
      await service.createAuthorization({
        sub_mchid: '1900000200',
        out_authorization_no: 'AUTH_001',
        appid: 'wx123',
        openid: 'openid_1',
        transfer_scene_id: '1000',
        user_display_name: '商家',
        authorization_notify_url: 'https://example.com/auth',
      });
      await service.queryAuthorizationByOutAuthorizationNo({
        sub_mchid: '1900000200',
        out_authorization_no: 'AUTH_001',
        is_display_authorization: true,
      });
      await service.createTransferAfterAuthorization({
        sub_mchid: '1900000200',
        appid: 'wx123',
        out_bill_no: 'BILL_003',
        transfer_scene_id: '1000',
        transfer_amount: 300,
        transfer_remark: '免确认结算',
        out_authorization_no: 'AUTH_001',
      });
      await service.closeAuthorization({
        sub_mchid: '1900000200',
        out_authorization_no: 'AUTH_001',
      });

      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/fund-app/mch-transfer/partner/user-confirm-authorization/out-authorization-no/AUTH_001/close',
        { sub_mchid: '1900000200' },
      );
    });
  });

  describe('Edge & branch coverage for CertificateManager, CertificateService, CallbackHandler, Client, HTTP & Sensitive', () => {
    it('should cover CertificateManager decryptAesGcm errors, expired fallback, and util.inspect', () => {
      const mgr = new CertificateManager(API_V3_KEY);
      expect(() => mgr.decryptAesGcm('', '', '123456789012')).toThrow(DecryptionException);
      expect(() => mgr.decryptAesGcm('AAAA', '', '')).toThrow(DecryptionException);
      expect(() =>
        mgr.decryptAesGcm(Buffer.alloc(10).toString('base64'), '', '123456789012'),
      ).toThrow(DecryptionException);
      expect(() =>
        mgr.decryptAesGcm(Buffer.alloc(32).toString('base64'), 'aad', '123456789012'),
      ).toThrow(DecryptionException);

      const badKeyMgr = new CertificateManager('short-key');
      expect(() =>
        badKeyMgr.decryptAesGcm(Buffer.alloc(32).toString('base64'), '', '123456789012'),
      ).toThrow(DecryptionException);

      // All expired -> fallback sorts by expireTime then effectiveTime
      mgr.setPublicKey('EXP_1', publicKey, {
        effectiveTime: '2020-01-01T00:00:00Z',
        expireTime: '2021-01-01T00:00:00Z',
      });
      mgr.setPublicKey('EXP_2', publicKey, {
        effectiveTime: '2020-06-01T00:00:00Z',
        expireTime: '2021-01-01T00:00:00Z',
      });
      expect(mgr.getNewestSerial()).toBe('EXP_2');
      expect(util.inspect(mgr)).not.toContain(API_V3_KEY);
    });

    it('should cover CertificateService default constructor, malformed response, and decryption errors', async () => {
      const mockFetch = vi.fn();
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      const nonce = '123456789012';
      const cipher = crypto.createCipheriv(
        'aes-256-gcm',
        Buffer.from(API_V3_KEY, 'utf-8'),
        Buffer.from(nonce, 'utf-8'),
      );
      cipher.setAAD(Buffer.from('certificate', 'utf-8'));
      const encrypted = Buffer.concat([cipher.update(publicKey, 'utf-8'), cipher.final()]);
      const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]).toString('base64');

      // Default constructor uses client.certificates
      const defaultSvc = new CertificateService(client);
      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                serial_no: 'DEF_CERT_1',
                effective_time: '2025-01-01T00:00:00Z',
                expire_time: '2099-01-01T00:00:00Z',
                encrypt_certificate: {
                  algorithm: 'AEAD_AES_256_GCM',
                  nonce,
                  associated_data: 'certificate',
                  ciphertext,
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );
      const certs = await defaultSvc.downloadAndUpdate();
      expect(certs[0]?.serialNo).toBe('DEF_CERT_1');
      expect(client.certificates.getPublicKey('DEF_CERT_1')).toBe(publicKey);
      expect(util.inspect(defaultSvc)).not.toContain(API_V3_KEY);

      // Malformed response (missing data array)
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));
      await expect(defaultSvc.downloadCertificates()).rejects.toThrow(MalformedMessageException);

      // Explicit bad APIv3 key length
      const badKeySvc = new CertificateService(client, 'short', client.certificates);
      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                serial_no: 'S1',
                effective_time: '2025-01-01Z',
                expire_time: '2099-01-01Z',
                encrypt_certificate: {
                  algorithm: 'AEAD_AES_256_GCM',
                  nonce,
                  associated_data: 'certificate',
                  ciphertext,
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );
      await expect(badKeySvc.downloadCertificates()).rejects.toThrow(DecryptionException);

      // Short ciphertext & corrupted auth tag with explicit key
      const explicitSvc = new CertificateService(client, API_V3_KEY, client.certificates);
      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                serial_no: 'S2',
                effective_time: '2025-01-01Z',
                expire_time: '2099-01-01Z',
                encrypt_certificate: {
                  algorithm: 'AEAD_AES_256_GCM',
                  nonce,
                  associated_data: '',
                  ciphertext: Buffer.alloc(8).toString('base64'),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );
      await expect(explicitSvc.downloadCertificates()).rejects.toThrow(DecryptionException);

      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                serial_no: 'S3',
                effective_time: '2025-01-01Z',
                expire_time: '2099-01-01Z',
                encrypt_certificate: {
                  algorithm: 'AEAD_AES_256_GCM',
                  nonce,
                  associated_data: 'wrong',
                  ciphertext: Buffer.alloc(32).toString('base64'),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );
      await expect(explicitSvc.downloadCertificates()).rejects.toThrow(DecryptionException);
    });

    it('should cover CallbackHandler array headers, bad JSON body, and bad GCM tag', () => {
      const certs = new CertificateManager(API_V3_KEY);
      certs.setPublicKey('SERIAL_1', publicKey);
      const handler = new CallbackHandler(API_V3_KEY, certs);

      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = '123456789012';
      const badJsonBody = '{not-json';
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(`${timestamp}\n${nonce}\n${badJsonBody}\n`);
      signer.end();
      const sig = signer.sign(privateKey, 'base64');

      // Array-valued headers (Node IncomingHttpHeaders) + invalid JSON body -> MalformedMessageException
      expect(() =>
        handler.process(
          {
            'Wechatpay-Serial': ['SERIAL_1'],
            'Wechatpay-Signature': [sig],
            'Wechatpay-Timestamp': [timestamp],
            'Wechatpay-Nonce': [nonce],
          },
          badJsonBody,
        ),
      ).toThrow(MalformedMessageException);

      // Bad ciphertext tag -> DecryptionException
      expect(() =>
        handler.decryptNotification({
          id: '1',
          create_time: '2026-01-01',
          event_type: 'TEST',
          resource_type: 'encrypt-resource',
          summary: '',
          resource: {
            original_type: 'test',
            algorithm: 'AEAD_AES_256_GCM',
            ciphertext: Buffer.alloc(32).toString('base64'),
            nonce,
          },
        }),
      ).toThrow(DecryptionException);
    });

    it('should cover WxPayClient MIME inference, Wechatpay-Serial headers, and non-object downloadRaw errors', async () => {
      const mockFetch = vi.fn();
      const client = new WxPayClient({
        mchid: '1900000100',
        apiV3Key: API_V3_KEY,
        serialNo: CERT_SERIAL,
        privateKey,
        wxpayPublicKeyId: 'PUB_KEY_ID_1',
        wxpayPublicKey: publicKey,
        enableResponseVerification: false,
        customFetch: mockFetch as unknown as typeof fetch,
      });

      // Upload .bmp, .mp4, unknown .bin, and empty sanitized filename
      for (const [filename, expectedMime] of [
        ['a.bmp', 'image/bmp'],
        ['v.mp4', 'video/mp4'],
        ['x.bin', 'application/octet-stream'],
        ['/', 'application/octet-stream'],
      ] as const) {
        mockFetch.mockResolvedValueOnce(
          new Response(JSON.stringify({ media_id: 'M' }), { status: 200 }),
        );
        await client.upload('/v3/merchant/media/upload', Buffer.from('abc'), filename);
        const lastCall = mockFetch.mock.calls.at(-1);
        const headers = (lastCall?.[1] as RequestInit).headers as Record<string, string>;
        expect(headers['Wechatpay-Serial']).toBe('PUB_KEY_ID_1');
        expect(((lastCall?.[1] as RequestInit).body as Buffer).toString()).toContain(
          `Content-Type: ${expectedMime}`,
        );
      }

      // downloadRaw with Wechatpay-Serial and non-WxPayErrorDetail JSON error
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ unexpected: true }), {
          status: 502,
          statusText: 'Bad Gateway',
        }),
      );
      await expect(client.downloadRaw('/v3/merchant-service/images/ID1')).rejects.toThrow(
        ServiceException,
      );

      // downloadRaw with non-Error rejection
      mockFetch.mockRejectedValueOnce('raw string failure');
      await expect(client.downloadRaw('/v3/merchant-service/images/ID2')).rejects.toThrow(
        HttpException,
      );

      // parseResponse when verifier throws non-ValidationException error
      const response = new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          'wechatpay-signature': 'sig',
          'wechatpay-timestamp': '123',
          'wechatpay-nonce': 'nonce',
          'wechatpay-serial': 'ser',
        },
      });
      await expect(
        parseResponse(response, () => {
          throw new Error('crypto boom');
        }),
      ).rejects.toThrow(ValidationException);

      // WxPayError.code getter
      const err = new ServiceException(400, {}, { code: 'PARAM_ERROR', message: 'bad' });
      expect(err.code).toBe('PARAM_ERROR');
    });

    it('should cover sensitive.ts nested edge branches (string arrays, missing keys, non-arrays, primitives)', () => {
      registerSensitiveFields('EdgeSensitive', [
        'tags[]',
        'missing.field',
        'notArray[].name',
        'nullNested.name',
        'unchanged.empty',
      ]);

      const obj = {
        tags: ['敏感词A', '', 123],
        notArray: 'string-instead-of-array',
        nullNested: null,
        unchanged: { empty: '' },
      };

      const encrypted = encryptSensitiveFields(obj, 'EdgeSensitive', publicKey);
      expect(encrypted.tags[0]).not.toBe('敏感词A');
      expect(encrypted.tags[1]).toBe('');
      expect(encrypted.tags[2]).toBe(123);
      expect(encrypted.notArray).toBe('string-instead-of-array');
      expect(encrypted.nullNested).toBeNull();

      const decrypted = decryptSensitiveFields(encrypted, 'EdgeSensitive', privateKey);
      expect(decrypted.tags[0]).toBe('敏感词A');
    });
  });
});
