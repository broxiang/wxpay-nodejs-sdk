import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
  buildH5CouponUrl,
  buildPayScoreDetailJsapiBridgeConfig,
  buildPayScoreDetailMiniProgramBridgeConfig,
  buildPayScoreDetailAppBridgeConfig,
  buildMedInsMiniProgramBridgeConfig,
  buildMedInsJsapiBridgeConfig,
  generatePayScorePaySign,
} from '../src/services/bridge.js';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

describe('H5 Coupon Bridge', () => {
  describe('buildH5CouponUrl', () => {
    const signKey = '0123456789abcdef';

    it('should generate valid H5 coupon URL with required params', () => {
      const url = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ20240101001',
          send_coupon_merchant: '1900000100',
          open_id: 'oUpF8uMuAJO_M2pxb1Q9zNjWeS6o',
        },
        signKey,
      );

      expect(url).toContain('https://action.weixin.qq.com/busifavor/getcouponinfo');
      expect(url).toContain('stock_id=1234567890');
      expect(url).toContain('out_request_no=REQ20240101001');
      expect(url).toContain('send_coupon_merchant=1900000100');
      expect(url).toContain('open_id=oUpF8uMuAJO_M2pxb1Q9zNjWeS6o');
      expect(url).toContain('sign=');
      expect(url).toContain('#wechat_pay&wechat_redirect');
    });

    it('should include coupon_code in URL and sign when provided', () => {
      const url = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ20240101002',
          send_coupon_merchant: '1900000100',
          open_id: 'oUpF8uMuAJO_M2pxb1Q9zNjWeS6o',
          coupon_code: 'COUPON001',
        },
        signKey,
      );

      expect(url).toContain('coupon_code=COUPON001');
    });

    it('should include customize_send_time when provided', () => {
      const url = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ20240101003',
          send_coupon_merchant: '1900000100',
          open_id: 'oUpF8uMuAJO_M2pxb1Q9zNjWeS6o',
          customize_send_time: '2024-01-15T10:00:00+08:00',
        },
        signKey,
      );

      expect(url).toContain('customize_send_time=2024-01-15T10%3A00%3A00%2B08%3A00');
    });

    it('should include both coupon_code and customize_send_time', () => {
      const url = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ20240101004',
          send_coupon_merchant: '1900000100',
          open_id: 'oUpF8uMuAJO_M2pxb1Q9zNjWeS6o',
          coupon_code: 'COUPON002',
          customize_send_time: '2024-02-01T08:00:00+08:00',
        },
        signKey,
      );

      expect(url).toContain('coupon_code=COUPON002');
      expect(url).toContain('customize_send_time=');
    });

    it('should produce consistent signature for same inputs', () => {
      const params = {
        stock_id: '1234567890',
        out_request_no: 'REQ_CONSISTENT',
        send_coupon_merchant: '1900000100',
        open_id: 'oUpF8uMuAJO_M2pxb1Q9zNjWeS6o',
      };

      const url1 = buildH5CouponUrl(params, signKey);
      const url2 = buildH5CouponUrl(params, signKey);

      const sign1 = new URL(url1).searchParams.get('sign');
      const sign2 = new URL(url2).searchParams.get('sign');
      expect(sign1).toBe(sign2);
    });

    it('should produce different signatures for different params', () => {
      const url1 = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ_A',
          send_coupon_merchant: '1900000100',
          open_id: 'openid_a',
        },
        signKey,
      );
      const url2 = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ_B',
          send_coupon_merchant: '1900000100',
          open_id: 'openid_b',
        },
        signKey,
      );

      const sign1 = new URL(url1).searchParams.get('sign');
      const sign2 = new URL(url2).searchParams.get('sign');
      expect(sign1).not.toBe(sign2);
    });

    it('should use HMAC-SHA256 and produce uppercase hex signature', () => {
      const url = buildH5CouponUrl(
        {
          stock_id: '1234567890',
          out_request_no: 'REQ_SIGN_TEST',
          send_coupon_merchant: '1900000100',
          open_id: 'oUpF8uMuAJO_M2pxb1Q9zNjWeS6o',
        },
        signKey,
      );

      const sign = new URL(url).searchParams.get('sign');
      expect(sign).toBeTruthy();
      expect(sign).toMatch(/^[0-9A-F]{64}$/);
    });
  });
});

// ============= 支付分订单详情页（HMAC-SHA256） =============

describe('PayScore Detail Bridge Configs', () => {
  const mchId = '1900000100';
  const serviceId = '500001';
  const outOrderNo = 'ORDER20240101001';
  const apiV2Key = '0123456789abcdef0123456789abcdef';

  describe('generatePayScorePaySign', () => {
    it('should generate valid HMAC-SHA256 signature for payscore detail', () => {
      const timestamp = '1628755080';
      const nonceStr = 'abc123def456';

      const sign = generatePayScorePaySign(
        mchId,
        serviceId,
        outOrderNo,
        timestamp,
        nonceStr,
        apiV2Key,
      );

      expect(sign).toMatch(/^[0-9A-F]{64}$/);
    });
  });

  describe('buildPayScoreDetailJsapiBridgeConfig', () => {
    it('should return complete JSAPI detail config', () => {
      const config = buildPayScoreDetailJsapiBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);

      expect(config.mch_id).toBe(mchId);
      expect(config.service_id).toBe(serviceId);
      expect(config.out_order_no).toBe(outOrderNo);
      expect(config.timestamp).toBeTruthy();
      expect(config.nonce_str).toHaveLength(32);
      expect(config.sign_type).toBe('HMAC-SHA256');
      expect(config.sign).toBe(
        generatePayScorePaySign(
          mchId,
          serviceId,
          outOrderNo,
          config.timestamp,
          config.nonce_str,
          apiV2Key,
        ),
      );
    });

    it('should generate unique nonces and signatures', () => {
      const config1 = buildPayScoreDetailJsapiBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);
      const config2 = buildPayScoreDetailJsapiBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);

      expect(config1.sign).not.toBe(config2.sign);
    });
  });

  describe('buildPayScoreDetailMiniProgramBridgeConfig', () => {
    it('should return complete MiniProgram detail config', () => {
      const config = buildPayScoreDetailMiniProgramBridgeConfig(
        mchId,
        serviceId,
        outOrderNo,
        apiV2Key,
      );

      expect(config).not.toHaveProperty('appid');
      expect(config.mch_id).toBe(mchId);
      expect(config.service_id).toBe(serviceId);
      expect(config.out_order_no).toBe(outOrderNo);
      expect(config.timestamp).toBeTruthy();
      expect(config.nonce_str).toHaveLength(32);
      expect(config.sign_type).toBe('HMAC-SHA256');
      expect(config.sign).toMatch(/^[0-9A-F]{64}$/);
    });
  });

  describe('buildPayScoreDetailAppBridgeConfig', () => {
    it('should return complete APP detail config', () => {
      const config = buildPayScoreDetailAppBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);

      expect(config.mch_id).toBe(mchId);
      expect(config.service_id).toBe(serviceId);
      expect(config.out_order_no).toBe(outOrderNo);
      expect(config.timestamp).toBeTruthy();
      expect(config.nonce_str).toHaveLength(32);
      expect(config.sign_type).toBe('HMAC-SHA256');
      expect(config.sign).toMatch(/^[0-9A-F]{64}$/);
    });
  });

  describe('PayScore Detail vs Confirm page signature consistency', () => {
    it('should produce consistent HMAC-SHA256 signature with generatePayScorePaySign', () => {
      const detailConfig = buildPayScoreDetailJsapiBridgeConfig(
        mchId,
        serviceId,
        outOrderNo,
        apiV2Key,
      );

      expect(detailConfig.sign).toBe(
        generatePayScorePaySign(
          mchId,
          serviceId,
          outOrderNo,
          detailConfig.timestamp,
          detailConfig.nonce_str,
          apiV2Key,
        ),
      );
    });
  });
});

// ============= 医保支付（wx.requestMedicalInsurancePay） =============

describe('Medical Insurance Bridge Configs', () => {
  const mixTradeNo = 'MIX20240101001';
  const appId = 'wx1234567890abcdef';
  const prepayId = 'wx201410272009395522657a690389285100';

  describe('buildMedInsMiniProgramBridgeConfig', () => {
    it('should return official wx.requestMedicalInsurancePay parameters with valid RSA paySign', () => {
      const config = buildMedInsMiniProgramBridgeConfig(mixTradeNo, appId, prepayId, privateKey);

      expect(config.mixTradeNo).toBe(mixTradeNo);
      expect(config.appId).toBe(appId);
      expect(config.package).toBe(`prepay_id=${prepayId}`);
      expect(config.signType).toBe('RSA');
      expect(config.timeStamp).toMatch(/^\d{10}$/);
      expect(config.nonceStr).toHaveLength(32);

      const expectedSignString = `${appId}\n${config.timeStamp}\n${config.nonceStr}\nprepay_id=${prepayId}\n`;
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(expectedSignString);
      verifier.end();
      expect(verifier.verify(publicKey, config.paySign, 'base64')).toBe(true);
    });
  });

  describe('buildMedInsJsapiBridgeConfig', () => {
    it('should return complete JSAPI medins config with valid RSA paySign', () => {
      const config = buildMedInsJsapiBridgeConfig(mixTradeNo, appId, prepayId, privateKey);

      expect(config.mixTradeNo).toBe(mixTradeNo);
      expect(config.appId).toBe(appId);
      expect(config.package).toBe(`prepay_id=${prepayId}`);
      expect(config.signType).toBe('RSA');
      expect(config.paySign).toBeTruthy();

      const expectedSignString = `${appId}\n${config.timeStamp}\n${config.nonceStr}\nprepay_id=${prepayId}\n`;
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(expectedSignString);
      verifier.end();
      expect(verifier.verify(publicKey, config.paySign, 'base64')).toBe(true);
    });

    it('should fail verification with tampered appId', () => {
      const config = buildMedInsJsapiBridgeConfig(mixTradeNo, appId, prepayId, privateKey);

      const wrongSignString = `wrong_appid\n${config.timeStamp}\n${config.nonceStr}\nprepay_id=${prepayId}\n`;
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(wrongSignString);
      verifier.end();
      expect(verifier.verify(publicKey, config.paySign, 'base64')).toBe(false);
    });
  });
});
