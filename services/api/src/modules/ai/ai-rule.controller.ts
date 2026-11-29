import { sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import { aiRuleService } from "./ai-rule.service";
const { aiQueryCache } = require("./ai-cache.service");
const { recordAuditLog } = require("../../services/audit-log.service");

function invalidateAiCache() {
  try {
    if (aiQueryCache && typeof aiQueryCache.clear === "function") {
      aiQueryCache.clear();
    }
  } catch (_err) {
    // non-fatal
  }
}

async function logAiConfigAudit(req: any, action: string, entityId: any, description: string, metadata: any = null) {
  await recordAuditLog({
    actorUserId: req.user?.userId || req.user?.id || null,
    actorRole: req.user?.role || "ADMIN",
    action,
    entityType: "AI_CONFIG",
    entityId,
    description,
    metadata
  });
}

function ensureAdminUser(req, res) {
  const role = String(req.user?.role || "").trim().toUpperCase();
  if (role !== "ADMIN") {
    res.status(403).json({
      success: false,
      message: "Truy cập bị từ chối: Chỉ có Quản trị viên (Admin) mới có quyền truy cập và thao tác cấu hình AI."
    });
    return false;
  }
  return true;
}

const getRules = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const rules = aiRuleService.getAllRules(req.query || {});
  return sendSuccess(res, "Danh sách quy tắc lọc AI retrieved successfully", {
    rules,
    total: rules.length
  });
});

const getRule = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const rule = aiRuleService.getRuleById(req.params.id);
  if (!rule) {
    return res.status(404).json({ success: false, message: "Quy tắc không tồn tại" });
  }
  return sendSuccess(res, "Chi tiết quy tắc retrieved successfully", rule);
});

const createRule = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const newRule = aiRuleService.createRule(req.body || {});
  invalidateAiCache();
  await logAiConfigAudit(req, "AI_RULE_CREATED", newRule?.id, `Created AI rule ${newRule?.name || newRule?.id}`);
  return sendSuccess(res, "Tạo quy tắc lọc AI thành công", newRule, 201);
});

const updateRule = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const updated = aiRuleService.updateRule(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ success: false, message: "Quy tắc không tồn tại" });
  }
  invalidateAiCache();
  await logAiConfigAudit(req, "AI_RULE_UPDATED", req.params.id, `Updated AI rule ${updated?.name || req.params.id}`);
  return sendSuccess(res, "Cập nhật quy tắc lọc AI thành công", updated);
});

const deleteRule = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const success = aiRuleService.deleteRule(req.params.id);
  if (!success) {
    return res.status(404).json({ success: false, message: "Quy tắc không tồn tại" });
  }
  invalidateAiCache();
  await logAiConfigAudit(req, "AI_RULE_DELETED", req.params.id, `Deleted AI rule ${req.params.id}`);
  return sendSuccess(res, "Xóa quy tắc lọc AI thành công");
});

const toggleRule = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const rule = aiRuleService.toggleRule(req.params.id);
  if (!rule) {
    return res.status(404).json({ success: false, message: "Quy tắc không tồn tại" });
  }
  invalidateAiCache();
  await logAiConfigAudit(req, "AI_RULE_TOGGLED", req.params.id, `Toggled AI rule ${req.params.id} -> active=${rule.isActive}`);
  return sendSuccess(res, `Đã ${rule.isActive ? "kích hoạt" : "vô hiệu hóa"} quy tắc thành công`, rule);
});

const getPrompts = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const prompts = aiRuleService.getPrompts();
  return sendSuccess(res, "Danh sách cấu hình prompt retrieved successfully", prompts);
});

const updatePrompt = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const updated = aiRuleService.updatePrompt(req.params.scope, req.body || {});
  invalidateAiCache();
  await logAiConfigAudit(req, "AI_PROMPT_UPDATED", req.params.scope, `Updated AI system prompt for scope ${req.params.scope}`);
  return sendSuccess(res, "Cập nhật cấu hình prompt thành công", updated);
});

const testFilter = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const { scope = "GENERAL_CHAT", text = "", budget = 0 } = req.body || {};
  const result = aiRuleService.evaluateInput(scope, text, { budget: Number(budget) });
  return sendSuccess(res, "Đánh giá thử nghiệm bộ lọc hoàn tất", result);
});

const getSystemConfig = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const config = aiRuleService.getSystemConfig();
  const estimation = aiRuleService.getTokenEstimation();
  return sendSuccess(res, "Cấu hình hệ thống AI retrieved successfully", { config, estimation });
});

const updateSystemConfig = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const updated = aiRuleService.updateSystemConfig(req.body || {});
  invalidateAiCache();
  await logAiConfigAudit(req, "AI_SYSTEM_CONFIG_UPDATED", "llm-system-config", `Updated AI provider/model config (provider=${updated?.provider || "default"})`);
  const estimation = aiRuleService.getTokenEstimation();
  return sendSuccess(res, "Cập nhật cấu hình hệ thống AI thành công", { config: updated, estimation });
});

const testLlmConnection = asyncHandler(async (req, res) => {
  if (!ensureAdminUser(req, res)) return;
  const { unifiedLlmService } = require("./unified-llm.service");
  const { provider, model, apiKey } = req.body || {};
  const result = await unifiedLlmService.testConnection({ provider, model, apiKey });
  return sendSuccess(
    res,
    result.ok ? "Kết nối tới nhà cung cấp AI thành công" : "Kiểm tra kết nối AI không thành công",
    result
  );
});

export {
  getRules,
  getRule,
  createRule,
  updateRule,
  deleteRule,
  toggleRule,
  getPrompts,
  updatePrompt,
  testFilter,
  getSystemConfig,
  updateSystemConfig,
  testLlmConnection
};

export default {
  getRules,
  getRule,
  createRule,
  updateRule,
  deleteRule,
  toggleRule,
  getPrompts,
  updatePrompt,
  testFilter,
  getSystemConfig,
  updateSystemConfig,
  testLlmConnection
};
