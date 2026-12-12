/**
 * 🌐 RAG CLIENT SERVICE (GATEWAY ADAPTER)
 * ==============================================================================
 * Cầu nối giữa Express Backend và Python AI Microservice (ChromaDB + Hybrid RRF).
 * Tuân thủ nguyên lý Fault-Tolerance:
 * - Nếu AI Microservice hoạt động: Tận dụng 100% sức mạnh Hybrid RAG (Dense + BM25 + Rules).
 * - Nếu AI Microservice bận hoặc khởi động lại: Tự động fallback về Local Heuristic DB.
 * ==============================================================================
 */

class RagClientService {
  private readonly baseUrl: string;
  private consecutiveFailures = 0;
  private circuitOpenUntil = 0;
  private readonly failureThreshold = 3;
  private readonly circuitCooldownMs = 30_000;

  constructor() {
    this.baseUrl = process.env.AI_SERVICE_URL || "http://127.0.0.1:5001";
  }

  private getInternalHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    const key = String(process.env.AI_SERVICE_INTERNAL_KEY || "").trim();
    if (key) {
      headers["X-Internal-Key"] = key;
    }
    return headers;
  }

  private isCircuitOpen(): boolean {
    if (this.circuitOpenUntil <= 0) return false;
    if (Date.now() >= this.circuitOpenUntil) {
      this.circuitOpenUntil = 0;
      return false;
    }
    return true;
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.circuitOpenUntil = 0;
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.circuitOpenUntil = Date.now() + this.circuitCooldownMs;
    }
  }

  /**
   * Truy vấn ngữ cảnh thực tế từ AI Service (Linh kiện, Quy tắc tương thích, Chính sách)
   * Có Circuit Breaker chống treo (fail-fast 0ms khi AI Service không phản hồi)
   * @param {string} query Câu hỏi người dùng
   * @param {number} topK Số lượng tài liệu tối đa
   * @param {string|null} docType Bộ lọc loại tài liệu ('product', 'compatibility_rule', 'store_policy', 'custom_document')
   * @returns {Promise<{ query: string, grounded_system_prompt: string, documents: Array } | null>}
   */
  async retrieve(query, topK = 4, docType = null, targetService?: "chatbot" | "pc_builder", fileName?: string, timeoutMs = 4000) {
    const cleanQuery = String(query || "").trim();
    if (!cleanQuery || this.isCircuitOpen()) return null;

    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/v1/rag/retrieve`, {
        method: "POST",
        headers: this.getInternalHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          query: cleanQuery,
          top_k: topK,
          doc_type: docType || undefined,
          target_service: targetService, file_name: fileName
        }),
        signal
      });

      if (!response.ok) {
        this.recordFailure();
        return null;
      }

      const data = await response.json();
      this.recordSuccess();
      return data;
    } catch {
      // A route can stop waiting early without marking the shared RAG service as unhealthy.
      if (timeoutMs >= 4000 || !signal.aborted) this.recordFailure();
      return null;
    }
  }

  async isHealthy() {
    try {
      const response = await fetch(`${this.baseUrl}/health`, {
        signal: AbortSignal.timeout(2000)
      });
      if (response.ok) {
        this.recordSuccess();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  // ==================== ADMIN DOCUMENT MANAGEMENT ====================

  async listDocuments() {
    const response = await fetch(`${this.baseUrl}/v1/rag/documents`, {
      method: "GET",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      throw new Error(`AI Service lỗi khi đọc danh sách tài liệu: ${response.statusText}`);
    }
    return await response.json();
  }

  async uploadDocument(fileBuffer, originalFilename, targetService = "all") {
    const formData = new FormData();
    const blob = new Blob([fileBuffer]);
    formData.append("file", blob, originalFilename);
    formData.append("target_service", targetService);

    const response = await fetch(`${this.baseUrl}/v1/rag/documents/upload`, {
      method: "POST",
      headers: this.getInternalHeaders(),
      body: formData,
      signal: AbortSignal.timeout(120000) // Cho phép 120s nếu file PDF nhiều trang cần tiền xử lý
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(err.detail || "Không thể upload và vector hóa tài liệu.");
    }

    return await response.json();
  }

  async deleteDocument(filename) {
    const response = await fetch(`${this.baseUrl}/v1/rag/documents/${encodeURIComponent(filename)}`, {
      method: "DELETE",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(err.detail || "Không thể xóa tài liệu từ AI Service.");
    }

    return await response.json();
  }

  async previewChunks(filename) {
    const response = await fetch(`${this.baseUrl}/v1/rag/documents/${encodeURIComponent(filename)}/chunks`, {
      method: "GET",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(err.detail || "Không thể xem chunks tài liệu.");
    }

    return await response.json();
  }

  async reindexDocument(filename: string) {
    const result = await fetch(this.baseUrl + "/v1/rag/documents/" + encodeURIComponent(filename) + "/reindex", {
      method: "POST",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(120000)
    });
    const body = await result.json();
    if (!result.ok) throw new Error(body.detail || "Không thể lập chỉ mục tài liệu.");
    return body;
  }

  async triggerReindex() {
    const response = await fetch(`${this.baseUrl}/v1/rag/reindex`, {
      method: "POST",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(60000)
    });

    if (!response.ok) {
      throw new Error("Lỗi khi kích hoạt tái lập chỉ mục Vector DB.");
    }

    return await response.json();
  }

  async getReindexStatus() {
    const response = await fetch(`${this.baseUrl}/v1/rag/reindex/status`, {
      method: "GET",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error("Lỗi khi kiểm tra trạng thái tái lập chỉ mục.");
    }

    return await response.json();
  }

  async getEmbeddingModels() {
    const response = await fetch(`${this.baseUrl}/v1/rag/models`, {
      method: "GET",
      headers: this.getInternalHeaders(),
      signal: AbortSignal.timeout(3000)
    });

    if (!response.ok) {
      throw new Error("Lỗi khi lấy thông số mô hình Embedding.");
    }

    return await response.json();
  }

  // ==================== DYNAMIC PC BUILDER QUESTIONS ====================

  async getBuilderQuestions(
    purpose = "gaming",
    step = 1,
    budget = 20000000,
    previous_answers = null,
    personalized = false,
    previousDomain?: string,
    needProfile?: Record<string, any> | null
  ) {
    const deadline = AbortSignal.timeout(14000);
    try {
      const response = await fetch(`${this.baseUrl}/v1/rag/pc-builder/questions`, {
        method: "POST",
        headers: this.getInternalHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          purpose,
          step,
          budget: Number(budget) || 20000000,
          previous_answers: previous_answers || {},
          personalized,
          previous_domain: previousDomain,
          need_profile: needProfile || undefined
        }),
        signal: deadline
      });

      if (!response.ok) throw new Error("Dịch vụ câu hỏi trả về HTTP " + response.status);
      return await response.json();
    } catch {
      if (deadline.aborted) {
        return { is_valid: false, source: "unavailable", questions: [], error_code: "provider_timeout",
          error: "AI phản hồi quá lâu. Bạn có thể thử lại vòng này." };
      }
      return { is_valid: false, source: "unavailable", questions: [], error_code: "provider_unavailable", error: "Chưa kết nối được dịch vụ AI. Bạn có thể thử lại vòng này." };
    }
  }
}

export const ragClientService = new RagClientService();
export default ragClientService;
