import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
  generatePayScorePaySign,
  buildPayScoreJsapiBridgeConfig,
  buildPayScoreMiniProgramBridgeConfig,
  buildPayScoreAppBridgeConfig,
} from '../src/services/bridge.js';

describe('PayScore Bridge (Official HMAC-SHA256 Spec)', () => {
  const mchId = '1230000109';
  const serviceId = '2002000000000558128851361561536';
  const outOrderNo = '1234323JKHDFE1243252';
  const apiV2Key = '0123456789abcdef0123456789abcdef';

  function computeExpectedHmac(params: Record<string, string>, key: string): string {
    const signStr = `${Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&')}&key=${key}`;
    return crypto.createHmac('sha256', key).update(signStr).digest('hex').toUpperCase();
  }

  describe('generatePayScorePaySign', () => {
    it('should generate a valid uppercase hex HMAC-SHA256 signature', () => {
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

      const expected = computeExpectedHmac(
        {
          mch_id: mchId,
          nonce_str: nonceStr,
          out_order_no: outOrderNo,
          service_id: serviceId,
          sign_type: 'HMAC-SHA256',
          timestamp,
        },
        apiV2Key,
      );
      expect(sign).toBe(expected);
    });

    it('should produce different signatures for different inputs', () => {
      const sign1 = generatePayScorePaySign(
        mchId,
        serviceId,
        outOrderNo,
        '1628755080',
        'nonce1',
        apiV2Key,
      );
      const sign2 = generatePayScorePaySign(
        mchId,
        serviceId,
        'DIFFERENT_ORDER_NO',
        '1628755081',
        'nonce2',
        apiV2Key,
      );

      expect(sign1).not.toBe(sign2);
    });
  });

  describe('buildPayScoreJsapiBridgeConfig', () => {
    it('should return a complete JSAPI bridge config with mch_id and HMAC-SHA256 sign', () => {
      const config = buildPayScoreJsapiBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);

      expect(config.mch_id).toBe(mchId);
      expect(config.service_id).toBe(serviceId);
      expect(config.out_order_no).toBe(outOrderNo);
      expect(config.timestamp).toMatch(/^\d{10}$/);
      expect(config.nonce_str).toHaveLength(32);
      expect(config.sign_type).toBe('HMAC-SHA256');
      expect(config.sign).toBe(
        computeExpectedHmac(
          {
            mch_id: config.mch_id,
            nonce_str: config.nonce_str,
            out_order_no: config.out_order_no,
            service_id: config.service_id,
            sign_type: config.sign_type,
            timestamp: config.timestamp,
          },
          apiV2Key,
        ),
      );
    });
  });

  describe('buildPayScoreMiniProgramBridgeConfig', () => {
    it('should return a complete mini-program extraData config with HMAC-SHA256 sign', () => {
      const config = buildPayScoreMiniProgramBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);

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

  describe('buildPayScoreAppBridgeConfig', () => {
    it('should return a complete APP bridge config with HMAC-SHA256 sign', () => {
      const config = buildPayScoreAppBridgeConfig(mchId, serviceId, outOrderNo, apiV2Key);

      expect(config.mch_id).toBe(mchId);
      expect(config.service_id).toBe(serviceId);
      expect(config.out_order_no).toBe(outOrderNo);
      expect(config.timestamp).toBeTruthy();
      expect(config.nonce_str).toHaveLength(32);
      expect(config.sign_type).toBe('HMAC-SHA256');
      expect(config.sign).toMatch(/^[0-9A-F]{64}$/);
    });
  });
});
