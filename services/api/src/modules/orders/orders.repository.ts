import { prisma } from "../../config/prisma";
import { env } from "../../config/env";

let paymentProofColumnReady: boolean | null = null;

export function getPaymentProviderForMethod(paymentMethod: string | null | undefined) {
  const normalized = String(paymentMethod || "COD").trim().toUpperCase();
  if (normalized === "COD") return "COD";
  if (normalized === "BANK_TRANSFER") return "VIETQR";
  if (normalized === "VNPAY") return env.paymentMockMode ? "VNPAY_SANDBOX_MOCK" : "VNPAY_SANDBOX";
  if (normalized === "MOMO") return env.paymentMockMode ? "MOMO_SANDBOX_MOCK" : "MOMO_SANDBOX";
  return normalized || "COD";
}

export async function createOrderPaymentRecord(
  tx: any,
  order: {
    id: number;
    user_id?: number | null;
    payment_method?: string | null;
    final_amount?: any;
    total_amount?: any;
  },
  options?: {
    provider?: string;
    status?: string;
    redirectUrl?: string | null;
    note?: string | null;
  }
) {
  const method = String(order.payment_method || "COD").trim().toUpperCase();
  const provider = options?.provider || getPaymentProviderForMethod(method);
  const status = options?.status || (method === "COD" ? "UNPAID" : "PENDING_GATEWAY");
  const amount = Number(order.final_amount ?? order.total_amount ?? 0);

  return tx.payment.create({
    data: {
      order_id: Number(order.id),
      user_id: order.user_id ? Number(order.user_id) : null,
      provider,
      payment_method: method,
      amount,
      status,
      redirect_url: options?.redirectUrl || null,
      note: options?.note || null,
      created_at: new Date(),
      updated_at: new Date()
    }
  });
}

export async function syncGatewayPaymentOnRedirect(
  order: {
    id: number;
    user_id?: number | null;
    payment_method?: string | null;
    final_amount?: any;
    total_amount?: any;
  },
  options: {
    redirectUrl: string;
    provider?: string;
    note?: string;
  }
) {
  const numericId = Number(order.id);
  const method = String(order.payment_method || "VNPAY").trim().toUpperCase();
  const provider = options.provider || getPaymentProviderForMethod(method);
  const latest = await prisma.payment.findFirst({
    where: { order_id: numericId },
    orderBy: { id: "desc" }
  });

  // Reset failed/cancelled order payment_status back to PENDING_GATEWAY when retrying
  await prisma.order.updateMany({
    where: {
      id: numericId,
      status: "PENDING",
      payment_status: { in: ["FAILED", "PAYMENT_CANCELLED", "UNPAID"] }
    },
    data: {
      payment_status: "PENDING_GATEWAY",
      updated_at: new Date()
    }
  });

  if (latest && ["PENDING_GATEWAY", "UNPAID", "FAILED", "CANCELED"].includes(String(latest.status || "").toUpperCase())) {
    return prisma.payment.update({
      where: { id: latest.id },
      data: {
        provider,
        status: "PENDING_GATEWAY",
        redirect_url: options.redirectUrl,
        note: options.note || latest.note,
        updated_at: new Date()
      }
    });
  }

  return createOrderPaymentRecord(prisma, order, {
    provider,
    status: "PENDING_GATEWAY",
    redirectUrl: options.redirectUrl,
    note: options.note || "Gateway payment link generated"
  });
}

async function repairLegacyPaidOrders(orderId?: number | string | null) {
  const numericId = orderId !== undefined && orderId !== null ? Number(orderId) : undefined;
  await prisma.order.updateMany({
    where: {
      payment_status: "PAID",
      status: "PAID",
      ...(numericId !== undefined ? { id: numericId } : {})
    },
    data: {
      status: "PROCESSING",
      updated_at: new Date()
    }
  });
}

async function getPaymentProof(orderId: number | string | null | undefined) {
  if (!orderId) return null;
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);
  const order = await prisma.order.findUnique({
    where: { id: numericId },
    select: { payment_proof: true }
  });
  return order?.payment_proof || null;
}

function normalizeShipment(shipment: any) {
  if (!shipment) {
    return null;
  }

  return {
    id: shipment.id,
    orderId: shipment.order_id,
    status: shipment.status,
    trackingCode: shipment.tracking_code
  };
}

function normalizeCustomer(user: any) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone
  };
}

async function getCustomerByUserId(userId: number | null | undefined) {
  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  return normalizeCustomer(user);
}

function parseItemSerialNumbers(item: any): string[] {
  if (Array.isArray(item?.OrderItemSerial) && item.OrderItemSerial.length > 0) {
    return item.OrderItemSerial.map((s: any) => s?.serial_number).filter(Boolean);
  }
  if (Array.isArray(item?.serialNumbers)) {
    return item.serialNumbers.filter(Boolean);
  }
  if (typeof item?.serial_numbers === "string" && item.serial_numbers.trim()) {
    try {
      const parsed = JSON.parse(item.serial_numbers);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      return item.serial_numbers.split(",").map((s: string) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

export async function normalizeOrderRecord<T extends Record<string, any> | null>(order: T) {
  if (!order) {
    return order;
  }

  const { Shipment, Payment, ...rest } = order;
  const latestShipment = Array.isArray(Shipment) && Shipment.length > 0
    ? Shipment[0]
    : null;
  const latestPayment = Array.isArray(Payment) && Payment.length > 0
    ? Payment[0]
    : null;
  const customer = await getCustomerByUserId(rest.user_id);
  const paymentProof = rest.payment_proof || latestPayment?.proof_image_url || (await getPaymentProof(rest.id));
  const normalizedItems = Array.isArray(rest.OrderItem)
    ? rest.OrderItem.map((item: any) => ({
        ...item,
        serialNumbers: parseItemSerialNumbers(item)
      }))
    : rest.OrderItem;

  const expectedFinalAmount = Math.round(Number(rest.final_amount ?? rest.total_amount ?? 0));
  const isPaidOrder = String(rest.payment_status || "").toUpperCase() === "PAID";
  const payStatusUpper = String(rest.payment_status || "").toUpperCase();
  const isCanceledOrder = String(rest.status || "").toUpperCase() === "CANCELED";
  const rawPaidAmount =
    latestPayment?.paid_amount !== undefined && latestPayment?.paid_amount !== null
      ? Math.round(Number(latestPayment.paid_amount))
      : 0;
  const paidAmount = isPaidOrder ? Math.max(rawPaidAmount, expectedFinalAmount) : Math.max(0, rawPaidAmount);
  const remainingAmount = Math.max(0, expectedFinalAmount - paidAmount);
  const overpaidAmount = Math.max(0, paidAmount - expectedFinalAmount);
  const refundDueAmount =
    payStatusUpper === "REFUND_PENDING" || (isCanceledOrder && paidAmount > 0 && payStatusUpper !== "REFUNDED")
      ? paidAmount
      : isPaidOrder && overpaidAmount > 0
        ? overpaidAmount
        : 0;

  return {
    ...rest,
    ...(normalizedItems ? { OrderItem: normalizedItems } : {}),
    payment_proof: paymentProof,
    paymentProof,
    paid_amount: paidAmount,
    paidAmount,
    remaining_amount: remainingAmount,
    remainingAmount,
    overpaid_amount: overpaidAmount,
    overpaidAmount,
    refund_due_amount: refundDueAmount,
    refundDueAmount,
    paymentNote: latestPayment?.note || null,
    transactionCode: latestPayment?.transaction_code || null,
    shipment: normalizeShipment(latestShipment),
    customer
  };
}

export function getOrdersByUser(userId: string) {
  const numericId = parseInt(userId, 10);
  return prisma.order.findMany({
    where: { user_id: numericId },
    include: {
      Shipment: {
        orderBy: { id: "desc" },
        take: 1
      },
      Payment: {
        orderBy: { id: "desc" },
        take: 1
      },
      OrderItem: {
        include: {
          ProductSku: true,
          OrderItemSerial: {
            select: { id: true, serial_number: true, status: true },
            orderBy: { id: "asc" }
          }
        }
      }
    },
    orderBy: { created_at: "desc" }
  });
}

export function getOrderById(orderId: string | number) {
  return prisma.order.findUnique({
    where: { id: typeof orderId === "string" ? parseInt(orderId, 10) : orderId },
    include: {
      Shipment: {
        orderBy: { id: "desc" },
        take: 1
      },
      Payment: {
        orderBy: { id: "desc" },
        take: 1
      },
      OrderItem: {
        include: {
          ProductSku: true,
          OrderItemSerial: {
            select: { id: true, serial_number: true, status: true },
            orderBy: { id: "asc" }
          }
        }
      }
    }
  });
}

export function listOrders() {
  return prisma.order.findMany({
    include: {
      Shipment: {
        orderBy: { id: "desc" },
        take: 1
      },
      Payment: {
        orderBy: { id: "desc" },
        take: 1
      },
      OrderItem: {
        include: {
          ProductSku: true,
          OrderItemSerial: {
            select: { id: true, serial_number: true, status: true },
            orderBy: { id: "asc" }
          }
        }
      }
    },
    orderBy: { created_at: "desc" }
  });
}

export function getOrderByIdempotencyKey(userId: number, idempotencyKey: string) {
  return prisma.order.findFirst({
    where: {
      user_id: userId,
      idempotency_key: idempotencyKey
    },
    include: {
      Shipment: {
        orderBy: { id: "desc" },
        take: 1
      },
      Payment: {
        orderBy: { id: "desc" },
        take: 1
      },
      OrderItem: {
        include: {
          ProductSku: true,
          OrderItemSerial: {
            select: { id: true, serial_number: true, status: true },
            orderBy: { id: "asc" }
          }
        }
      }
    }
  });
}

export interface PaginatedOrdersFilter {
  page?: number;
  limit?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  status?: string;
  reconciliation?: string;
  search?: string;
}

export async function listOrdersPaginated(filter: PaginatedOrdersFilter = {}) {
  const safePage = Math.max(1, Math.floor(Number(filter.page || 1)));
  const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(filter.limit || 15))));
  const offset = (safePage - 1) * safeLimit;

  const paymentMethod = String(filter.paymentMethod || "").trim().toUpperCase();
  const paymentStatus = String(filter.paymentStatus || "").trim().toUpperCase();
  const orderStatus = String(filter.status || "").trim().toUpperCase();
  const reconciliation = String(filter.reconciliation || "ALL").trim().toUpperCase();
  const rawSearch = String(filter.search || "").trim();

  const latestPaymentJoin = `
    LEFT JOIN (
      SELECT p1.order_id, p1.paid_amount, p1.transaction_code, p1.status AS payment_row_status
      FROM payments p1
      INNER JOIN (
        SELECT order_id, MAX(id) AS max_id
        FROM payments
        GROUP BY order_id
      ) pmax ON p1.id = pmax.max_id
    ) lp ON lp.order_id = o.id
    LEFT JOIN users u ON u.id = o.user_id
  `;

  const expectedExpr = "COALESCE(o.final_amount, o.total_amount, 0)";
  const paidExpr = "COALESCE(lp.paid_amount, 0)";
  const payStatusExpr = "UPPER(COALESCE(o.payment_status, ''))";
  const orderStatusExpr = "UPPER(COALESCE(o.status, ''))";

  // Base conditions (scoped for KPI summary across tabs)
  const summaryConditions: string[] = [];
  const summaryParams: any[] = [];
  if (paymentMethod && paymentMethod !== "ALL") {
    summaryConditions.push("UPPER(COALESCE(o.payment_method, '')) = ?");
    summaryParams.push(paymentMethod);
  }
  const summaryWhereSql = summaryConditions.length > 0 ? `WHERE ${summaryConditions.join(" AND ")}` : "";

  const summaryRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN ${payStatusExpr} IN ('AWAITING_ADMIN_CONFIRMATION', 'PENDING_VERIFICATION') THEN 1 ELSE 0 END) AS awaitingApprovalCount,
        SUM(CASE WHEN ${orderStatusExpr} = 'PENDING' AND ${payStatusExpr} <> 'PAID' AND ${paidExpr} > 0 AND ${paidExpr} < ${expectedExpr} THEN 1 ELSE 0 END) AS partialCount,
        SUM(CASE WHEN ${payStatusExpr} = 'PAID' AND ${paidExpr} > ${expectedExpr} THEN 1 ELSE 0 END) AS overpaidCount,
        SUM(CASE WHEN ${payStatusExpr} = 'REFUND_PENDING' OR (${orderStatusExpr} = 'CANCELED' AND ${paidExpr} > 0 AND ${payStatusExpr} <> 'REFUNDED') THEN 1 ELSE 0 END) AS refundPendingCount,
        SUM(CASE WHEN ${payStatusExpr} = 'REFUNDED' THEN 1 ELSE 0 END) AS refundedCount,
        SUM(CASE WHEN ${payStatusExpr} = 'PAID' THEN 1 ELSE 0 END) AS paidCount,
        SUM(CASE WHEN ${payStatusExpr} = 'REJECTED' THEN 1 ELSE 0 END) AS rejectedCount,
        SUM(CASE WHEN ${payStatusExpr} NOT IN ('AWAITING_ADMIN_CONFIRMATION', 'PENDING_VERIFICATION', 'PAID', 'REJECTED', 'REFUND_PENDING', 'REFUNDED') AND NOT (${orderStatusExpr} = 'PENDING' AND ${paidExpr} > 0) THEN 1 ELSE 0 END) AS otherCount,
        COALESCE(SUM(CASE WHEN ${payStatusExpr} = 'PAID' THEN ${expectedExpr} ELSE 0 END), 0) AS totalCollectedAmount,
        COALESCE(SUM(
          CASE
            WHEN ${payStatusExpr} = 'REFUND_PENDING' OR (${orderStatusExpr} = 'CANCELED' AND ${paidExpr} > 0 AND ${payStatusExpr} <> 'REFUNDED') THEN ${paidExpr}
            WHEN ${payStatusExpr} = 'PAID' AND ${paidExpr} > ${expectedExpr} THEN (${paidExpr} - ${expectedExpr})
            ELSE 0
          END
        ), 0) AS totalRefundDueAmount
      FROM orders o
      ${latestPaymentJoin}
      ${summaryWhereSql}
    `,
    ...summaryParams
  )) as Array<Record<string, any>>;

  const s = summaryRows[0] || {};
  const refundPendingCount = Number(s.refundPendingCount || 0);
  const overpaidCount = Number(s.overpaidCount || 0);
  const summary = {
    total: Number(s.total || 0),
    awaitingApprovalCount: Number(s.awaitingApprovalCount || 0),
    partialCount: Number(s.partialCount || 0),
    overpaidCount,
    refundPendingCount,
    refundQueueCount: refundPendingCount + overpaidCount,
    refundedCount: Number(s.refundedCount || 0),
    paidCount: Number(s.paidCount || 0),
    rejectedCount: Number(s.rejectedCount || 0),
    otherCount: Number(s.otherCount || 0),
    totalCollectedAmount: Math.round(Number(s.totalCollectedAmount || 0)),
    totalRefundDueAmount: Math.round(Number(s.totalRefundDueAmount || 0))
  };

  // Detailed page query conditions
  const whereConditions: string[] = [...summaryConditions];
  const whereParams: any[] = [...summaryParams];

  if (orderStatus && orderStatus !== "ALL") {
    whereConditions.push(`${orderStatusExpr} = ?`);
    whereParams.push(orderStatus);
  }

  if (paymentStatus && paymentStatus !== "ALL") {
    whereConditions.push(`${payStatusExpr} = ?`);
    whereParams.push(paymentStatus);
  }

  if (reconciliation === "AWAITING_APPROVAL" || reconciliation === "PENDING") {
    whereConditions.push(`${payStatusExpr} IN ('AWAITING_ADMIN_CONFIRMATION', 'PENDING_VERIFICATION')`);
  } else if (reconciliation === "PARTIAL") {
    whereConditions.push(`${orderStatusExpr} = 'PENDING' AND ${payStatusExpr} <> 'PAID' AND ${paidExpr} > 0 AND ${paidExpr} < ${expectedExpr}`);
  } else if (reconciliation === "REFUND_PENDING") {
    whereConditions.push(`(${payStatusExpr} = 'REFUND_PENDING' OR (${orderStatusExpr} = 'CANCELED' AND ${paidExpr} > 0 AND ${payStatusExpr} <> 'REFUNDED'))`);
  } else if (reconciliation === "OVERPAID") {
    whereConditions.push(`${payStatusExpr} = 'PAID' AND ${paidExpr} > ${expectedExpr}`);
  } else if (reconciliation === "REFUND_QUEUE") {
    whereConditions.push(`(${payStatusExpr} = 'REFUND_PENDING' OR (${orderStatusExpr} = 'CANCELED' AND ${paidExpr} > 0 AND ${payStatusExpr} <> 'REFUNDED') OR (${payStatusExpr} = 'PAID' AND ${paidExpr} > ${expectedExpr}))`);
  } else if (reconciliation === "REFUNDED") {
    whereConditions.push(`${payStatusExpr} = 'REFUNDED'`);
  } else if (reconciliation === "PAID") {
    whereConditions.push(`${payStatusExpr} = 'PAID'`);
  } else if (reconciliation === "REJECTED") {
    whereConditions.push(`${payStatusExpr} = 'REJECTED'`);
  } else if (reconciliation === "OTHER") {
    whereConditions.push(`${payStatusExpr} NOT IN ('AWAITING_ADMIN_CONFIRMATION', 'PENDING_VERIFICATION', 'PAID', 'REJECTED', 'REFUND_PENDING', 'REFUNDED') AND NOT (${orderStatusExpr} = 'PENDING' AND ${paidExpr} > 0)`);
  }

  if (rawSearch) {
    const cleanId = rawSearch.replace(/^#+/, "").trim();
    const likePattern = `%${rawSearch.toLowerCase()}%`;
    const idPattern = `%${cleanId.toLowerCase()}%`;
    whereConditions.push(
      `(CAST(o.id AS CHAR) LIKE ? OR LOWER(COALESCE(u.full_name, '')) LIKE ? OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(COALESCE(lp.transaction_code, '')) LIKE ?)`
    );
    whereParams.push(idPattern, likePattern, likePattern, likePattern);
  }

  const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

  const countRows = (await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS cnt FROM orders o ${latestPaymentJoin} ${whereSql}`,
    ...whereParams
  )) as Array<{ cnt: number | bigint }>;
  const total = Number(countRows[0]?.cnt || 0);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  const idRows = (await prisma.$queryRawUnsafe(
    `
      SELECT o.id
      FROM orders o
      ${latestPaymentJoin}
      ${whereSql}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT ${safeLimit} OFFSET ${offset}
    `,
    ...whereParams
  )) as Array<{ id: number }>;

  const pageIds = idRows.map((r) => Number(r.id));
  if (pageIds.length === 0) {
    return {
      orders: [],
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages
      },
      summary
    };
  }

  const hydrated = await prisma.order.findMany({
    where: { id: { in: pageIds } },
    include: {
      Shipment: {
        orderBy: { id: "desc" },
        take: 1
      },
      Payment: {
        orderBy: { id: "desc" },
        take: 1
      },
      OrderItem: {
        include: {
          ProductSku: true,
          OrderItemSerial: {
            select: { id: true, serial_number: true, status: true },
            orderBy: { id: "asc" }
          }
        }
      }
    }
  });

  const orderMap = new Map<number, any>(hydrated.map((o: any) => [Number(o.id), o]));
  const ordered = pageIds.map((id) => orderMap.get(id)).filter(Boolean);

  return {
    orders: ordered,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages
    },
    summary
  };
}

export async function updateOrderStatus(orderId: string | number, status: string) {
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);
  const nextStatus = String(status || "").trim().toUpperCase();
  return prisma.$transaction(async (tx: any) => {
    if (nextStatus === "CANCELED") {
      const lockedRows = (await tx.$queryRawUnsafe(
        `SELECT id, status, coupon_id FROM orders WHERE id = ? FOR UPDATE`,
        numericId
      )) as Array<{ id: number; status: string; coupon_id: number | null }>;
      const lockedOrder = lockedRows[0];
      if (lockedOrder && String(lockedOrder.status || "").toUpperCase() !== "CANCELED") {
        const orderItems = await tx.orderItem.findMany({
          where: { order_id: numericId },
          select: { product_variant_id: true, quantity: true }
        });
        for (const item of orderItems) {
          const variantId = item.product_variant_id;
          const quantity = Number(item.quantity || 0);
          if (variantId && quantity > 0) {
            await tx.productSku.update({
              where: { id: variantId },
              data: {
                stock: { increment: quantity }
              }
            });
          }
        }
        await tx.shipment.updateMany({
          where: { order_id: numericId },
          data: { status: "CANCELED" }
        });
        await tx.orderItemSerial.deleteMany({ where: { order_id: numericId } }).catch(() => {});
        await tx.orderItem.updateMany({ where: { order_id: numericId }, data: { serial_numbers: null } }).catch(() => {});
        if (lockedOrder.coupon_id) {
          const deletedUsage = await tx.couponUsage.deleteMany({ where: { order_id: numericId } });
          if (deletedUsage.count > 0) {
            await tx.$executeRawUnsafe(
              `UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE id = ?`,
              lockedOrder.coupon_id
            );
          }
        }
        await tx.payment.updateMany({
          where: {
            order_id: numericId,
            status: { in: ["PENDING_GATEWAY", "UNPAID", "AWAITING_ADMIN_CONFIRMATION", "FAILED"] }
          },
          data: { status: "CANCELED", updated_at: new Date() }
        }).catch(() => {});
      }
    }
    return tx.order.update({
      where: { id: numericId },
      data: { status: nextStatus, updated_at: new Date() }
    });
  });
}

export function completeDeliveredOrder(orderId: string | number, userId: string | number) {
  return prisma.order.updateMany({
    where: {
      id: typeof orderId === "string" ? parseInt(orderId, 10) : orderId,
      user_id: typeof userId === "string" ? parseInt(userId, 10) : userId,
      status: "DELIVERED"
    },
    data: {
      status: "COMPLETED",
      updated_at: new Date()
    }
  });
}

export async function markOrderPaidInTx(
  tx: any,
  orderId: string | number,
  options?: {
    transactionCode?: string | null;
    provider?: string | null;
    note?: string | null;
  }
) {
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);
  const updatedOrder = await tx.order.update({
    where: { id: numericId },
    data: {
      status: "PROCESSING",
      payment_status: "PAID",
      updated_at: new Date()
    }
  });

  const latestPayment = await tx.payment.findFirst({
    where: { order_id: numericId },
    orderBy: { id: "desc" }
  });

  const method = String(updatedOrder.payment_method || "VNPAY").trim().toUpperCase();
  const expectedAmount = Number(updatedOrder.final_amount ?? updatedOrder.total_amount ?? 0);
  const resolvedProvider = options?.provider || latestPayment?.provider || getPaymentProviderForMethod(method);
  const resolvedTxnCode =
    options?.transactionCode ||
    latestPayment?.transaction_code ||
    `${resolvedProvider}-${numericId}-${Date.now()}`;

  if (latestPayment) {
    const nextPaidAmount = Math.max(Number(latestPayment.paid_amount || 0), expectedAmount);
    await tx.payment.update({
      where: { id: latestPayment.id },
      data: {
        status: "PAID",
        paid_amount: nextPaidAmount,
        provider: resolvedProvider,
        transaction_code: resolvedTxnCode,
        note: options?.note ?? latestPayment.note ?? "Payment confirmed",
        updated_at: new Date()
      }
    });
  } else {
    await tx.payment.create({
      data: {
        order_id: numericId,
        user_id: updatedOrder.user_id || null,
        provider: resolvedProvider,
        payment_method: method,
        amount: expectedAmount,
        paid_amount: expectedAmount,
        status: "PAID",
        transaction_code: resolvedTxnCode,
        note: options?.note || "Payment confirmed",
        proof_image_url: updatedOrder.payment_proof || null,
        created_at: new Date(),
        updated_at: new Date()
      }
    });
  }

  return updatedOrder;
}

export async function markOrderPaid(
  orderId: string | number,
  options?: {
    transactionCode?: string | null;
    provider?: string | null;
    note?: string | null;
  }
) {
  return prisma.$transaction((tx: any) => markOrderPaidInTx(tx, orderId, options));
}

export async function markOrderPaymentFailedInTx(
  tx: any,
  orderId: string | number,
  options?: {
    transactionCode?: string | null;
    provider?: string | null;
    note?: string | null;
  }
) {
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);
  const order = await tx.order.findUnique({ where: { id: numericId } });
  if (!order) return null;

  const updatedOrder =
    String(order.payment_status || "").toUpperCase() !== "PAID"
      ? await tx.order.update({
          where: { id: numericId },
          data: {
            payment_status: "FAILED",
            updated_at: new Date()
          }
        })
      : order;

  const latestPayment = await tx.payment.findFirst({
    where: { order_id: numericId },
    orderBy: { id: "desc" }
  });

  const method = String(updatedOrder.payment_method || "VNPAY").trim().toUpperCase();
  const resolvedProvider = options?.provider || latestPayment?.provider || getPaymentProviderForMethod(method);

  if (latestPayment) {
    await tx.payment.update({
      where: { id: latestPayment.id },
      data: {
        status: "FAILED",
        provider: resolvedProvider,
        transaction_code: options?.transactionCode || latestPayment.transaction_code,
        note: options?.note || latestPayment.note || "Gateway payment failed",
        updated_at: new Date()
      }
    });
  } else {
    await tx.payment.create({
      data: {
        order_id: numericId,
        user_id: updatedOrder.user_id || null,
        provider: resolvedProvider,
        payment_method: method,
        amount: Number(updatedOrder.final_amount ?? updatedOrder.total_amount ?? 0),
        status: "FAILED",
        transaction_code: options?.transactionCode || null,
        note: options?.note || "Gateway payment failed",
        created_at: new Date(),
        updated_at: new Date()
      }
    });
  }

  return updatedOrder;
}

export async function markOrderPaymentFailed(
  orderId: string | number,
  options?: {
    transactionCode?: string | null;
    provider?: string | null;
    note?: string | null;
  }
) {
  return prisma.$transaction((tx: any) => markOrderPaymentFailedInTx(tx, orderId, options));
}

export async function markOrderPaymentCancelled(orderId: string | number, note?: string) {
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);
  return prisma.$transaction(async (tx: any) => {
    const updatedOrder = await tx.order.update({
      where: { id: numericId },
      data: {
        payment_status: "PAYMENT_CANCELLED",
        updated_at: new Date()
      }
    });

    const latestPayment = await tx.payment.findFirst({
      where: { order_id: numericId },
      orderBy: { id: "desc" }
    });

    if (latestPayment && String(latestPayment.status || "").toUpperCase() !== "PAID") {
      await tx.payment.update({
        where: { id: latestPayment.id },
        data: {
          status: "CANCELED",
          note: note || latestPayment.note || "Payment cancelled by user",
          updated_at: new Date()
        }
      });
    } else if (!latestPayment) {
      await createOrderPaymentRecord(tx, updatedOrder, {
        status: "CANCELED",
        note: note || "Payment cancelled by user"
      });
    }

    return updatedOrder;
  });
}

export async function saveOrderPaymentProof(orderId: string | number, paymentProofUrl: string) {
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);
  return prisma.$transaction(async (tx: any) => {
    const updatedOrder = await tx.order.update({
      where: { id: numericId },
      data: {
        payment_proof: paymentProofUrl,
        payment_status: "AWAITING_ADMIN_CONFIRMATION",
        updated_at: new Date()
      }
    });

    const latestPayment = await tx.payment.findFirst({
      where: { order_id: numericId },
      orderBy: { id: "desc" }
    });

    if (latestPayment) {
      await tx.payment.update({
        where: { id: latestPayment.id },
        data: {
          provider: latestPayment.provider || "VIETQR",
          proof_image_url: paymentProofUrl,
          status: "AWAITING_ADMIN_CONFIRMATION",
          updated_at: new Date()
        }
      });
    } else {
      await tx.payment.create({
        data: {
          order_id: numericId,
          user_id: updatedOrder.user_id || null,
          provider: "VIETQR",
          payment_method: String(updatedOrder.payment_method || "BANK_TRANSFER").toUpperCase(),
          amount: Number(updatedOrder.final_amount ?? updatedOrder.total_amount ?? 0),
          status: "AWAITING_ADMIN_CONFIRMATION",
          proof_image_url: paymentProofUrl,
          note: "Customer uploaded VietQR transfer receipt",
          created_at: new Date(),
          updated_at: new Date()
        }
      });
    }

    return updatedOrder;
  });
}

export async function updateOrderPaymentProofDecision(
  orderId: string | number,
  approved: boolean,
  options?: { reason?: string | null }
) {
  const numericId = typeof orderId === "string" ? parseInt(orderId, 10) : Number(orderId);

  if (approved) {
    return markOrderPaid(numericId, {
      transactionCode: `VIETQR-APPROVED-${numericId}-${Date.now()}`,
      provider: "VIETQR",
      note: "VietQR transfer receipt approved"
    });
  }

  return prisma.$transaction(async (tx: any) => {
    const updatedOrder = await tx.order.update({
      where: { id: numericId },
      data: {
        payment_status: "REJECTED",
        status: "PENDING",
        updated_at: new Date()
      }
    });

    const latestPayment = await tx.payment.findFirst({
      where: { order_id: numericId },
      orderBy: { id: "desc" }
    });

    if (latestPayment) {
      await tx.payment.update({
        where: { id: latestPayment.id },
        data: {
          status: "REJECTED",
          note: options?.reason || "Payment proof rejected",
          updated_at: new Date()
        }
      });
    } else {
      await tx.payment.create({
        data: {
          order_id: numericId,
          user_id: updatedOrder.user_id || null,
          provider: "VIETQR",
          payment_method: "BANK_TRANSFER",
          amount: Number(updatedOrder.final_amount ?? updatedOrder.total_amount ?? 0),
          status: "REJECTED",
          proof_image_url: updatedOrder.payment_proof || null,
          note: options?.reason || "Payment proof rejected",
          created_at: new Date(),
          updated_at: new Date()
        }
      });
    }

    return updatedOrder;
  });
}
