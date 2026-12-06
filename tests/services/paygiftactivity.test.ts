import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PayGiftActivityService } from '../../src/services/paygiftactivity';
import { WxPayClient } from '../../src/core/client';
import type { CreatePayGiftActivityRequest, QueryPayGiftActivitiesParams } from '../../src/types';

vi.mock('../../src/core/client.js', () => ({
  WxPayClient: vi.fn(),
}));

const MockWxPayClient = WxPayClient as unknown as ReturnType<typeof vi.fn>;

describe('PayGiftActivityService', () => {
  let service: PayGiftActivityService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      delete: vi.fn(),
    };

    MockWxPayClient.mockImplementation(() => mockClient);
    service = new PayGiftActivityService(mockClient as unknown as WxPayClient);
  });

  describe('create', () => {
    it('should create a pay gift activity', async () => {
      const request = {
        activity_base_info: {
          activity_name: '满100送10元券',
          activity_second_title: '全场满额送',
          merchant_logo_url: 'https://example.com/logo.png',
          background_color: 'COLOR010',
          begin_time: '2024-01-15T00:00:00+08:00',
          end_time: '2024-02-15T23:59:59+08:00',
          out_request_no: 'ACT20240115000001',
          delivery_purpose: 'OFF_LINE_PAY',
        },
        award_send_rule: {
          transaction_amount_minimum: 10000,
          send_content: 'SINGLE_COUPON',
          award_type: 'BUSIFAVOR',
          award_list: [{ stock_id: '1234567890' }],
          merchant_option: 'IN_SEVICE_COUPON_MERCHANT',
        },
      } as unknown as CreatePayGiftActivityRequest;

      mockClient.post.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          activity_id: 'ACT001',
          create_time: '2024-01-15T10:00:00+08:00',
        },
      });

      const result = await service.create(request);

      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/unique-threshold-activity',
        request,
      );
      expect(result.status).toBe(200);
      expect(result.data.activity_id).toBe('ACT001');
    });
  });

  describe('get', () => {
    it('should get activity detail', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          activity_id: 'ACT001',
          activity_status: 'ACT_STATUS_UNKNOWN',
        },
      });

      const result = await service.get('ACT001');

      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities/ACT001',
      );
      expect(result.data.activity_id).toBe('ACT001');
    });
  });

  describe('list', () => {
    it('should list activities with parameters', async () => {
      const params: QueryPayGiftActivitiesParams = {
        activity_state: 'PENDING',
        limit: 10,
        offset: 0,
      };

      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          total_count: 1,
          data: [{ activity_id: 'ACT001' }],
        },
      });

      const result = await service.list(params);

      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities',
        expect.objectContaining({
          activity_state: 'PENDING',
          limit: 10,
          offset: 0,
        }),
      );
      expect(result.data.total_count).toBe(1);
    });

    it('should list activities without parameters', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: { total_count: 0, data: [] },
      });

      const result = await service.list();

      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities',
        expect.any(Object),
      );
      expect(result.data.total_count).toBe(0);
    });
  });

  describe('terminate', () => {
    it('should terminate an activity', async () => {
      mockClient.post.mockResolvedValue({
        status: 200,
        headers: {},
        data: { terminate_time: '2024-01-16T10:00:00+08:00', activity_id: 'ACT001' },
      });

      const result = await service.terminate('ACT001');

      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities/ACT001/terminate',
      );
      expect(result.status).toBe(200);
    });
  });

  describe('getMerchants', () => {
    it('should get activity merchants via official /merchants endpoint', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          merchant_id_list: ['1900000100', '1900000101'],
        },
      });

      const result = await service.getMerchants('ACT001', { offset: 0, limit: 20 });

      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities/ACT001/merchants',
        { offset: 0, limit: 20 },
      );
      expect(result.data.merchant_id_list).toHaveLength(2);
    });
  });

  describe('addMerchant', () => {
    it('should add merchants via official POST /merchants/add endpoint', async () => {
      mockClient.post.mockResolvedValue({
        status: 200,
        headers: {},
        data: { activity_id: 'ACT001', add_time: '2024-01-16T10:00:00+08:00' },
      });

      const result = await service.addMerchant('ACT001', {
        merchant_id_list: ['1900000102'],
        add_request_no: 'ADD_REQ_001',
      });

      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities/ACT001/merchants/add',
        { merchant_id_list: ['1900000102'], add_request_no: 'ADD_REQ_001' },
      );
      expect(result.data.activity_id).toBe('ACT001');
    });
  });

  describe('deleteMerchant', () => {
    it('should delete merchants via official POST /merchants/delete endpoint', async () => {
      mockClient.post.mockResolvedValue({
        status: 200,
        headers: {},
        data: { activity_id: 'ACT001', delete_time: '2024-01-16T10:05:00+08:00' },
      });

      const result = await service.deleteMerchant('ACT001', {
        merchant_id_list: ['1900000102'],
        delete_request_no: 'DEL_REQ_001',
      });

      expect(mockClient.post).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities/ACT001/merchants/delete',
        { merchant_id_list: ['1900000102'], delete_request_no: 'DEL_REQ_001' },
      );
      expect(result.data.activity_id).toBe('ACT001');
    });
  });

  describe('getGoods', () => {
    it('should get activity goods list', async () => {
      mockClient.get.mockResolvedValue({
        status: 200,
        headers: {},
        data: {
          goods_tag_list: ['GOODS001'],
        },
      });

      const result = await service.getGoods('ACT001');

      expect(mockClient.get).toHaveBeenCalledWith(
        '/v3/marketing/paygiftactivity/activities/ACT001/goods',
        undefined,
      );
      expect(result.data.goods_tag_list).toHaveLength(1);
    });
  });
});
