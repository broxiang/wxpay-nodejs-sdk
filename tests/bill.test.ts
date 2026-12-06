import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { BillService } from '../src/services/bill';
import { WxPayClient } from '../src/core/client';
import type { TradeBillParams, FundFlowBillParams, ProfitSharingBillParams } from '../src/types';

// Mock the WxPayClient
vi.mock('../src/core/client.js', () => ({
  WxPayClient: vi.fn(),
}));

const MockWxPayClient = WxPayClient as unknown as ReturnType<typeof vi.fn>;

describe('BillService', () => {
  let service: BillService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    downloadRaw: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      downloadRaw: vi.fn(),
    };

    MockWxPayClient.mockImplementation(() => mockClient);

    service = new BillService(mockClient as unknown as WxPayClient);
  });

  // ============= applyTradeBill =============

  describe('applyTradeBill', () => {
    it('should call GET /v3/bill/tradebill with all parameters', async () => {
      const params: TradeBillParams = {
        bill_date: '2024-01-15',
        bill_type: 'ALL',
        tar_type: 'GZIP',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: '79bb0f45fc4c42234a918000b2668d689e2bde04',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      const result = await service.applyTradeBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/tradebill', params);
      expect(result.status).toBe(200);
      expect(result.data.hash_type).toBe('SHA1');
      expect(result.data.download_url).toBe(
        'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
      );
    });

    it('should call GET /v3/bill/tradebill with only required parameters', async () => {
      const params: TradeBillParams = {
        bill_date: '2024-01-15',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: '79bb0f45fc4c42234a918000b2668d689e2bde04',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      const result = await service.applyTradeBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/tradebill', params);
      expect(result.status).toBe(200);
    });

    it('should call GET /v3/bill/tradebill with SUCCESS bill_type', async () => {
      const params: TradeBillParams = {
        bill_date: '2024-01-15',
        bill_type: 'SUCCESS',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: 'abc123',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      await service.applyTradeBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/tradebill', params);
    });

    it('should call GET /v3/bill/tradebill with REFUND bill_type', async () => {
      const params: TradeBillParams = {
        bill_date: '2024-01-15',
        bill_type: 'REFUND',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: 'abc123',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      await service.applyTradeBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/tradebill', params);
    });
  });

  // ============= applyFundFlowBill =============

  describe('applyFundFlowBill', () => {
    it('should call GET /v3/bill/fundflowbill with all parameters', async () => {
      const params: FundFlowBillParams = {
        bill_date: '2024-01-15',
        account_type: 'BASIC',
        tar_type: 'GZIP',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: '79bb0f45fc4c42234a918000b2668d689e2bde04',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=yyy',
        },
      });

      const result = await service.applyFundFlowBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/fundflowbill', params);
      expect(result.status).toBe(200);
      expect(result.data.hash_type).toBe('SHA1');
    });

    it('should call GET /v3/bill/fundflowbill with only required parameters', async () => {
      const params: FundFlowBillParams = {
        bill_date: '2024-01-15',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: 'abc123',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      const result = await service.applyFundFlowBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/fundflowbill', params);
      expect(result.status).toBe(200);
    });

    it('should call GET /v3/bill/fundflowbill with OPERATION account_type', async () => {
      const params: FundFlowBillParams = {
        bill_date: '2024-01-15',
        account_type: 'OPERATION',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: 'abc123',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      await service.applyFundFlowBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/fundflowbill', params);
    });

    it('should call GET /v3/bill/fundflowbill with FEES account_type', async () => {
      const params: FundFlowBillParams = {
        bill_date: '2024-01-15',
        account_type: 'FEES',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: 'abc123',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      await service.applyFundFlowBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/fundflowbill', params);
    });
  });

  // ============= applyProfitSharingBill =============

  describe('applyProfitSharingBill', () => {
    it('should call GET /v3/bill/profitsharingbill with all parameters', async () => {
      const params: ProfitSharingBillParams = {
        bill_date: '2024-01-15',
        tar_type: 'GZIP',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: '79bb0f45fc4c42234a918000b2668d689e2bde04',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=zzz',
        },
      });

      const result = await service.applyProfitSharingBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/profitsharingbill', params);
      expect(result.status).toBe(200);
      expect(result.data.hash_type).toBe('SHA1');
    });

    it('should call GET /v3/bill/profitsharingbill with only required parameters', async () => {
      const params: ProfitSharingBillParams = {
        bill_date: '2024-01-15',
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: 'abc123',
          download_url: 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx',
        },
      });

      const result = await service.applyProfitSharingBill(params);

      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/profitsharingbill', params);
      expect(result.status).toBe(200);
    });
  });

  // ============= downloadBill =============

  describe('downloadBill', () => {
    it('should download bill file from download_url', async () => {
      const billContent = Buffer.from(
        '交易时间,公众账号ID,商户号,特约商户号,设备号,微信订单号,商户订单号',
        'utf-8',
      );

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
        data: billContent,
      });

      const downloadUrl = 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx';

      const result = await service.downloadBill(downloadUrl);

      expect(mockClient.downloadRaw).toHaveBeenCalledWith(downloadUrl);
      expect(result.status).toBe(200);
      expect(Buffer.isBuffer(result.data)).toBe(true);
      expect(result.data.toString()).toContain('交易时间');
    });

    it('should download GZIP compressed bill file', async () => {
      const compressedContent = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00]);

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
        data: compressedContent,
      });

      const downloadUrl = 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=yyy';

      const result = await service.downloadBill(downloadUrl);

      expect(mockClient.downloadRaw).toHaveBeenCalledWith(downloadUrl);
      expect(result.status).toBe(200);
      expect(Buffer.isBuffer(result.data)).toBe(true);
    });
  });

  // ============= Integration flow =============

  describe('bill download flow', () => {
    it('should support complete flow: apply then download', async () => {
      const downloadUrl = 'https://api.mch.weixin.qq.com/v3/billdownload/file?token=xxx';
      const billContent = Buffer.from('mock bill content', 'utf-8');

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          hash_type: 'SHA1',
          hash_value: '79bb0f45fc4c42234a918000b2668d689e2bde04',
          download_url: downloadUrl,
        },
      });

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: billContent,
      });

      // Step 1: Apply for bill
      const applyResult = await service.applyTradeBill({
        bill_date: '2024-01-15',
        tar_type: 'GZIP',
      });

      expect(applyResult.data.download_url).toBe(downloadUrl);
      expect(applyResult.data.hash_value).toBeDefined();

      // Step 2: Download bill
      const downloadResult = await service.downloadBill(applyResult.data.download_url);

      expect(mockClient.downloadRaw).toHaveBeenCalledWith(downloadUrl);
      expect(Buffer.isBuffer(downloadResult.data)).toBe(true);
      expect(downloadResult.status).toBe(200);
    });
  });

  // ============= downloadAndVerifyBill =============

  describe('downloadAndVerifyBill', () => {
    it('should download and decompress GZIP bill', async () => {
      const rawContent = Buffer.from(
        '交易时间,公众账号ID,商户号\n2024-01-15,wx123,1900000100',
        'utf-8',
      );
      const gzipped = zlib.gzipSync(rawContent);

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: gzipped,
      });

      const result = await service.downloadAndVerifyBill('https://example.com/bill');
      expect(result.data.toString()).toContain('交易时间');
    });

    it('should download and verify SHA-1 digest', async () => {
      const rawContent = Buffer.from('bill content', 'utf-8');
      const digest = crypto.createHash('sha1').update(rawContent).digest('hex');

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: rawContent,
      });

      const result = await service.downloadAndVerifyBill('https://example.com/bill', digest);
      expect(result.data.toString()).toBe('bill content');
    });

    it('should throw on digest mismatch', async () => {
      const rawContent = Buffer.from('bill content', 'utf-8');

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: rawContent,
      });

      await expect(
        service.downloadAndVerifyBill('https://example.com/bill', 'wrongdigest'),
      ).rejects.toThrow('账单摘要校验失败');
    });

    it('should skip verification when no digest provided', async () => {
      const rawContent = Buffer.from('plain content', 'utf-8');

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: rawContent,
      });

      const result = await service.downloadAndVerifyBill('https://example.com/bill');
      expect(result.data.toString()).toBe('plain content');
    });

    it('should verify SHA-1 digest on raw GZIP bytes BEFORE decompression (official spec)', async () => {
      const rawContent = Buffer.from(
        '交易时间,公众账号ID,商户号\n2024-01-15,wx123,1900000100',
        'utf-8',
      );
      const gzipped = zlib.gzipSync(rawContent);
      const rawGzipDigest = crypto.createHash('sha1').update(gzipped).digest('hex');
      const decompressedDigest = crypto.createHash('sha1').update(rawContent).digest('hex');

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: gzipped,
      });

      // 官方规范：hash_value 为压缩包原始字节的 SHA-1，校验通过后返回解压明文
      const result = await service.downloadAndVerifyBill(
        'https://example.com/bill.gz',
        rawGzipDigest,
      );
      expect(result.data.toString('utf-8')).toBe(rawContent.toString('utf-8'));

      // 用解压后内容的摘要应校验失败
      await expect(
        service.downloadAndVerifyBill('https://example.com/bill.gz', decompressedDigest),
      ).rejects.toThrow('账单摘要校验失败');
    });

    it('should handle non-GZIP content without decompression', async () => {
      const rawContent = Buffer.from('plain text, not gzip', 'utf-8');

      mockClient.downloadRaw.mockResolvedValue({
        status: 200,
        headers: {},
        data: rawContent,
      });

      const result = await service.downloadAndVerifyBill('https://example.com/bill');
      expect(result.data.toString()).toBe('plain text, not gzip');
    });
  });

  // ============= applySubMerchantFundFlowBill =============

  describe('applySubMerchantFundFlowBill', () => {
    it('should apply sub merchant fund flow bill', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          download_bill_count: 1,
          download_bill_list: [
            {
              bill_sequence: 1,
              hash_type: 'SHA1',
              hash_value: 'abc123',
              download_url: 'https://example.com/sub-bill',
              encrypt_key: 'encrypted-key',
              nonce: 'nonce123',
            },
          ],
        },
      });

      const result = await service.applySubMerchantFundFlowBill({
        sub_mchid: '1900000101',
        bill_date: '2024-01-15',
      });
      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/sub-merchant-fundflowbill', {
        sub_mchid: '1900000101',
        bill_date: '2024-01-15',
        account_type: undefined,
        algorithm: undefined,
        tar_type: undefined,
      });
      expect(result.data.download_bill_count).toBe(1);
      expect(result.data.download_bill_list[0].download_url).toBe('https://example.com/sub-bill');
    });

    it('should apply sub merchant fund flow bill with all params', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: { download_bill_count: 1, download_bill_list: [] },
      });

      await service.applySubMerchantFundFlowBill({
        sub_mchid: '1900000101',
        bill_date: '2024-01-15',
        account_type: 'BASIC',
        algorithm: 'AEAD_AES_256_GCM',
        tar_type: 'GZIP',
      });
      expect(mockClient.get).toHaveBeenCalledWith('/v3/bill/sub-merchant-fundflowbill', {
        sub_mchid: '1900000101',
        bill_date: '2024-01-15',
        account_type: 'BASIC',
        algorithm: 'AEAD_AES_256_GCM',
        tar_type: 'GZIP',
      });
    });
  });

  // ============= applyEcommerceFundFlowBill =============

  describe('applyEcommerceFundFlowBill', () => {
    it('should apply ecommerce fund flow bill', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          download_bill_count: 2,
          download_bill_list: [
            {
              bill_sequence: 1,
              hash_type: 'SHA1',
              hash_value: 'def456',
              download_url: 'https://example.com/ecom-bill-1',
              encrypt_key: 'encrypted-key-1',
              nonce: 'nonce1',
            },
            {
              bill_sequence: 2,
              hash_type: 'SHA1',
              hash_value: 'ghi789',
              download_url: 'https://example.com/ecom-bill-2',
              encrypt_key: 'encrypted-key-2',
              nonce: 'nonce2',
            },
          ],
        },
      });

      const result = await service.applyEcommerceFundFlowBill({
        bill_date: '2024-01-15',
      });
      expect(mockClient.get).toHaveBeenCalledWith('/v3/ecommerce/bill/fundflowbill', {
        bill_date: '2024-01-15',
        account_type: undefined,
        tar_type: undefined,
        algorithm: undefined,
      });
      expect(result.data.download_bill_count).toBe(2);
    });

    it('should apply ecommerce fund flow bill with all params', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: { download_bill_count: 1, download_bill_list: [] },
      });

      await service.applyEcommerceFundFlowBill({
        bill_date: '2024-01-15',
        account_type: 'ALL',
        tar_type: 'GZIP',
        algorithm: 'AEAD_AES_256_GCM',
      });
      expect(mockClient.get).toHaveBeenCalledWith('/v3/ecommerce/bill/fundflowbill', {
        bill_date: '2024-01-15',
        account_type: 'ALL',
        tar_type: 'GZIP',
        algorithm: 'AEAD_AES_256_GCM',
      });
    });
  });
});
