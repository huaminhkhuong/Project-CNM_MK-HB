import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { XAIExplanationDrawer } from "../XAIExplanationDrawer";

it.each([
  ["socket", "cpu", "LGA1700 / LGA1700", true, "Cùng chân cắm", "Khác chân cắm"],
  ["socket", "cpu", "AM5 / LGA1700", false, "Khác chân cắm", "Cùng chân cắm"],
  ["ram", "ram", "DDR4 / DDR4", true, "Cùng chuẩn RAM", "Khác thế hệ RAM"],
  ["ram", "ram", "DDR5 / DDR4", false, "Khác thế hệ RAM", "Cùng chuẩn RAM"]
])("renders the actual parts and verdict for %s (%s, %s)", (key, component, detail, ok, label, opposite) => {
  const markup = renderToStaticMarkup(<XAIExplanationDrawer isOpen
    selectedItems={{ [component]: { product: { name: "Mẫu đã chọn" } }, mainboard: { product: { name: "Bo mạch đã chọn" } } }}
    xaiReport={{ checks: [{ key, detail, ok, explanation: { short: key } }] }} />);
  expect(markup).toContain(label);
  expect(markup).not.toContain(opposite);
  expect(markup).toContain("Mẫu đã chọn");
  expect(markup).toContain("Bo mạch đã chọn");
});

it("renders 1-Click Auto Fix quick actions when onNavigateComponent is provided on a conflict", () => {
  const markup = renderToStaticMarkup(
    <XAIExplanationDrawer
      isOpen
      onNavigateComponent={() => {}}
      selectedItems={{
        cpu: { product: { name: "CPU Intel Core i5-12400F" } },
        mainboard: { product: { name: "Mainboard ASUS TUF B650M-E" } }
      }}
      xaiReport={{
        checks: [{ key: "socket", detail: "LGA1700 / AM5", ok: false, severity: "BLOCKER", explanation: { short: "Socket conflict" } }]
      }}
    />
  );
  expect(markup).toContain("Khắc phục nhanh:");
  expect(markup).toContain("Đổi bo mạch chủ");
  expect(markup).toContain("Đổi Vi xử lý (CPU)");
});
