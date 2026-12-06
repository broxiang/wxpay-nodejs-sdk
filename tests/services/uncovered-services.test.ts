import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GoldPlanService } from '../../src/services/goldplan';
import { LoveFeastService } from '../../src/services/lovefeast';
import { MerchantExclusiveCouponService } from '../../src/services/merchant-exclusive-coupon';
import { PayrollCardService } from '../../src/services/payrollcard';
import { RetailStoreService } from '../../src/services/retailstore';
import { ScanAndRideService } from '../../src/services/scanandride';
import { WxPayClient } from '../../src/core/client';

vi.mock('../../src/core/client.js', () => ({
  WxPayClient: vi.fn(),
}));

const MockWxPayClient = WxPayClient as unknown as ReturnType<typeof vi.fn>;

describe('GoldPlanService (点金计划官方 API v3)', () => {
  let service: GoldPlanService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    mchid: string;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      put: vi.fn(),
      mchid: '1900000100',
    };
    MockWxPayClient.mockImplementation(() => mockClient);
    service = new GoldPlanService(mockClient as unknown as WxPayClient);
  });

  it('should change gold plan status', async () => {
    mockClient.post.mockResolvedValue({
      status: 200,
      headers: {},
      data: { sub_mchid: '1900000109' },
    });
    const result = await service.changeGoldPlanStatus({
      sub_mchid: '1900000109',
      operation_type: 'OPEN',
    });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/goldplan/merchants/changegoldplanstatus', {
      sub_mchid: '1900000109',
      operation_type: 'OPEN',
    });
    expect(result.data.sub_mchid).toBe('1900000109');
  });

  it('should change custom page status', async () => {
    mockClient.post.mockResolvedValue({
      status: 200,
      headers: {},
      data: { sub_mchid: '1900000109' },
    });
    const result = await service.changeCustomPageStatus({
      sub_mchid: '1900000109',
      operation_type: 'OPEN',
    });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/goldplan/merchants/changecustompagestatus', {
      sub_mchid: '1900000109',
      operation_type: 'OPEN',
    });
    expect(result.data.sub_mchid).toBe('1900000109');
  });

  it('should set advertising industry filter', async () => {
    mockClient.post.mockResolvedValue({ status: 204, headers: {}, data: undefined });
    await service.setAdvertisingIndustryFilter({
      sub_mchid: '1900000109',
      advertising_industry_filters: ['E_COMMERCE', 'FOOD'],
    });
    expect(mockClient.post).toHaveBeenCalledWith(
      '/v3/goldplan/merchants/set-advertising-industry-filter',
      {
        sub_mchid: '1900000109',
        advertising_industry_filters: ['E_COMMERCE', 'FOOD'],
      },
    );
  });

  it('should open advertising show', async () => {
    mockClient.post.mockResolvedValue({ status: 204, headers: {}, data: undefined });
    await service.openAdvertisingShow({
      sub_mchid: '1900000109',
      advertising_industry_filters: ['E_COMMERCE'],
    });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/goldplan/merchants/open-advertising-show', {
      sub_mchid: '1900000109',
      advertising_industry_filters: ['E_COMMERCE'],
    });
  });

  it('should close advertising show', async () => {
    mockClient.post.mockResolvedValue({ status: 204, headers: {}, data: undefined });
    await service.closeAdvertisingShow({ sub_mchid: '1900000109' });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/goldplan/merchants/close-advertising-show', {
      sub_mchid: '1900000109',
    });
  });
});

describe('LoveFeastService (爱心餐官方 API v3)', () => {
  let service: LoveFeastService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    mchid: string;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      mchid: '1900000100',
    };
    MockWxPayClient.mockImplementation(() => mockClient);
    service = new LoveFeastService(mockClient as unknown as WxPayClient);
  });

  it('should get brand info', async () => {
    mockClient.get.mockResolvedValue({ data: { brand_id: '2250' } });
    const result = await service.getBrand('2250');
    expect(mockClient.get).toHaveBeenCalledWith('/v3/lovefeast/brands/2250');
    expect(result.data.brand_id).toBe('2250');
  });

  it('should list user orders by brand id', async () => {
    mockClient.get.mockResolvedValue({ data: { data: [] } });
    const result = await service.listUserOrders('oUpF8uMuAJO_M2pxb1Q9zNjWeS6o', '2250', {
      offset: 0,
      limit: 10,
    });
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/lovefeast/users/oUpF8uMuAJO_M2pxb1Q9zNjWeS6o/orders/brand-id/2250',
      { offset: 0, limit: 10 },
    );
    expect(result.data).toEqual({ data: [] });
  });

  it('should get single user order by out_trade_no', async () => {
    mockClient.get.mockResolvedValue({ data: { out_trade_no: 'ORDER001' } });
    const result = await service.getUserOrder('oUpF8uMuAJO_M2pxb1Q9zNjWeS6o', 'ORDER001');
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/lovefeast/users/oUpF8uMuAJO_M2pxb1Q9zNjWeS6o/orders/out-trade-no/ORDER001',
    );
    expect(result.data.out_trade_no).toBe('ORDER001');
  });
});

describe('MerchantExclusiveCouponService (商家券官方 API v3)', () => {
  let service: MerchantExclusiveCouponService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
    mchid: string;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      patch: vi.fn(),
      mchid: '1900000100',
    };
    MockWxPayClient.mockImplementation(() => mockClient);
    service = new MerchantExclusiveCouponService(mockClient as unknown as WxPayClient);
  });

  it('should create coupon stock', async () => {
    mockClient.post.mockResolvedValue({ data: { stock_id: 'stock-001' } });
    const result = await service.createCouponStock({ out_request_no: 'REQ001' });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/marketing/busifavor/stocks', {
      out_request_no: 'REQ001',
    });
    expect(result.data.stock_id).toBe('stock-001');
  });

  it('should query coupon stock', async () => {
    mockClient.get.mockResolvedValue({ data: { stock_id: 'stock-001' } });
    const result = await service.queryCouponStock('stock-001');
    expect(mockClient.get).toHaveBeenCalledWith('/v3/marketing/busifavor/stocks/stock-001');
    expect(result.data.stock_id).toBe('stock-001');
  });

  it('should use coupon via official /coupons/use endpoint', async () => {
    mockClient.post.mockResolvedValue({ data: { stock_id: 'stock-001' } });
    const req = {
      coupon_code: 'CODE001',
      stock_id: 'stock-001',
      appid: 'wx123456',
      use_time: '2024-01-15T10:00:00+08:00',
      use_request_no: 'USE001',
    };
    const result = await service.useCoupon(req);
    expect(mockClient.post).toHaveBeenCalledWith('/v3/marketing/busifavor/coupons/use', req);
    expect(result.data.stock_id).toBe('stock-001');
  });

  it('should query user coupons', async () => {
    mockClient.get.mockResolvedValue({ data: { data: [] } });
    const result = await service.queryUserCoupons('user-001', { appid: 'wx123456', limit: 10 });
    expect(mockClient.get).toHaveBeenCalledWith('/v3/marketing/busifavor/users/user-001/coupons', {
      appid: 'wx123456',
      limit: 10,
    });
    expect(result.data).toEqual({ data: [] });
  });

  it('should query single user coupon with openid, couponCode, and appid', async () => {
    mockClient.get.mockResolvedValue({ data: { coupon_code: 'CODE001' } });
    const result = await service.queryUserCoupon('user-001', 'CODE001', 'wx123456');
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/marketing/busifavor/users/user-001/coupons/CODE001/appids/wx123456',
    );
    expect(result.data.coupon_code).toBe('CODE001');
  });

  it('should return coupon', async () => {
    mockClient.post.mockResolvedValue({
      data: { wechatpay_return_time: '2024-01-15T11:00:00+08:00' },
    });
    await service.returnCoupon({
      coupon_code: 'CODE001',
      stock_id: 'stock-001',
      return_request_no: 'RET001',
    });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/marketing/busifavor/coupons/return', {
      coupon_code: 'CODE001',
      stock_id: 'stock-001',
      return_request_no: 'RET001',
    });
  });

  it('should deactivate coupon', async () => {
    mockClient.post.mockResolvedValue({
      data: { wechatpay_deactivate_time: '2024-01-15T11:00:00+08:00' },
    });
    await service.deactivateCoupon({
      coupon_code: 'CODE001',
      stock_id: 'stock-001',
      deactivate_request_no: 'DEACT001',
      deactivate_reason: '退货作废',
    });
    expect(mockClient.post).toHaveBeenCalledWith('/v3/marketing/busifavor/coupons/deactivate', {
      coupon_code: 'CODE001',
      stock_id: 'stock-001',
      deactivate_request_no: 'DEACT001',
      deactivate_reason: '退货作废',
    });
  });

  it('should update stock budget', async () => {
    mockClient.patch.mockResolvedValue({ data: { max_coupons: 200 } });
    await service.updateStockBudget('stock-001', {
      target_max_coupons: 200,
      current_max_coupons: 100,
      modify_budget_request_no: 'BUD001',
    });
    expect(mockClient.patch).toHaveBeenCalledWith(
      '/v3/marketing/busifavor/stocks/stock-001/budget',
      {
        target_max_coupons: 200,
        current_max_coupons: 100,
        modify_budget_request_no: 'BUD001',
      },
    );
  });

  it('should associate and disassociate order', async () => {
    mockClient.post.mockResolvedValue({ data: {} });
    const req = {
      stock_id: 'stock-001',
      coupon_code: 'CODE001',
      out_trade_no: 'ORDER001',
      out_request_no: 'ASSOC001',
    };
    await service.associateOrder(req);
    expect(mockClient.post).toHaveBeenCalledWith('/v3/marketing/busifavor/coupons/associate', req);

    await service.disassociateOrder(req);
    expect(mockClient.post).toHaveBeenCalledWith(
      '/v3/marketing/busifavor/coupons/disassociate',
      req,
    );
  });
});

describe('PayrollCardService', () => {
  let service: PayrollCardService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    mchid: string;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      put: vi.fn(),
      mchid: '1900000100',
    };
    MockWxPayClient.mockImplementation(() => mockClient);
    service = new PayrollCardService(mockClient as unknown as WxPayClient);
  });

  it('should query authorization', async () => {
    mockClient.get.mockResolvedValue({ data: { authorized: true } });
    const result = await service.queryAuthorization({
      sub_mchid: '1900000100',
      appid: 'wx123456',
      openid: 'user-001',
    });
    expect(mockClient.get).toHaveBeenCalled();
    expect(result.data.authorized).toBe(true);
  });

  it('should create token', async () => {
    mockClient.post.mockResolvedValue({ data: { token: 'token-001' } });
    const result = await service.createToken({
      sub_mchid: '1900000100',
      appid: 'wx123456',
      openid: 'user-001',
      out_request_no: 'REQ001',
    });
    expect(mockClient.post).toHaveBeenCalled();
    expect(result.data.token).toBe('token-001');
  });

  it('should create authentication', async () => {
    mockClient.post.mockResolvedValue({ data: { authentication_id: 'auth-001' } });
    const result = await service.createAuthentication({
      sub_mchid: '1900000100',
      appid: 'wx123456',
      openid: 'user-001',
      out_request_no: 'REQ002',
      token: 'token-001',
      scene: 'PAYMENT',
    });
    expect(mockClient.post).toHaveBeenCalled();
    expect(result.data.authentication_id).toBe('auth-001');
  });

  it('should query authentication', async () => {
    mockClient.get.mockResolvedValue({ data: { status: 'SUCCESS' } });
    const result = await service.queryAuthentication('REQ002', { sub_mchid: '1900000100' });
    expect(mockClient.get).toHaveBeenCalled();
    expect(result.data.status).toBe('SUCCESS');
  });

  it('should create transfer batch', async () => {
    mockClient.post.mockResolvedValue({ data: { batch_id: 'batch-001' } });
    const result = await service.createTransferBatch({
      sub_mchid: '1900000100',
      appid: 'wx123456',
      out_batch_no: 'BATCH001',
      batch_name: '工资发放',
      batch_remark: '2024年1月工资',
      total_amount: 10000,
      total_num: 1,
      transfer_detail_list: [
        {
          out_detail_no: 'DETAIL001',
          transfer_amount: 10000,
          transfer_remark: '工资',
          openid: 'user-001',
        },
      ],
    });
    expect(mockClient.post).toHaveBeenCalled();
    expect(result.data.batch_id).toBe('batch-001');
  });
});

describe('RetailStoreService (零售小店活动官方 API v3)', () => {
  let service: RetailStoreService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    mchid: string;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
      mchid: '1900000100',
    };
    MockWxPayClient.mockImplementation(() => mockClient);
    service = new RetailStoreService(mockClient as unknown as WxPayClient);
  });

  it('should add, list, and delete representatives', async () => {
    mockClient.put.mockResolvedValue({ data: { add_time: '2024-01-15T10:00:00+08:00' } });
    await service.addRepresentative('ACT001', { openid: 'openid-001' });
    expect(mockClient.put).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/ACT001/representative',
      { openid: 'openid-001' },
    );

    mockClient.get.mockResolvedValue({ data: { data: [] } });
    await service.listRepresentatives('ACT001', { offset: 0, limit: 10 });
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/ACT001/representatives',
      { offset: 0, limit: 10 },
    );

    mockClient.delete.mockResolvedValue({ data: { delete_time: '2024-01-15T11:00:00+08:00' } });
    await service.deleteRepresentative('ACT001', { openid: 'openid-001' });
    expect(mockClient.delete).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/ACT001/representative',
      undefined,
      { openid: 'openid-001' },
    );
  });

  it('should add, list, get, delete stores and create materials', async () => {
    mockClient.post.mockResolvedValue({ data: { brand_id: 'BRAND001' } });
    await service.addStores('BRAND001', { stores: [{ store_code: 'STORE001' }] });
    expect(mockClient.post).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/BRAND001/stores',
      { stores: [{ store_code: 'STORE001' }] },
    );

    mockClient.get.mockResolvedValue({ data: { data: [] } });
    await service.listStores('BRAND001', { limit: 20 });
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/BRAND001/stores',
      { limit: 20 },
    );

    await service.getStore('BRAND001', 'STORE001');
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/BRAND001/stores/STORE001',
    );

    mockClient.delete.mockResolvedValue({ data: {} });
    await service.deleteStores('BRAND001', { stores: [{ store_code: 'STORE001' }] });
    expect(mockClient.delete).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/BRAND001/stores',
      undefined,
      { stores: [{ store_code: 'STORE001' }] },
    );

    await service.createMaterials('BRAND001', { out_request_no: 'MAT001', material_num: 10 });
    expect(mockClient.post).toHaveBeenCalledWith(
      '/v3/marketing/goods-subsidy-activity/retail-store-act/BRAND001/materials',
      { out_request_no: 'MAT001', material_num: 10 },
    );
  });
});

describe('ScanAndRideService (智慧交通 / ETC 官方 API v3)', () => {
  let service: ScanAndRideService;
  let mockClient: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    mchid: string;
  };

  beforeEach(() => {
    mockClient = {
      post: vi.fn(),
      get: vi.fn(),
      mchid: '1900000100',
    };
    MockWxPayClient.mockImplementation(() => mockClient);
    service = new ScanAndRideService(mockClient as unknown as WxPayClient);
  });

  it('should preopen ETC contract', async () => {
    mockClient.post.mockResolvedValue({ data: { open_id: 'user-001' } });
    const req = {
      appid: 'wx123456',
      openid: 'user-001',
      plan_id: '123456',
      plate_number: '粤B88888',
    };
    const result = await service.preopen(req);
    expect(mockClient.post).toHaveBeenCalledWith('/v3/vehicle/etc/preopen', req);
    expect(result.data.open_id).toBe('user-001');
  });

  it('should query user contracts and contract by id', async () => {
    mockClient.get.mockResolvedValue({ data: { contract_id: 'CTR001' } });
    await service.queryUserContracts('user-001', { plan_id: '123456' });
    expect(mockClient.get).toHaveBeenCalledWith('/v3/vehicle/etc/users/user-001/contracts', {
      plan_id: '123456',
    });

    await service.queryContract('CTR001', { sub_mchid: '1900000101' });
    expect(mockClient.get).toHaveBeenCalledWith('/v3/vehicle/etc/contracts/CTR001', {
      sub_mchid: '1900000101',
    });
  });

  it('should create highway transaction and query by out_trade_no / transaction_id', async () => {
    mockClient.post.mockResolvedValue({ data: { transaction_id: 'TX001' } });
    const req = {
      out_trade_no: 'ETC_ORDER_001',
      appid: 'wx123456',
      contract_id: 'CTR001',
      description: '高速通行费',
      amount: { total: 3500, currency: 'CNY' },
    };
    const res = await service.createHighwayTransaction(req);
    expect(mockClient.post).toHaveBeenCalledWith('/v3/vehicle/etc/transactions/highway', req);
    expect(res.data.transaction_id).toBe('TX001');

    mockClient.get.mockResolvedValue({ data: { trade_state: 'SUCCESS' } });
    await service.queryTransactionByOutTradeNo('ETC_ORDER_001');
    expect(mockClient.get).toHaveBeenCalledWith(
      '/v3/vehicle/etc/transactions/out-trade-no/ETC_ORDER_001',
      undefined,
    );

    await service.queryTransactionById('TX001');
    expect(mockClient.get).toHaveBeenCalledWith('/v3/vehicle/etc/transactions/id/TX001', undefined);
  });
});
