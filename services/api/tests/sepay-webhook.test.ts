import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import request from "supertest";

import { createApp } from "../src/app";
import { getDbPool } from "../src/config/database";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { signAccessToken } from "../src/services/token.service";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const sepayService = require("../src/modules/payments/sepay.service");

describe("SePay Auto-VietQR Payment & Webhook Integration", () => {
  const app = createApp();
  const pool = getDbPool();
  const createdOrderIds: number[] = [];
  const stockAdjustments: Array<{ skuId: number; delta: number }> = [];

  after(async () => {
    for (const adj of stockAdjustments) {
      await pool.execute("UPDATE product_skus SET stock = stock + ? WHERE id = ?", [adj.delta, adj.skuId]).catch(() => {});
    }
    for (const orderId of createdOrderIds) {
      await pool.execute("DELETE FROM audit_logs WHERE entity_type = 'ORDER' AND entity_id = ?", [String(orderId)]).catch(() => {});
      await pool.execute("DELETE FROM notifications WHERE reference_type = 'ORDER' AND reference_id = ?", [String(orderId)]).catch(() => {});
      await pool.execute("DELETE FROM payments WHERE order_id = ?", [orderId]).catch(() => {});
      await pool.execute("DELETE FROM order_items WHERE order_id = ?", [orderId]).catch(() => {});
      await pool.execute("DELETE FROM orders WHERE id = ?", [orderId]).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
    await pool.end().catch(() => {});
  });

  it("extracts PCMALL and legacy DH order IDs accurately from real bank transfer memos", () => {
    assert.equal(sepayService.extractOrderIdFromPayload({ code: "PCMALL768" }), 768);
    assert.equal(
      sepayService.extractOrderIdFromPayload({ content: "MBVCB.6543210.PCMALL768.CHUYEN TIEN" }),
      768
    );
    assert.equal(
      sepayService.extractOrderIdFromPayload({ content: "NGUYEN VAN A thanh toan pcmall 1024" }),
      1024
    );
    assert.equal(sepayService.extractOrderIdFromPayload({ content: "DH995 0909123456" }), 995);
    assert.equal(sepayService.extractOrderIdFromPayload({ content: "Chuyen tien ca phe 50000" }), null);
  });

  it("enforces webhook API key auth, owner QR info access, underpaid guard, auto-approval & deduplication", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0, "Needs at least one user");
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0, "Needs an active SKU with stock >= 2");
    const sku = skus[0];

    const customerToken = signAccessToken({
      userId: String(user.id),
      email: user.email,
      role: "CUSTOMER"
    });
    const attackerToken = signAccessToken({
      userId: String(Number(user.id) + 888888),
      email: "other@example.com",
      role: "CUSTOMER"
    });

    // 1. Checkout with BANK_TRANSFER
    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "BANK_TRANSFER",
        shippingAddress: "Test SePay - 0909888777 - Q1, HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    const expectedAmount = Math.round(Number(checkoutRes.body.data.final_amount || sku.price));
    createdOrderIds.push(orderId);
    stockAdjustments.push({ skuId: sku.id, delta: 1 });

    // 2. Owner can fetch SePay QR payment info; another customer gets 403 (IDOR blocked)
    const qrInfoRes = await request(app)
      .get(`/api/payments/sepay/order/${orderId}`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(qrInfoRes.status, 200);
    assert.equal(qrInfoRes.body.data.orderId, orderId);
    assert.equal(qrInfoRes.body.data.transferContent, `PCMALL${orderId}`);
    assert.equal(qrInfoRes.body.data.amount, expectedAmount);
    assert.ok(String(qrInfoRes.body.data.qrUrl).startsWith("https://qr.sepay.vn/img?"));

    const idorQrRes = await request(app)
      .get(`/api/payments/sepay/order/${orderId}`)
      .set("Authorization", `Bearer ${attackerToken}`);
    assert.equal(idorQrRes.status, 403);

    // 3. Configure temporary SePay Webhook API key for webhook tests
    const origKey = env.sepayWebhookApiKey;
    const origProcessKey = process.env.SEPAY_WEBHOOK_API_KEY;
    const testApiKey = "sepay_test_webhook_secret_key_987654";
    (env as any).sepayWebhookApiKey = testApiKey;
    process.env.SEPAY_WEBHOOK_API_KEY = testApiKey;

    try {
      // 3a. Missing or invalid Authorization header -> 401
      const noAuthRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .send({ id: 1, transferType: "in", transferAmount: expectedAmount, content: `PCMALL${orderId}` });
      assert.equal(noAuthRes.status, 401);

      const badAuthRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", "Apikey wrong_key")
        .send({ id: 1, transferType: "in", transferAmount: expectedAmount, content: `PCMALL${orderId}` });
      assert.equal(badAuthRes.status, 401);

      // 3b. Outgoing transfer ("out") -> ignored cleanly (200)
      const outRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({ id: 50001, transferType: "out", transferAmount: expectedAmount, content: `PCMALL${orderId}` });
      assert.equal(outRes.status, 200);
      assert.equal(outRes.body.ignored, true);

      // 3c. Unrelated personal transfer -> 200 matched=false
      const unmatchedRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({ id: 50002, transferType: "in", transferAmount: 25000, content: "Tien an trua" });
      assert.equal(unmatchedRes.status, 200);
      assert.equal(unmatchedRes.body.matched, false);

      // 3d. Underpaid transfer -> order remains PENDING, NOT PAID, audit log recorded
      const underpaidAmount = Math.max(1000, expectedAmount - 50000);
      const underpaidRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: 50003,
          gateway: "MBBank",
          transactionDate: "2026-11-23 09:30:00",
          transferType: "in",
          transferAmount: underpaidAmount,
          content: `MBVCB.111.PCMALL${orderId}.CHUYEN THIEU`,
          referenceCode: `FT_UNDER_${orderId}`
        });
      assert.equal(underpaidRes.status, 200);
      assert.equal(underpaidRes.body.underpaid, true);

      const [stillPendingRows]: any = await pool.execute("SELECT status, payment_status FROM orders WHERE id = ?", [orderId]);
      assert.equal(stillPendingRows[0].status, "PENDING");
      assert.notEqual(stillPendingRows[0].payment_status, "PAID");

      // 3e. Exact transfer -> auto-approved atomically (orders: PAID/PROCESSING, payments: SEPAY_VIETQR/PAID + referenceCode)
      const refCode = `FT261123SEPAY${orderId}`;
      const paidRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: 50004,
          gateway: "Techcombank",
          transactionDate: "2026-11-23 09:35:00",
          transferType: "in",
          transferAmount: expectedAmount,
          code: `PCMALL${orderId}`,
          content: `TCB.998877.PCMALL${orderId}.CT NHANH 247`,
          referenceCode: refCode
        });
      assert.equal(paidRes.status, 200);
      assert.equal(paidRes.body.success, true);
      assert.equal(paidRes.body.status, "PROCESSING");
      assert.equal(paidRes.body.paymentStatus, "PAID");
      assert.equal(paidRes.body.transactionCode, refCode);

      const [paidOrderRows]: any = await pool.execute("SELECT status, payment_status FROM orders WHERE id = ?", [orderId]);
      assert.equal(paidOrderRows[0].status, "PROCESSING");
      assert.equal(paidOrderRows[0].payment_status, "PAID");

      const [paidPaymentRows]: any = await pool.execute(
        "SELECT provider, status, transaction_code FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        [orderId]
      );
      assert.equal(paidPaymentRows[0].provider, "SEPAY_VIETQR");
      assert.equal(paidPaymentRows[0].status, "PAID");
      assert.equal(paidPaymentRows[0].transaction_code, refCode);

      // 3f. Duplicate replay -> idempotent 200 (duplicate: true)
      const replayRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: 50004,
          gateway: "Techcombank",
          transactionDate: "2026-11-23 09:35:00",
          transferType: "in",
          transferAmount: expectedAmount,
          code: `PCMALL${orderId}`,
          content: `TCB.998877.PCMALL${orderId}.CT NHANH 247`,
          referenceCode: refCode
        });
      assert.equal(replayRes.status, 200);
      assert.equal(replayRes.body.duplicate, true);

      // Verify audit logs + notification created
      await new Promise((r) => setTimeout(r, 100));
      const [auditRows]: any = await pool.execute(
        "SELECT action FROM audit_logs WHERE entity_type = 'ORDER' AND entity_id = ?",
        [String(orderId)]
      );
      const auditActions = auditRows.map((r: any) => r.action);
      assert.ok(auditActions.includes("SEPAY_PAYMENT_UNDERPAID"));
      assert.ok(auditActions.includes("SEPAY_PAYMENT_AUTO_APPROVED"));

      const [notifRows]: any = await pool.execute(
        "SELECT title FROM notifications WHERE reference_type = 'ORDER' AND reference_id = ?",
        [String(orderId)]
      );
      const titles = notifRows.map((n: any) => String(n.title));
      assert.ok(titles.some((t: string) => t.includes("Thanh toán & đặt hàng thành công")));
    } finally {
      (env as any).sepayWebhookApiKey = origKey;
      if (origProcessKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY;
      else process.env.SEPAY_WEBHOOK_API_KEY = origProcessKey;
    }
  });

  it("auto-approves pending BANK_TRANSFER orders via SePay Pull Sync API (no tunnel required) and deduplicates against subsequent webhook", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });

    // Create unpaid BANK_TRANSFER order
    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "BANK_TRANSFER",
        shippingAddress: "Pull Sync Test - 0356565991 - HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    const expectedAmount = Math.round(Number(checkoutRes.body.data.final_amount || sku.price));
    createdOrderIds.push(orderId);
    stockAdjustments.push({ skuId: sku.id, delta: 1 });

    const origToken = env.sepayApiToken;
    const origProcessToken = process.env.SEPAY_API_TOKEN;
    const origWebhookKey = env.sepayWebhookApiKey;
    const origProcessWebhookKey = process.env.SEPAY_WEBHOOK_API_KEY;
    const fakeToken = "sepay_bearer_token_test_12345";
    const fakeWebhookKey = "sepay_webhook_key_test_12345";
    (env as any).sepayApiToken = fakeToken;
    process.env.SEPAY_API_TOKEN = fakeToken;
    (env as any).sepayWebhookApiKey = fakeWebhookKey;
    process.env.SEPAY_WEBHOOK_API_KEY = fakeWebhookKey;
    sepayService.resetSepaySyncCooldownForTest();

    try {
      const refNo = `FT261123POLL${orderId}`;
      let capturedAuthHeader = "";
      const mockFetcher = async (_url: string, config: any) => {
        capturedAuthHeader = config?.headers?.Authorization || "";
        return {
          data: {
            status: 200,
            transactions: [
              {
                id: `77${orderId}`,
                bank_brand_name: "Sacombank",
                account_number: "0356565991",
                transaction_date: "2026-11-23 10:45:00",
                amount_out: "0.00",
                amount_in: `${expectedAmount}.00`,
                transaction_content: `STB.8888.PCMALL${orderId}.CHUYEN KHOAN NHANH`,
                reference_number: refNo,
                code: null
              }
            ]
          }
        };
      };

      const syncResult = await sepayService.syncPendingSepayOrders({ force: true, fetcher: mockFetcher });
      assert.equal(capturedAuthHeader, `Bearer ${fakeToken}`);
      assert.equal(syncResult.skipped, false);
      assert.ok(syncResult.approvedOrderIds.includes(orderId));

      const [orderRows]: any = await pool.execute("SELECT status, payment_status FROM orders WHERE id = ?", [orderId]);
      assert.equal(orderRows[0].status, "PROCESSING");
      assert.equal(orderRows[0].payment_status, "PAID");

      const [paymentRows]: any = await pool.execute(
        "SELECT provider, status, transaction_code FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        [orderId]
      );
      assert.equal(paymentRows[0].provider, "SEPAY_VIETQR");
      assert.equal(paymentRows[0].status, "PAID");
      assert.equal(paymentRows[0].transaction_code, refNo);

      // If the same transaction later arrives via Webhook, it MUST be deduplicated cleanly
      const dupWebhookRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${fakeWebhookKey}`)
        .send({
          id: Number(`77${orderId}`),
          gateway: "Sacombank",
          transferType: "in",
          transferAmount: expectedAmount,
          content: `STB.8888.PCMALL${orderId}.CHUYEN KHOAN NHANH`,
          referenceCode: refNo
        });
      assert.equal(dupWebhookRes.status, 200);
      assert.equal(dupWebhookRes.body.duplicate, true);
    } finally {
      (env as any).sepayApiToken = origToken;
      if (origProcessToken === undefined) delete process.env.SEPAY_API_TOKEN;
      else process.env.SEPAY_API_TOKEN = origProcessToken;
      (env as any).sepayWebhookApiKey = origWebhookKey;
      if (origProcessWebhookKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY;
      else process.env.SEPAY_WEBHOOK_API_KEY = origProcessWebhookKey;
      sepayService.resetSepaySyncCooldownForTest();
    }
  });

  it("supports cumulative multi-transfer VietQR partial payments, dynamic remainingAmount QR, replay dedup, partial-pay guards, and auto-approval", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });

    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "BANK_TRANSFER",
        shippingAddress: "Partial VietQR Test - 0909111222 - Q3, HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    const expectedAmount = Math.round(Number(checkoutRes.body.data.final_amount || sku.price));
    createdOrderIds.push(orderId);
    stockAdjustments.push({ skuId: sku.id, delta: 1 });

    const part1 = Math.max(1000, Math.floor(expectedAmount / 2));
    const part2 = expectedAmount - part1;
    assert.ok(part1 > 0 && part2 > 0, "Expected order amount must split into two positive transfers");

    const origKey = env.sepayWebhookApiKey;
    const origProcessKey = process.env.SEPAY_WEBHOOK_API_KEY;
    const testApiKey = "sepay_partial_test_key_456789";
    (env as any).sepayWebhookApiKey = testApiKey;
    process.env.SEPAY_WEBHOOK_API_KEY = testApiKey;

    try {
      // Transfer #1: Partial payment
      const res1 = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: Number(`81${orderId}`),
          gateway: "MBBank",
          transactionDate: "2026-11-29 10:00:00",
          transferType: "in",
          transferAmount: part1,
          content: `MB.PART1.PCMALL${orderId}`,
          referenceCode: `FT_PART1_${orderId}`
        });
      assert.equal(res1.status, 200);
      assert.equal(res1.body.underpaid, true);
      assert.equal(res1.body.paidAmount, part1);
      assert.equal(res1.body.remainingAmount, part2);

      // VietQR endpoint reflects partial progress and encodes exact remainingAmount in QR URL
      const qrInfoRes = await request(app)
        .get(`/api/payments/sepay/order/${orderId}`)
        .set("Authorization", `Bearer ${customerToken}`);
      assert.equal(qrInfoRes.status, 200);
      assert.equal(qrInfoRes.body.data.amount, expectedAmount);
      assert.equal(qrInfoRes.body.data.paidAmount, part1);
      assert.equal(qrInfoRes.body.data.remainingAmount, part2);
      assert.equal(qrInfoRes.body.data.isPartiallyPaid, true);
      assert.equal(qrInfoRes.body.data.partialTransfersCount, 1);
      assert.ok(String(qrInfoRes.body.data.qrUrl).includes(`amount=${part2}`));

      // Order detail endpoint exposes paidAmount & remainingAmount
      const orderDetailRes = await request(app)
        .get(`/api/orders/${orderId}`)
        .set("Authorization", `Bearer ${customerToken}`);
      assert.equal(orderDetailRes.status, 200);
      assert.equal(orderDetailRes.body.data.paidAmount, part1);
      assert.equal(orderDetailRes.body.data.remainingAmount, part2);

      // Replaying Transfer #1 must be deduplicated without incrementing paid_amount
      const replayPart1 = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: Number(`81${orderId}`),
          gateway: "MBBank",
          transactionDate: "2026-11-29 10:00:00",
          transferType: "in",
          transferAmount: part1,
          content: `MB.PART1.PCMALL${orderId}`,
          referenceCode: `FT_PART1_${orderId}`
        });
      assert.equal(replayPart1.status, 200);
      assert.equal(replayPart1.body.duplicate, true);
      assert.equal(replayPart1.body.paidAmount, part1);

      // Switching payment method or self-canceling must be blocked (409) after partial transfer
      const switchBlockedRes = await request(app)
        .patch(`/api/orders/${orderId}/payment-method`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ paymentMethod: "COD" });
      assert.equal(switchBlockedRes.status, 409);

      const cancelBlockedRes = await request(app)
        .post(`/api/orders/${orderId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);
      assert.equal(cancelBlockedRes.status, 409);

      // Transfer #2: Remaining balance -> auto-approves atomically
      const res2 = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: Number(`82${orderId}`),
          gateway: "MBBank",
          transactionDate: "2026-11-29 10:03:00",
          transferType: "in",
          transferAmount: part2,
          content: `MB.PART2.PCMALL${orderId}`,
          referenceCode: `FT_PART2_${orderId}`
        });
      assert.equal(res2.status, 200);
      assert.equal(res2.body.status, "PROCESSING");
      assert.equal(res2.body.paymentStatus, "PAID");
      assert.equal(res2.body.paidAmount, expectedAmount);
      assert.equal(res2.body.overpaid, false);
      assert.equal(res2.body.transferCount, 2);

      const [paymentRows]: any = await pool.execute(
        "SELECT status, paid_amount FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        [orderId]
      );
      assert.equal(paymentRows[0].status, "PAID");
      assert.equal(Math.round(Number(paymentRows[0].paid_amount)), expectedAmount);
    } finally {
      (env as any).sepayWebhookApiKey = origKey;
      if (origProcessKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY;
      else process.env.SEPAY_WEBHOOK_API_KEY = origProcessKey;
    }
  });

  it("records SEPAY_PAYMENT_OVERPAID audit log when transfer exceeds expected order amount and blocks payment method switch on PAID orders", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });

    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "BANK_TRANSFER",
        shippingAddress: "Overpaid VietQR Test - 0909333444 - Q5, HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    const expectedAmount = Math.round(Number(checkoutRes.body.data.final_amount || sku.price));
    createdOrderIds.push(orderId);
    stockAdjustments.push({ skuId: sku.id, delta: 1 });

    const origKey = env.sepayWebhookApiKey;
    const origProcessKey = process.env.SEPAY_WEBHOOK_API_KEY;
    const testApiKey = "sepay_overpaid_test_key_654321";
    (env as any).sepayWebhookApiKey = testApiKey;
    process.env.SEPAY_WEBHOOK_API_KEY = testApiKey;

    try {
      const excess = 25000;
      const overpaidRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: Number(`85${orderId}`),
          gateway: "Vietcombank",
          transactionDate: "2026-11-29 10:15:00",
          transferType: "in",
          transferAmount: expectedAmount + excess,
          content: `VCB.OVER.PCMALL${orderId}`,
          referenceCode: `FT_OVER_${orderId}`
        });
      assert.equal(overpaidRes.status, 200);
      assert.equal(overpaidRes.body.status, "PROCESSING");
      assert.equal(overpaidRes.body.paymentStatus, "PAID");
      assert.equal(overpaidRes.body.overpaid, true);
      assert.equal(overpaidRes.body.overpaidAmount, excess);
      assert.equal(overpaidRes.body.paidAmount, expectedAmount + excess);

      await new Promise((r) => setTimeout(r, 100));
      const [auditRows]: any = await pool.execute(
        "SELECT action FROM audit_logs WHERE entity_type = 'ORDER' AND entity_id = ?",
        [String(orderId)]
      );
      const actions = auditRows.map((r: any) => r.action);
      assert.ok(actions.includes("SEPAY_PAYMENT_AUTO_APPROVED"));
      assert.ok(actions.includes("SEPAY_PAYMENT_OVERPAID"));

      // Paid order cannot switch payment method
      const switchPaidRes = await request(app)
        .patch(`/api/orders/${orderId}/payment-method`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ paymentMethod: "COD" });
      assert.equal(switchPaidRes.status, 400);
    } finally {
      (env as any).sepayWebhookApiKey = origKey;
      if (origProcessKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY;
      else process.env.SEPAY_WEBHOOK_API_KEY = origProcessKey;
    }
  });

  it("allows owner to switch payment method on unpaid PENDING orders (VNPAY -> BANK_TRANSFER -> COD) with ownership & status guards", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });
    const attackerToken = signAccessToken({
      userId: String(Number(user.id) + 777777),
      email: "attacker@example.com",
      role: "CUSTOMER"
    });

    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "VNPAY",
        shippingAddress: "Switch Method Test - 0909555666 - Q7, HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    createdOrderIds.push(orderId);

    // Non-owner blocked (403)
    const idorSwitchRes = await request(app)
      .patch(`/api/orders/${orderId}/payment-method`)
      .set("Authorization", `Bearer ${attackerToken}`)
      .send({ paymentMethod: "COD" });
    assert.equal(idorSwitchRes.status, 403);

    // Switch VNPAY -> BANK_TRANSFER
    const toQrRes = await request(app)
      .patch(`/api/orders/${orderId}/payment-method`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ paymentMethod: "BANK_TRANSFER" });
    assert.equal(toQrRes.status, 200);
    assert.equal(toQrRes.body.data.payment_method, "BANK_TRANSFER");
    assert.equal(toQrRes.body.data.payment_status, "PENDING_GATEWAY");

    const qrRes = await request(app)
      .get(`/api/payments/sepay/order/${orderId}`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(qrRes.status, 200);
    assert.equal(qrRes.body.data.paymentMethod, "BANK_TRANSFER");

    // Switch BANK_TRANSFER -> COD
    const toCodRes = await request(app)
      .patch(`/api/orders/${orderId}/payment-method`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ paymentMethod: "COD" });
    assert.equal(toCodRes.status, 200);
    assert.equal(toCodRes.body.data.payment_method, "COD");
    assert.equal(toCodRes.body.data.payment_status, "UNPAID");

    const [payRows]: any = await pool.execute(
      "SELECT payment_method, provider, status FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
      [orderId]
    );
    assert.equal(payRows[0].payment_method, "COD");
    assert.equal(payRows[0].provider, "COD");
    assert.equal(payRows[0].status, "UNPAID");

    await new Promise((r) => setTimeout(r, 100));
    const [auditRows]: any = await pool.execute(
      "SELECT action FROM audit_logs WHERE entity_type = 'ORDER' AND entity_id = ?",
      [String(orderId)]
    );
    assert.ok(auditRows.some((r: any) => r.action === "ORDER_PAYMENT_METHOD_CHANGED"));

    // Cancel order (restores stock cleanly) -> switching payment method on CANCELED order must return 400
    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(cancelRes.status, 200);

    const switchCanceledRes = await request(app)
      .patch(`/api/orders/${orderId}/payment-method`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ paymentMethod: "VNPAY" });
    assert.equal(switchCanceledRes.status, 400);
  });

  it("deduplicates concurrent and sequential checkout requests with the same Idempotency-Key without double-deducting stock", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 5 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];
    const initialStock = Number(sku.stock);

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });

    // Invalid too-short Idempotency-Key rejected with 400
    const shortKeyRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .set("Idempotency-Key", "short")
      .send({
        paymentMethod: "COD",
        shippingAddress: "Idem Invalid Key - 0909000111 - HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(shortKeyRes.status, 400);

    const idemKey = `checkout-idem-test-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const payload = {
      paymentMethod: "BANK_TRANSFER",
      shippingAddress: "Idem Concurrent Test - 0909000222 - Q1, HCM",
      shippingFee: 0,
      items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
    };

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/orders/checkout")
        .set("Authorization", `Bearer ${customerToken}`)
        .set("Idempotency-Key", idemKey)
        .send(payload),
      request(app)
        .post("/api/orders/checkout")
        .set("Authorization", `Bearer ${customerToken}`)
        .set("Idempotency-Key", idemKey)
        .send(payload)
    ]);

    assert.ok([200, 201].includes(resA.status), `Unexpected resA status ${resA.status}`);
    assert.ok([200, 201].includes(resB.status), `Unexpected resB status ${resB.status}`);
    const orderIdA = Number(resA.body.data.id);
    const orderIdB = Number(resB.body.data.id);
    assert.equal(orderIdA, orderIdB, "Concurrent duplicate checkout with same Idempotency-Key must return identical order");
    assert.ok(resA.status === 201 || resB.status === 201);
    assert.ok(resA.body.replayed === true || resB.body.replayed === true);

    createdOrderIds.push(orderIdA);
    stockAdjustments.push({ skuId: sku.id, delta: 1 });

    // Sequential retry with same Idempotency-Key replays cleanly
    const resC = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .set("Idempotency-Key", idemKey)
      .send(payload);
    assert.equal(resC.status, 200);
    assert.equal(resC.body.replayed, true);
    assert.equal(resC.headers["idempotency-replayed"], "true");
    assert.equal(Number(resC.body.data.id), orderIdA);

    // Stock decreased by EXACTLY 1 (never 2 or 3)
    const [stockRows]: any = await pool.execute("SELECT stock FROM product_skus WHERE id = ?", [sku.id]);
    assert.equal(Number(stockRows[0].stock), initialStock - 1);
  });

  it("marks late SePay transfers on CANCELED orders as REFUND_PENDING, surfaces in server-paginated REFUND_QUEUE, and resolves to REFUNDED", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });
    const adminToken = signAccessToken({ userId: String(user.id), email: user.email, role: "ADMIN" });
    const [realCustomers]: any = await pool.execute(
      "SELECT u.id, u.email FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE UPPER(COALESCE(r.name, 'CUSTOMER')) = 'CUSTOMER' ORDER BY u.id ASC LIMIT 1"
    );
    const nonAdminToken = realCustomers.length > 0
      ? signAccessToken({ userId: String(realCustomers[0].id), email: realCustomers[0].email, role: "CUSTOMER" })
      : signAccessToken({ userId: String(Number(user.id) + 666666), email: "customer-rbac@example.com", role: "CUSTOMER" });

    // 1. Checkout & immediately cancel order (stock automatically restored)
    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "BANK_TRANSFER",
        shippingAddress: "Late Refund Test - 0909777888 - Q2, HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    const expectedAmount = Math.round(Number(checkoutRes.body.data.final_amount || sku.price));
    createdOrderIds.push(orderId);

    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(cancelRes.status, 200);

    const origKey = env.sepayWebhookApiKey;
    const origProcessKey = process.env.SEPAY_WEBHOOK_API_KEY;
    const testApiKey = "sepay_refund_test_key_112233";
    (env as any).sepayWebhookApiKey = testApiKey;
    process.env.SEPAY_WEBHOOK_API_KEY = testApiKey;

    try {
      // 2. Late SePay transfer arrives after cancellation -> REFUND_PENDING
      const lateRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: Number(`91${orderId}`),
          gateway: "ACB",
          transactionDate: "2026-11-29 11:00:00",
          transferType: "in",
          transferAmount: expectedAmount,
          content: `ACB.LATE.PCMALL${orderId}`,
          referenceCode: `FT_LATE_${orderId}`
        });
      assert.equal(lateRes.status, 200);
      assert.equal(lateRes.body.warning, "order_already_canceled");
      assert.equal(lateRes.body.refundPending, true);
      assert.equal(lateRes.body.paymentStatus, "REFUND_PENDING");
      assert.equal(lateRes.body.paidAmount, expectedAmount);

      // 3. Server-side paginated/filtered REFUND_QUEUE returns this order with accurate summary
      const queueRes = await request(app)
        .get("/api/orders")
        .set("Authorization", `Bearer ${adminToken}`)
        .query({
          page: 1,
          limit: 10,
          paymentMethod: "BANK_TRANSFER",
          reconciliation: "REFUND_QUEUE",
          search: `#${orderId}`
        });
      assert.equal(queueRes.status, 200);
      assert.ok(queueRes.body.pagination);
      assert.equal(queueRes.body.pagination.total, 1);
      assert.ok(queueRes.body.summary.refundPendingCount >= 1);
      assert.ok(queueRes.body.summary.totalRefundDueAmount >= expectedAmount);
      assert.equal(Number(queueRes.body.data[0].id), orderId);
      assert.equal(queueRes.body.data[0].payment_status, "REFUND_PENDING");
      assert.equal(queueRes.body.data[0].refundDueAmount, expectedAmount);

      // 4. Non-admin customer blocked from refund endpoint (403)
      const custRefundRes = await request(app)
        .patch(`/api/orders/${orderId}/refund`)
        .set("Authorization", `Bearer ${nonAdminToken}`)
        .send({ refundReference: "UNAUTHORIZED" });
      assert.equal(custRefundRes.status, 403);

      // 5. Admin confirms refund -> REFUNDED
      const refundRes = await request(app)
        .patch(`/api/orders/${orderId}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          refundReference: `FT_REFUND_${orderId}`,
          note: "Đã hoàn tiền chuyển khoản muộn về STK khách"
        });
      assert.equal(refundRes.status, 200);
      assert.equal(refundRes.body.data.payment_status, "REFUNDED");
      assert.equal(refundRes.body.refund.mode, "FULL_REFUND");
      assert.equal(refundRes.body.refund.refundAmount, expectedAmount);

      // 6. Calling refund again rejected with 400
      const dupRefundRes = await request(app)
        .patch(`/api/orders/${orderId}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ refundReference: "DUP" });
      assert.equal(dupRefundRes.status, 400);

      await new Promise((r) => setTimeout(r, 100));
      const [auditRows]: any = await pool.execute(
        "SELECT action FROM audit_logs WHERE entity_type = 'ORDER' AND entity_id = ?",
        [String(orderId)]
      );
      assert.ok(auditRows.some((r: any) => r.action === "ORDER_PAYMENT_REFUNDED"));
    } finally {
      (env as any).sepayWebhookApiKey = origKey;
      if (origProcessKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY;
      else process.env.SEPAY_WEBHOOK_API_KEY = origProcessKey;
    }
  });

  it("reconciles overpayment excess refunds via Admin PATCH /api/orders/:id/refund while keeping PAID orders active", async () => {
    const [users]: any = await pool.execute("SELECT id, email FROM users ORDER BY id ASC LIMIT 1");
    assert.ok(users.length > 0);
    const user = users[0];

    const [skus]: any = await pool.execute(
      "SELECT id, product_id, price, stock FROM product_skus WHERE is_active = 1 AND stock >= 2 ORDER BY id ASC LIMIT 1"
    );
    assert.ok(skus.length > 0);
    const sku = skus[0];

    const customerToken = signAccessToken({ userId: String(user.id), email: user.email, role: "CUSTOMER" });
    const adminToken = signAccessToken({ userId: String(user.id), email: user.email, role: "ADMIN" });
    const [realCustomers]: any = await pool.execute(
      "SELECT u.id, u.email FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE UPPER(COALESCE(r.name, 'CUSTOMER')) = 'CUSTOMER' ORDER BY u.id ASC LIMIT 1"
    );
    const nonAdminToken = realCustomers.length > 0
      ? signAccessToken({ userId: String(realCustomers[0].id), email: realCustomers[0].email, role: "CUSTOMER" })
      : signAccessToken({ userId: String(Number(user.id) + 666666), email: "customer-rbac@example.com", role: "CUSTOMER" });

    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        paymentMethod: "BANK_TRANSFER",
        shippingAddress: "Overpaid Refund Test - 0909444555 - Q10, HCM",
        shippingFee: 0,
        items: [{ productId: sku.product_id, productVariantId: sku.id, quantity: 1 }]
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = Number(checkoutRes.body.data.id);
    const expectedAmount = Math.round(Number(checkoutRes.body.data.final_amount || sku.price));
    createdOrderIds.push(orderId);
    stockAdjustments.push({ skuId: sku.id, delta: 1 });

    const origKey = env.sepayWebhookApiKey;
    const origProcessKey = process.env.SEPAY_WEBHOOK_API_KEY;
    const testApiKey = "sepay_overpaid_refund_key_998877";
    (env as any).sepayWebhookApiKey = testApiKey;
    process.env.SEPAY_WEBHOOK_API_KEY = testApiKey;

    try {
      const excess = 30000;
      const overpaidRes = await request(app)
        .post("/api/payments/sepay/webhook")
        .set("Authorization", `Apikey ${testApiKey}`)
        .send({
          id: Number(`95${orderId}`),
          gateway: "TPBank",
          transactionDate: "2026-11-29 11:30:00",
          transferType: "in",
          transferAmount: expectedAmount + excess,
          content: `TPB.EXCESS.PCMALL${orderId}`,
          referenceCode: `FT_EXCESS_${orderId}`
        });
      assert.equal(overpaidRes.status, 200);
      assert.equal(overpaidRes.body.overpaidAmount, excess);

      // Appears in server-side OVERPAID filter
      const overpaidListRes = await request(app)
        .get("/api/orders")
        .set("Authorization", `Bearer ${adminToken}`)
        .query({
          page: 1,
          limit: 5,
          paymentMethod: "BANK_TRANSFER",
          reconciliation: "OVERPAID",
          search: `FT_EXCESS_${orderId}`
        });
      assert.equal(overpaidListRes.status, 200);
      assert.equal(overpaidListRes.body.pagination.total, 1);
      assert.equal(overpaidListRes.body.data[0].overpaidAmount, excess);
      assert.equal(overpaidListRes.body.data[0].refundDueAmount, excess);

      // Admin confirms excess refund -> order stays PAID & PROCESSING, excess drops to 0
      const refundExcessRes = await request(app)
        .patch(`/api/orders/${orderId}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ refundReference: `FT_EXCESS_REF_${orderId}` });
      assert.equal(refundExcessRes.status, 200);
      assert.equal(refundExcessRes.body.refund.mode, "OVERPAYMENT_REFUND");
      assert.equal(refundExcessRes.body.refund.refundAmount, excess);
      assert.equal(refundExcessRes.body.data.status, "PROCESSING");
      assert.equal(refundExcessRes.body.data.payment_status, "PAID");
      assert.equal(refundExcessRes.body.data.overpaidAmount, 0);
      assert.equal(refundExcessRes.body.data.refundDueAmount, 0);
    } finally {
      (env as any).sepayWebhookApiKey = origKey;
      if (origProcessKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY;
      else process.env.SEPAY_WEBHOOK_API_KEY = origProcessKey;
    }
  });
});

