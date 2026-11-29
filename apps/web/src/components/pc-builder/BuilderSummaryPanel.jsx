import { formatCurrency } from "./pcBuilderUtils";

export function BuilderSummaryPanel({
  onOpenReqWizard, onOpenAiAudit, onOpenXaiDrawer, onRefreshCatalog,
  onClearAll, selectedCount = 0, totalPrice = 0, onExportPdf, isAuthenticated
}) {
  const hasParts = selectedCount > 0;

  return (
    <header className="builder-intro">
      <div className="builder-intro__hero">
        <h1>Build PC với AI</h1>
        <p>Chọn nhu cầu và ngân sách, rồi trả lời các câu hỏi về cách bạn dùng máy. AI sẽ dựa vào câu trả lời để đề xuất linh kiện và báo giá.</p>
        <div className="builder-intro__actions">
          <button type="button" className="builder-intro__primary" onClick={onOpenReqWizard}>
            {isAuthenticated ? "Build PC mới với AI" : "Đăng nhập để build PC mới với AI"} <span aria-hidden="true">→</span>
          </button>
          {hasParts && <button className="builder-intro__secondary" type="button" onClick={onOpenAiAudit}>Đánh giá cấu hình hiện tại</button>}
          <a className="builder-intro__secondary" href="#builder-catalog">Tự chọn linh kiện</a>
        </div>
      </div>
      <div className="builder-intro__tools">
        <div className="builder-intro__current" aria-live="polite"><strong>{hasParts ? `Đã chọn ${selectedCount} linh kiện` : "Cấu hình của bạn"}</strong>{hasParts && <span>Tổng cấu hình <b>{formatCurrency(totalPrice)} ₫</b></span>}</div>
        <div>
          {hasParts && <>
            <button type="button" onClick={onOpenXaiDrawer}>Kiểm tra tương thích</button>
            <button type="button" onClick={onExportPdf}>Xuất PDF</button>
            <button type="button" onClick={onClearAll}>Xóa cấu hình</button>
          </>}
          <button type="button" onClick={onRefreshCatalog}>Làm mới danh mục</button>
        </div>
      </div>
    </header>
  );
}
