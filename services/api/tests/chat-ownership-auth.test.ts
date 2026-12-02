import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import request from "supertest";
import { io as ioClient, Socket as ClientSocket } from "socket.io-client";
import { createApp } from "../src/app";
import { closePool } from "../src/config/database";
import { prisma } from "../src/config/prisma";
import { signAccessToken } from "../src/services/token.service";
import { initSocketIO } from "../src/socket/socket.service";

const app = createApp();
let httpServer: http.Server;
let baseUrl = "";

interface TestActor {
  id: number;
  email: string;
  role: string;
  token: string;
}

const createdUserIds: number[] = [];
const createdSessionIds: string[] = [];

async function ensureRole(name: string): Promise<number> {
  const existing = await prisma.role.findFirst({ where: { name } });
  if (existing) return existing.id;
  const created = await prisma.role.create({ data: { name } });
  return created.id;
}

async function createTestUser(prefix: string, roleName: string): Promise<TestActor> {
  const roleId = await ensureRole(roleName);
  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const email = `${prefix}_${uniqueSuffix}@test.pcmall.local`;
  const user = await prisma.user.create({
    data: {
      email,
      password: "hashed_test_password",
      full_name: `Test ${prefix}`,
      role_id: roleId,
      status: "ACTIVE"
    }
  });
  createdUserIds.push(user.id);
  const token = signAccessToken({ userId: user.id, email, role: roleName });
  return { id: user.id, email, role: roleName, token };
}

function connectSocket(token?: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(baseUrl, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      auth: token ? { token } : {}
    });
    const timer = setTimeout(() => {
      client.disconnect();
      reject(new Error("Socket connect timeout"));
    }, 5000);
    client.on("connect", () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.on("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function attemptJoinChat(client: ClientSocket, sessionId: string, expectError: boolean): Promise<any> {
  return new Promise((resolve, reject) => {
    const onError = (payload: any) => {
      cleanup();
      if (expectError) {
        resolve(payload);
      } else {
        reject(new Error(`Unexpected socket:error: ${JSON.stringify(payload)}`));
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      if (expectError) {
        reject(new Error("Expected socket:error but none received"));
      } else {
        resolve({ joined: true });
      }
    }, 350);

    const cleanup = () => {
      clearTimeout(timer);
      client.off("socket:error", onError);
    };

    client.on("socket:error", onError);
    client.emit("join_chat", sessionId);
  });
}

describe("Chat Ownership & Cross-Access Authorization (REST + Socket.IO)", () => {
  let customerA: TestActor;
  let customerB: TestActor;
  let staff1: TestActor;
  let staff2: TestActor;
  let adminUser: TestActor;
  let sessionId = "";

  before(async () => {
    httpServer = http.createServer(app);
    initSocketIO(httpServer, "http://127.0.0.1");
    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => {
        const addr = httpServer.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    customerA = await createTestUser("custA", "CUSTOMER");
    customerB = await createTestUser("custB", "CUSTOMER");
    staff1 = await createTestUser("staff1", "SALES_STAFF");
    staff2 = await createTestUser("staff2", "SALES_STAFF");
    adminUser = await createTestUser("admin", "ADMIN");
  });

  after(async () => {
    for (const sid of createdSessionIds) {
      await prisma.chatSession.deleteMany({ where: { session_id: sid } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    await new Promise<void>((resolve) => {
      if (httpServer) {
        httpServer.close(() => resolve());
      } else {
        resolve();
      }
    });
    await prisma.$disconnect().catch(() => {});
    await closePool().catch(() => {});
  });

  it("1. Rejects unauthenticated REST and Socket.IO chat access", async () => {
    const createRes = await request(app).post("/api/chat/session").send({ initialMessage: "Xin chào" });
    assert.equal(createRes.status, 401);

    const readRes = await request(app).get("/api/chat/session/non-existent-id-12345");
    assert.equal(readRes.status, 401);

    const guestSocket = await connectSocket();
    try {
      const err = await attemptJoinChat(guestSocket, "12345678-1234-1234-1234-123456789012", true);
      assert.equal(err.code, "UNAUTHORIZED");
    } finally {
      guestSocket.disconnect();
    }
  });

  it("2. Customer A creates session; Customer B is blocked on REST and Socket.IO", async () => {
    const createRes = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({
        initialMessage: "Tư vấn build PC 20 triệu",
        source: "DIRECT"
      });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.success, true);
    sessionId = createRes.body.data.sessionId;
    createdSessionIds.push(sessionId);
    assert.equal(createRes.body.data.customerId, customerA.id);
    assert.equal(createRes.body.data.source, "DIRECT");

    // Customer A can read own session
    const readOwn = await request(app)
      .get(`/api/chat/session/${sessionId}`)
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(readOwn.status, 200);

    // Customer B cannot read, message, or handoff Customer A's session
    const readOther = await request(app)
      .get(`/api/chat/session/${sessionId}`)
      .set("Authorization", `Bearer ${customerB.token}`);
    assert.equal(readOther.status, 403);

    const msgOther = await request(app)
      .post(`/api/chat/session/${sessionId}/message`)
      .set("Authorization", `Bearer ${customerB.token}`)
      .send({ text: "Xem trộm tin nhắn" });
    assert.equal(msgOther.status, 403);

    const handoffOther = await request(app)
      .post(`/api/chat/session/${sessionId}/handoff`)
      .set("Authorization", `Bearer ${customerB.token}`)
      .send({ note: "Cướp phiên" });
    assert.equal(handoffOther.status, 403);

    // Socket.IO: Customer A allowed, Customer B forbidden
    const sockA = await connectSocket(customerA.token);
    const sockB = await connectSocket(customerB.token);
    try {
      const resA = await attemptJoinChat(sockA, sessionId, false);
      assert.equal(resA.joined, true);

      const errB = await attemptJoinChat(sockB, sessionId, true);
      assert.equal(errB.code, "FORBIDDEN");
    } finally {
      sockA.disconnect();
      sockB.disconnect();
    }
  });

  it("3. Queue returns minimal summary; unassigned staff cannot read/join until accepting", async () => {
    const queueRes = await request(app)
      .get("/api/chat/queue")
      .set("Authorization", `Bearer ${staff1.token}`);
    assert.equal(queueRes.status, 200);
    const item = queueRes.body.data.find((s: any) => s.sessionId === sessionId);
    assert.ok(item, "Session should appear in queue");
    assert.equal("messages" in item, false, "Queue item must not expose full message history");

    // Staff 1 cannot read detail or join room before accepting
    const preRead = await request(app)
      .get(`/api/chat/session/${sessionId}`)
      .set("Authorization", `Bearer ${staff1.token}`);
    assert.equal(preRead.status, 403);

    const sockStaff1 = await connectSocket(staff1.token);
    try {
      const errPre = await attemptJoinChat(sockStaff1, sessionId, true);
      assert.equal(errPre.code, "FORBIDDEN");
    } finally {
      sockStaff1.disconnect();
    }

    // Staff 1 accepts session
    const acceptRes = await request(app)
      .post(`/api/chat/session/${sessionId}/accept`)
      .set("Authorization", `Bearer ${staff1.token}`)
      .send({});
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.assignedStaffId, staff1.id);
    assert.ok(acceptRes.body.data.acceptedAt);

    // Staff 2 is blocked from accepting, reading, messaging, closing, and joining Socket.IO
    const acceptOther = await request(app)
      .post(`/api/chat/session/${sessionId}/accept`)
      .set("Authorization", `Bearer ${staff2.token}`)
      .send({});
    assert.equal(acceptOther.status, 409);

    const readStaff2 = await request(app)
      .get(`/api/chat/session/${sessionId}`)
      .set("Authorization", `Bearer ${staff2.token}`);
    assert.equal(readStaff2.status, 403);

    const msgStaff2 = await request(app)
      .post(`/api/chat/session/${sessionId}/message`)
      .set("Authorization", `Bearer ${staff2.token}`)
      .send({ sender: "staff", text: "Nhân viên khác chen vào" });
    assert.equal(msgStaff2.status, 403);

    const closeStaff2 = await request(app)
      .post(`/api/chat/session/${sessionId}/close`)
      .set("Authorization", `Bearer ${staff2.token}`);
    assert.equal(closeStaff2.status, 403);

    const sockStaff2 = await connectSocket(staff2.token);
    const sockStaff1After = await connectSocket(staff1.token);
    try {
      const errStaff2 = await attemptJoinChat(sockStaff2, sessionId, true);
      assert.equal(errStaff2.code, "FORBIDDEN");

      const okStaff1 = await attemptJoinChat(sockStaff1After, sessionId, false);
      assert.equal(okStaff1.joined, true);
    } finally {
      sockStaff2.disconnect();
      sockStaff1After.disconnect();
    }
  });

  it("4. Admin can inspect any session; Staff 1 idempotency & close work cleanly", async () => {
    const adminRead = await request(app)
      .get(`/api/chat/session/${sessionId}`)
      .set("Authorization", `Bearer ${adminUser.token}`);
    assert.equal(adminRead.status, 200);

    const sockAdmin = await connectSocket(adminUser.token);
    try {
      const okAdmin = await attemptJoinChat(sockAdmin, sessionId, false);
      assert.equal(okAdmin.joined, true);
    } finally {
      sockAdmin.disconnect();
    }

    const clientMessageId = `msg_${Date.now()}_01`;
    const firstSend = await request(app)
      .post(`/api/chat/session/${sessionId}/message`)
      .set("Authorization", `Bearer ${staff1.token}`)
      .send({ sender: "staff", text: "Chào bạn, mình hỗ trợ build PC nhé!", clientMessageId });
    assert.equal(firstSend.status, 201);
    assert.equal(firstSend.body.data.authorId, staff1.id);

    const retrySend = await request(app)
      .post(`/api/chat/session/${sessionId}/message`)
      .set("Authorization", `Bearer ${staff1.token}`)
      .send({ sender: "staff", text: "Chào bạn, mình hỗ trợ build PC nhé!", clientMessageId });
    assert.equal(retrySend.status, 200);
    assert.equal(retrySend.body.deduplicated, true);
    assert.equal(retrySend.body.data.id, firstSend.body.data.id);

    const closeRes = await request(app)
      .post(`/api/chat/session/${sessionId}/close`)
      .set("Authorization", `Bearer ${staff1.token}`);
    assert.equal(closeRes.status, 200);
    assert.ok(closeRes.body.data.closedAt);
  });
});
