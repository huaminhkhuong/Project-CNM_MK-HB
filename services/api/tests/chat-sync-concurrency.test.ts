import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import request from "supertest";
import { io as ioClient, Socket as ClientSocket } from "socket.io-client";
import { createApp } from "../src/app";
import { closePool, getDbPool } from "../src/config/database";
import { prisma } from "../src/config/prisma";
import { signAccessToken } from "../src/services/token.service";
import { initSocketIO } from "../src/socket/socket.service";
import adminService from "../src/modules/admin/admin.service";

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

function connectSocket(token: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(baseUrl, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      auth: { token }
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

describe("Chat API Concurrency, Idempotency, Catch-up & Transfer Eviction", () => {
  let customerA: TestActor;
  let staff1: TestActor;
  let staff2: TestActor;
  let adminUser: TestActor;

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

    customerA = await createTestUser("sync_custA", "CUSTOMER");
    staff1 = await createTestUser("sync_staff1", "SALES_STAFF");
    staff2 = await createTestUser("sync_staff2", "SALES_STAFF");
    adminUser = await createTestUser("sync_admin", "ADMIN");
  });

  after(async () => {
    for (const sid of createdSessionIds) {
      await prisma.chatSession.deleteMany({ where: { session_id: sid } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    await new Promise<void>((resolve) => {
      if (httpServer) httpServer.close(() => resolve());
      else resolve();
    });
    await prisma.$disconnect().catch(() => {});
    await closePool().catch(() => {});
  });

  it("1. Session creation idempotency + concurrent accept allows only 1 winner (409 for loser)", async () => {
    const clientRequestId = `req_${Date.now()}_01`;
    const first = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Mình cần tư vấn PC", clientRequestId });
    assert.equal(first.status, 201);
    const sid = first.body.data.sessionId;
    createdSessionIds.push(sid);

    const retry = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Mình cần tư vấn PC", clientRequestId });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.deduplicated, true);
    assert.equal(retry.body.data.sessionId, sid);

    // Owner can look up session by clientRequestId; another customer cannot
    const lookupOwner = await request(app)
      .get(`/api/chat/session/by-request/${encodeURIComponent(clientRequestId)}`)
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(lookupOwner.status, 200);
    assert.equal(lookupOwner.body.data.sessionId, sid);

    const customerB = await createTestUser("sync_custB_lookup", "CUSTOMER");
    const lookupOther = await request(app)
      .get(`/api/chat/session/by-request/${encodeURIComponent(clientRequestId)}`)
      .set("Authorization", `Bearer ${customerB.token}`);
    assert.equal(lookupOther.status, 404);

    // Concurrent accept race between staff1 and staff2
    const [res1, res2] = await Promise.all([
      request(app).post(`/api/chat/session/${sid}/accept`).set("Authorization", `Bearer ${staff1.token}`).send({}),
      request(app).post(`/api/chat/session/${sid}/accept`).set("Authorization", `Bearer ${staff2.token}`).send({})
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409], "Exactly one staff should win (200) and the other lose (409)");
  });

  it("2. Customer sessions list & cursor catch-up (afterId / beforeId) recover missed messages", async () => {
    const createRes = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Tin mở đầu" });
    assert.equal(createRes.status, 201);
    const sid = createRes.body.data.sessionId;
    createdSessionIds.push(sid);

    // Customer's session list includes this session
    const myRes = await request(app)
      .get("/api/chat/sessions/my")
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(myRes.status, 200);
    assert.ok(myRes.body.data.some((s: any) => s.sessionId === sid));

    // Send 3 messages
    const m1 = await request(app)
      .post(`/api/chat/session/${sid}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin 1" });
    const m2 = await request(app)
      .post(`/api/chat/session/${sid}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin 2" });
    const m3 = await request(app)
      .post(`/api/chat/session/${sid}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin 3" });
    assert.equal(m1.status, 201);
    assert.equal(m2.status, 201);
    assert.equal(m3.status, 201);

    // Catch-up after m1.id should return m2 and m3 in ascending order
    const catchUp = await request(app)
      .get(`/api/chat/session/${sid}/messages?afterId=${m1.body.data.id}&limit=10`)
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(catchUp.status, 200);
    const texts = catchUp.body.data.messages.map((m: any) => m.text);
    assert.deepEqual(texts, ["Tin 2", "Tin 3"]);

    // Backward pagination with limit=2
    const page1 = await request(app)
      .get(`/api/chat/session/${sid}/messages?limit=2`)
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.hasMore, true);
    assert.equal(page1.body.data.messages.length, 2);
  });

  it("3. Admin transfer records audit log and evicts previous staff socket from chat room", async () => {
    const createRes = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Cần chuyển giao" });
    assert.equal(createRes.status, 201);
    const sid = createRes.body.data.sessionId;
    createdSessionIds.push(sid);

    const acceptRes = await request(app)
      .post(`/api/chat/session/${sid}/accept`)
      .set("Authorization", `Bearer ${staff1.token}`)
      .send({});
    assert.equal(acceptRes.status, 200);

    const sockStaff1 = await connectSocket(staff1.token);
    const sockStaff2 = await connectSocket(staff2.token);
    try {
      // Staff 1 joins room
      await new Promise<void>((resolve) => {
        sockStaff1.emit("join_chat", sid);
        setTimeout(resolve, 150);
      });

      const revokedPromise = new Promise<any>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Expected chat:access_revoked")), 2000);
        sockStaff1.once("chat:access_revoked", (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });

      // Non-admin staff cannot transfer
      const forbiddenTransfer = await request(app)
        .post(`/api/chat/session/${sid}/transfer`)
        .set("Authorization", `Bearer ${staff1.token}`)
        .send({ targetStaffId: staff2.id });
      assert.equal(forbiddenTransfer.status, 403);

      // Admin transfers from staff1 -> staff2
      const transferRes = await request(app)
        .post(`/api/chat/session/${sid}/transfer`)
        .set("Authorization", `Bearer ${adminUser.token}`)
        .send({ targetStaffId: staff2.id, reason: "Nhân viên 1 bận họp" });
      assert.equal(transferRes.status, 200);
      assert.equal(transferRes.body.data.assignedStaffId, staff2.id);
      assert.equal(transferRes.body.transfer.fromStaffId, staff1.id);
      assert.equal(transferRes.body.transfer.toStaffId, staff2.id);

      const revokedPayload = await revokedPromise;
      assert.equal(revokedPayload.sessionId, sid);

      // Staff 2 joins room and sends a message; Staff 1 must NOT receive chat:new_message
      await new Promise<void>((resolve) => {
        sockStaff2.emit("join_chat", sid);
        setTimeout(resolve, 150);
      });

      let staff1Received = false;
      sockStaff1.on("chat:new_message", () => {
        staff1Received = true;
      });
      const staff2ReceivedPromise = new Promise<any>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Expected staff2 to receive chat:new_message")), 2000);
        sockStaff2.once("chat:new_message", (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
      });

      const msgRes = await request(app)
        .post(`/api/chat/session/${sid}/message`)
        .set("Authorization", `Bearer ${staff2.token}`)
        .send({ sender: "staff", text: "Mình tiếp quản hỗ trợ bạn nhé!" });
      assert.equal(msgRes.status, 201);

      const receivedMsg = await staff2ReceivedPromise;
      assert.equal(receivedMsg.text, "Mình tiếp quản hỗ trợ bạn nhé!");
      await new Promise((r) => setTimeout(r, 150));
      assert.equal(staff1Received, false, "Evicted staff1 must not receive new messages after transfer");

      // Staff 1 is also blocked on REST
      const staff1Read = await request(app)
        .get(`/api/chat/session/${sid}`)
        .set("Authorization", `Bearer ${staff1.token}`);
      assert.equal(staff1Read.status, 403);
    } finally {
      sockStaff1.disconnect();
      sockStaff2.disconnect();
    }
  });

  it("4. Locking a connected staff account revokes active Socket.IO connection; closing twice creates only 1 system message", async () => {
    const lockableStaff = await createTestUser("sync_lock_staff", "SALES_STAFF");
    const createRes = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Kiểm tra khóa tài khoản" });
    assert.equal(createRes.status, 201);
    const sid = createRes.body.data.sessionId;
    createdSessionIds.push(sid);

    const acceptRes = await request(app)
      .post(`/api/chat/session/${sid}/accept`)
      .set("Authorization", `Bearer ${lockableStaff.token}`)
      .send({});
    assert.equal(acceptRes.status, 200);

    const sockStaff = await connectSocket(lockableStaff.token);
    try {
      await new Promise<void>((resolve) => {
        sockStaff.emit("join_chat", sid);
        setTimeout(resolve, 150);
      });

      const revokedPromise = new Promise<any>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Expected chat:access_revoked on lock")), 2000);
        sockStaff.once("chat:access_revoked", (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });

      // Admin locks staff account
      await adminService.changeUserStatus(lockableStaff.id, "LOCKED", adminUser.id);

      const revoked = await revokedPromise;
      assert.ok(revoked.reason);

      let receivedAfterLock = false;
      sockStaff.on("chat:new_message", () => {
        receivedAfterLock = true;
      });

      // Customer sends a new message -> locked staff must NOT receive it
      const msgRes = await request(app)
        .post(`/api/chat/session/${sid}/message`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ text: "Tin nhắn sau khi nhân viên bị khóa" });
      assert.equal(msgRes.status, 201);

      await new Promise((r) => setTimeout(r, 200));
      assert.equal(receivedAfterLock, false, "Locked staff socket must not receive messages");

      // Idempotent closeSession: calling close twice creates only 1 closing system message
      const close1 = await request(app)
        .post(`/api/chat/session/${sid}/close`)
        .set("Authorization", `Bearer ${adminUser.token}`);
      assert.equal(close1.status, 200);

      const close2 = await request(app)
        .post(`/api/chat/session/${sid}/close`)
        .set("Authorization", `Bearer ${adminUser.token}`);
      assert.equal(close2.status, 200);

      const closingMessages = (close2.body.data.messages || []).filter(
        (m: any) => m.sender === "system" && String(m.text).includes("Phiên tư vấn đã kết thúc")
      );
      assert.equal(closingMessages.length, 1, "Closing a session twice must produce only 1 closing message");
    } finally {
      sockStaff.disconnect();
    }
  });

  it("5. Enforces DIRECT vs AI_HANDOFF sharing rules, excludes account PC build, preserves unanswered questions, and emits chat:joined", async () => {
    // Seed an active PC build on customerA's account to verify it is NOT leaked into handoff briefing/metadata
    const secretBuild = await prisma.pcBuild.create({
      data: {
        user_id: customerA.id,
        name: "SECRET_ACCOUNT_BUILD_DO_NOT_LEAK",
        total_price: 55000000
      }
    });

    try {
      // a) DIRECT with aiHistory or shareAiContext=true -> 400 rejected
      const directRejected = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          initialMessage: "Mình hỏi trực tiếp",
          source: "DIRECT",
          shareAiContext: true,
          aiHistory: [{ role: "user", content: "Ngữ cảnh AI" }]
        });
      assert.equal(directRejected.status, 400);

      // Clean DIRECT -> 201 without AI briefing
      const directRes = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ initialMessage: "Mình hỏi trực tiếp", source: "DIRECT" });
      assert.equal(directRes.status, 201);
      createdSessionIds.push(directRes.body.data.sessionId);
      assert.equal(directRes.body.data.source, "DIRECT");
      assert.equal(
        (directRes.body.data.messages || []).some((m: any) => m.buildData?.isHandoffSummary === true),
        false
      );

      // b) AI_HANDOFF without shareAiContext=true -> 201, no AI briefing even if aiHistory passed
      const handoffNoShare = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          initialMessage: "Mình từ AI qua nhưng không chia sẻ",
          source: "AI_HANDOFF",
          shareAiContext: false,
          aiHistory: [{ role: "user", content: "Không được gửi nội dung này" }]
        });
      assert.equal(handoffNoShare.status, 201);
      createdSessionIds.push(handoffNoShare.body.data.sessionId);
      assert.equal(handoffNoShare.body.data.source, "AI_HANDOFF");
      assert.equal(
        (handoffNoShare.body.data.messages || []).some((m: any) => m.buildData?.isHandoffSummary === true),
        false
      );

      // c) AI_HANDOFF with shareAiContext=true, 1 complete Q&A + 1 unanswered question -> preserves both, no account build leak
      const handoffShared = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          initialMessage: "Tư vấn tiếp giúp mình",
          source: "AI_HANDOFF",
          shareAiContext: true,
          aiHistory: [
            { role: "user", content: "Build PC 25tr chơi game" },
            { role: "assistant", content: "Bạn có thể chọn i5-13400F + RTX 4060." },
            { role: "user", content: "Nguồn 650W có đủ gánh không?" }
          ]
        });
      assert.equal(handoffShared.status, 201);
      const sharedSid = handoffShared.body.data.sessionId;
      createdSessionIds.push(sharedSid);
      assert.equal(handoffShared.body.data.source, "AI_HANDOFF");

      const summaryMsg = (handoffShared.body.data.messages || []).find(
        (m: any) => m.buildData?.isHandoffSummary === true
      );
      assert.ok(summaryMsg, "Expected AI handoff briefing message");
      assert.ok(summaryMsg.text.includes("Build PC 25tr chơi game"));
      assert.ok(summaryMsg.text.includes("Nguồn 650W có đủ gánh không?"));
      assert.ok(summaryMsg.text.includes("AI chưa trả lời"));
      assert.equal(summaryMsg.text.includes("SECRET_ACCOUNT_BUILD_DO_NOT_LEAK"), false);
      assert.equal(JSON.stringify(summaryMsg.buildData || {}).includes("SECRET_ACCOUNT_BUILD_DO_NOT_LEAK"), false);
      assert.equal(summaryMsg.buildData?.hasActiveBuild, false);

      // d) Legacy /handoff without shareAiContext (even with aiHistory) -> defaults to NO sharing
      const msgCountBeforeLegacy = (
        await prisma.chatMessage.count({ where: { session: { session_id: directRes.body.data.sessionId } } })
      );
      const legacyHandoffNoShare = await request(app)
        .post(`/api/chat/session/${directRes.body.data.sessionId}/handoff`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          note: "Chuyển sang nhân viên không kèm AI",
          aiHistory: [{ role: "user", content: "Phải bị bỏ qua" }]
        });
      assert.equal(legacyHandoffNoShare.status, 200);
      assert.equal(
        (legacyHandoffNoShare.body.data.messages || []).some((m: any) => m.buildData?.isHandoffSummary === true),
        false
      );

      // d2) Reject clientBuild & criteria with 400 on both createSession and /handoff without DB mutation
      const rejectedCreateBuild = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          initialMessage: "Thử gửi clientBuild",
          source: "AI_HANDOFF",
          shareAiContext: true,
          clientBuild: { name: "Test Build" }
        });
      assert.equal(rejectedCreateBuild.status, 400);

      const rejectedCreateCriteria = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          initialMessage: "Thử gửi criteria",
          source: "AI_HANDOFF",
          shareAiContext: true,
          criteria: { budget: 20000000 }
        });
      assert.equal(rejectedCreateCriteria.status, 400);

      const countBeforeRejectedHandoff = await prisma.chatMessage.count({
        where: { session: { session_id: directRes.body.data.sessionId } }
      });
      const rejectedHandoffBuild = await request(app)
        .post(`/api/chat/session/${directRes.body.data.sessionId}/handoff`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ shareAiContext: true, clientBuild: { name: "Test Build" } });
      assert.equal(rejectedHandoffBuild.status, 400);

      const rejectedHandoffCriteria = await request(app)
        .post(`/api/chat/session/${directRes.body.data.sessionId}/handoff`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ shareAiContext: true, criteria: { budget: 20000000 } });
      assert.equal(rejectedHandoffCriteria.status, 400);

      const countAfterRejectedHandoff = await prisma.chatMessage.count({
        where: { session: { session_id: directRes.body.data.sessionId } }
      });
      assert.equal(countAfterRejectedHandoff, countBeforeRejectedHandoff);
      assert.ok(countBeforeRejectedHandoff > msgCountBeforeLegacy);

      // e) Legacy /handoff WITH shareAiContext=true -> attaches briefing without account build
      const legacyHandoffShare = await request(app)
        .post(`/api/chat/session/${directRes.body.data.sessionId}/handoff`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({
          shareAiContext: true,
          aiHistory: [{ role: "user", content: "Câu hỏi chưa có AI đáp" }]
        });
      assert.equal(legacyHandoffShare.status, 200);
      const legacySummary = (legacyHandoffShare.body.data.messages || []).find(
        (m: any) => m.buildData?.isHandoffSummary === true
      );
      assert.ok(legacySummary);
      assert.ok(legacySummary.text.includes("Câu hỏi chưa có AI đáp"));
      assert.ok(legacySummary.text.includes("AI chưa trả lời"));
      assert.equal(JSON.stringify(legacySummary.buildData || {}).includes("SECRET_ACCOUNT_BUILD_DO_NOT_LEAK"), false);

      // f) Socket.IO chat:joined ack
      const sockCust = await connectSocket(customerA.token);
      try {
        const joinedAck = await new Promise<any>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Expected chat:joined ack")), 2000);
          sockCust.once("chat:joined", (payload) => {
            clearTimeout(timer);
            resolve(payload);
          });
          sockCust.emit("join_chat", sharedSid);
        });
        assert.equal(joinedAck.sessionId, sharedSid);
      } finally {
        sockCust.disconnect();
      }
    } finally {
      await prisma.pcBuild.deleteMany({ where: { id: secretBuild.id } }).catch(() => {});
    }
  });

  it("6. Serializes concurrent sendMessage, closeSession, and handoffToHuman via FOR UPDATE and allows retry of saved message after close", async () => {
    // a) Close wins before sendMessage -> final status closed, closed_at set, sendMessage rejected 400
    const s1 = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Test close wins" });
    assert.equal(s1.status, 201);
    const sid1 = s1.body.data.sessionId;
    createdSessionIds.push(sid1);
    await request(app).post(`/api/chat/session/${sid1}/accept`).set("Authorization", `Bearer ${staff1.token}`).send({});

    const closeR1 = await request(app).post(`/api/chat/session/${sid1}/close`).set("Authorization", `Bearer ${staff1.token}`);
    assert.equal(closeR1.status, 200);
    const sendR1 = await request(app)
      .post(`/api/chat/session/${sid1}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin đến sau khi đóng", clientMessageId: `msg_lose_${Date.now()}` });
    assert.equal(sendR1.status, 400);
    const db1 = await prisma.chatSession.findUnique({ where: { session_id: sid1 } });
    assert.equal(db1?.status, "closed");
    assert.ok(db1?.closed_at);

    // b) sendMessage wins before closeSession -> message saved once, final status closed
    const s2 = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Test send wins" });
    assert.equal(s2.status, 201);
    const sid2 = s2.body.data.sessionId;
    createdSessionIds.push(sid2);
    await request(app).post(`/api/chat/session/${sid2}/accept`).set("Authorization", `Bearer ${staff1.token}`).send({});

    const winClientMsgId = `msg_win_${Date.now()}`;
    const sendR2 = await request(app)
      .post(`/api/chat/session/${sid2}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin đến trước khi đóng", clientMessageId: winClientMsgId });
    assert.equal(sendR2.status, 201);
    const closeR2 = await request(app).post(`/api/chat/session/${sid2}/close`).set("Authorization", `Bearer ${staff1.token}`);
    assert.equal(closeR2.status, 200);
    const db2 = await prisma.chatSession.findUnique({ where: { session_id: sid2 } });
    assert.equal(db2?.status, "closed");
    assert.ok(db2?.closed_at);

    // c) Resending already-saved clientMessageId after close returns 200 deduplicated:true; new ID returns 400
    const retrySaved = await request(app)
      .post(`/api/chat/session/${sid2}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin đến trước khi đóng", clientMessageId: winClientMsgId });
    assert.equal(retrySaved.status, 200);
    assert.equal(retrySaved.body.deduplicated, true);
    assert.equal(retrySaved.body.data.id, sendR2.body.data.id);

    const savedRowsCount = await prisma.chatMessage.count({
      where: { session: { session_id: sid2 }, client_message_id: winClientMsgId }
    });
    assert.equal(savedRowsCount, 1);

    const newMsgAfterClose = await request(app)
      .post(`/api/chat/session/${sid2}/message`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ text: "Tin mới sau khi đóng", clientMessageId: `msg_new_after_close_${Date.now()}` });
    assert.equal(newMsgAfterClose.status, 400);

    // d) /handoff after closeSession -> returns 400 and writes no messages
    const s3 = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Test handoff vs close" });
    assert.equal(s3.status, 201);
    const sid3 = s3.body.data.sessionId;
    createdSessionIds.push(sid3);

    const closeR3 = await request(app)
      .post(`/api/chat/session/${sid3}/close`)
      .set("Authorization", `Bearer ${adminUser.token}`);
    assert.equal(closeR3.status, 200);

    const handoffR3 = await request(app)
      .post(`/api/chat/session/${sid3}/handoff`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ note: "Bàn giao trễ" });
    assert.equal(handoffR3.status, 400);
    const db3 = await prisma.chatSession.findUnique({ where: { session_id: sid3 } });
    assert.equal(db3?.status, "closed");
    const handoffMsgsAfterClose = await prisma.chatMessage.count({
      where: { session: { session_id: sid3 }, text: "Bàn giao trễ" }
    });
    assert.equal(handoffMsgsAfterClose, 0);

    // e) True parallel race: sendMessage + closeSession + handoff -> final status is ALWAYS closed with closed_at set
    const s4 = await request(app)
      .post("/api/chat/session")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ initialMessage: "Test parallel race" });
    assert.equal(s4.status, 201);
    const sid4 = s4.body.data.sessionId;
    createdSessionIds.push(sid4);
    await request(app).post(`/api/chat/session/${sid4}/accept`).set("Authorization", `Bearer ${staff1.token}`).send({});

    const [raceSend, raceClose, raceHandoff] = await Promise.all([
      request(app)
        .post(`/api/chat/session/${sid4}/message`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ text: "Tin song song", clientMessageId: `msg_race_${Date.now()}` }),
      request(app).post(`/api/chat/session/${sid4}/close`).set("Authorization", `Bearer ${staff1.token}`),
      request(app)
        .post(`/api/chat/session/${sid4}/handoff`)
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ note: "Handoff song song" })
    ]);
    assert.equal(raceClose.status, 200);
    assert.ok([201, 400].includes(raceSend.status));
    assert.ok([200, 400].includes(raceHandoff.status));
    const db4 = await prisma.chatSession.findUnique({ where: { session_id: sid4 } });
    assert.equal(db4?.status, "closed");
    assert.ok(db4?.closed_at);
  });

  it("7. Serializes concurrent Admin transferSession and closeSession in both orders (3x each) plus sequential post-close transfer", async () => {
    const pool = getDbPool();

    async function setupAcceptedSession(label: string) {
      const createRes = await request(app)
        .post("/api/chat/session")
        .set("Authorization", `Bearer ${customerA.token}`)
        .send({ initialMessage: label });
      assert.equal(createRes.status, 201);
      const sid = createRes.body.data.sessionId;
      createdSessionIds.push(sid);

      const acceptRes = await request(app)
        .post(`/api/chat/session/${sid}/accept`)
        .set("Authorization", `Bearer ${staff1.token}`)
        .send({});
      assert.equal(acceptRes.status, 200);

      const row = await prisma.chatSession.findUnique({ where: { session_id: sid } });
      assert.ok(row?.id);
      return { sid, numericId: row.id };
    }

    async function runWithNumericRowLock(numericId: number, fn: () => Promise<void>) {
      const conn = await pool.getConnection();
      let settled = false;
      try {
        await conn.beginTransaction();
        await conn.query("SELECT id FROM chat_sessions WHERE id = ? FOR UPDATE", [numericId]);
        await fn();
        await conn.commit();
        settled = true;
      } finally {
        if (!settled) {
          await conn.rollback().catch(() => {});
        }
        conn.release();
      }
    }

    // Warm up adminUser in auth cache so both requests reach FOR UPDATE at predictable order
    await request(app).get("/api/chat/queue").set("Authorization", `Bearer ${adminUser.token}`);

    // Ca A: Đóng phiên thắng (lặp 3 lần)
    for (let i = 0; i < 3; i += 1) {
      const { sid, numericId } = await setupAcceptedSession(`Ca A close wins #${i + 1}`);
      let closePromise: Promise<request.Response>;
      let transferPromise: Promise<request.Response>;

      await runWithNumericRowLock(numericId, async () => {
        closePromise = request(app)
          .post(`/api/chat/session/${sid}/close`)
          .set("Authorization", `Bearer ${adminUser.token}`)
          .then((r) => r);
        await new Promise((r) => setTimeout(r, 120));
        transferPromise = request(app)
          .post(`/api/chat/session/${sid}/transfer`)
          .set("Authorization", `Bearer ${adminUser.token}`)
          .send({ targetStaffId: staff2.id, reason: `Transfer after close #${i + 1}` })
          .then((r) => r);
        await new Promise((r) => setTimeout(r, 80));
      });

      const [closeRes, transferRes] = await Promise.all([closePromise!, transferPromise!]);
      assert.equal(closeRes.status, 200, `Ca A #${i + 1}: /close must return 200`);
      assert.equal(transferRes.status, 400, `Ca A #${i + 1}: /transfer must return 400`);

      const dbSession = await prisma.chatSession.findUnique({ where: { id: numericId } });
      assert.equal(dbSession?.status, "closed");
      assert.ok(dbSession?.closed_at);
      assert.equal(dbSession?.assigned_staff_id, staff1.id);

      const transferCount = await prisma.chatSessionTransfer.count({ where: { session_id: numericId } });
      assert.equal(transferCount, 0);

      const messages = await prisma.chatMessage.findMany({ where: { session_id: numericId } });
      const transferSysMsgs = messages.filter(
        (m) => m.sender === "system" && String(m.text).includes("chuyển giao phiên tư vấn")
      );
      const closeSysMsgs = messages.filter(
        (m) => m.sender === "system" && String(m.text).includes("Phiên tư vấn đã kết thúc")
      );
      assert.equal(transferSysMsgs.length, 0);
      assert.equal(closeSysMsgs.length, 1);
    }

    // Ca B: Chuyển giao thắng (lặp 3 lần)
    for (let i = 0; i < 3; i += 1) {
      const { sid, numericId } = await setupAcceptedSession(`Ca B transfer wins #${i + 1}`);
      let transferPromise: Promise<request.Response>;
      let closePromise: Promise<request.Response>;

      await runWithNumericRowLock(numericId, async () => {
        transferPromise = request(app)
          .post(`/api/chat/session/${sid}/transfer`)
          .set("Authorization", `Bearer ${adminUser.token}`)
          .send({ targetStaffId: staff2.id, reason: `Transfer before close #${i + 1}` })
          .then((r) => r);
        await new Promise((r) => setTimeout(r, 120));
        closePromise = request(app)
          .post(`/api/chat/session/${sid}/close`)
          .set("Authorization", `Bearer ${adminUser.token}`)
          .then((r) => r);
        await new Promise((r) => setTimeout(r, 80));
      });

      const [transferRes, closeRes] = await Promise.all([transferPromise!, closePromise!]);
      assert.equal(transferRes.status, 200, `Ca B #${i + 1}: /transfer must return 200`);
      assert.equal(closeRes.status, 200, `Ca B #${i + 1}: /close must return 200`);

      const dbSession = await prisma.chatSession.findUnique({ where: { id: numericId } });
      assert.equal(dbSession?.assigned_staff_id, staff2.id);
      assert.equal(dbSession?.status, "closed");
      assert.ok(dbSession?.closed_at);

      const transferCount = await prisma.chatSessionTransfer.count({ where: { session_id: numericId } });
      assert.equal(transferCount, 1);
    }

    // Sequential check: calling /transfer after session is closed returns 400 and records 0 transfers
    const { sid: seqSid, numericId: seqNumericId } = await setupAcceptedSession("Sequential post-close transfer");
    const seqClose = await request(app)
      .post(`/api/chat/session/${seqSid}/close`)
      .set("Authorization", `Bearer ${adminUser.token}`);
    assert.equal(seqClose.status, 200);

    const seqTransfer = await request(app)
      .post(`/api/chat/session/${seqSid}/transfer`)
      .set("Authorization", `Bearer ${adminUser.token}`)
      .send({ targetStaffId: staff2.id, reason: "Sequential post-close" });
    assert.equal(seqTransfer.status, 400);
    const seqTransferCount = await prisma.chatSessionTransfer.count({ where: { session_id: seqNumericId } });
    assert.equal(seqTransferCount, 0);
  });
});
