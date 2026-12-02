import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import axios from "axios";

import { useAuth } from "../hooks/useAuth";
import { httpClient } from "../services/http";
import {
  addBuildItem,
  checkRawCompatibility,
  createBuild,
  removeBuildItem,
  saveBuild,
  suggestBuild as apiSuggestBuild
} from "../services/pc-builder.service";
import {
  createGuestBuildSlot,
  deleteGuestBuild,
  exportGuestBuildsJson,
  getActiveGuestBuild,
  getGuestPcBuildStore,
  importGuestBuildsJson,
  listGuestBuilds,
  saveGuestBuild,
  setGuestPcBuildStore,
  switchGuestBuild
} from "../utils/guestStorage";

export function usePcBuilder(initialBuildName = "Cấu hình của tôi") {
  const { isAuthenticated } = useAuth();

  const [buildName, setBuildName] = useState(initialBuildName);
  const [build, setBuild] = useState(null);
  const [guestBuild, setGuestBuild] = useState(() => getActiveGuestBuild());
  const [guestBuildList, setGuestBuildList] = useState(() => listGuestBuilds());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [compatibility, setCompatibility] = useState(null);
  const [suggestion, setSuggestion] = useState(null);

  const activeBuild = useMemo(() => (isAuthenticated ? build : guestBuild), [isAuthenticated, build, guestBuild]);
  const totalPrice = useMemo(() => Number(activeBuild?.totalPrice || 0), [activeBuild]);
  const selectedItems = useMemo(() => activeBuild?.components || {}, [activeBuild]);
  const selectedCount = useMemo(() => Object.keys(selectedItems).length, [selectedItems]);

  const refreshGuestBuildState = useCallback(() => {
    setGuestBuild(getActiveGuestBuild());
    setGuestBuildList(listGuestBuilds());
  }, []);

  const showSuccess = useCallback((msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(""), 4000);
  }, []);

  const handleError = useCallback((err, fallback) => {
    let msg = fallback;
    if (axios.isAxiosError(err)) {
      if (err.code === "ECONNABORTED" || err.code === "ERR_NETWORK" || !err.response) {
        msg = "⚠️ Kết nối mạng gặp sự cố tạm thời. Vui lòng kiểm tra lại đường truyền.";
      } else {
        msg = err.response?.data?.message || err.response?.data?.error || fallback;
      }
    } else if (err?.message) {
      msg = err.message;
    }
    setError(msg);
  }, []);

  const fetchCurrentBuild = useCallback(async (buildId) => {
    if (!isAuthenticated) {
      refreshGuestBuildState();
      return getActiveGuestBuild();
    }
    try {
      const res = await httpClient.get("/pc-builder/" + (buildId || "current"));
      const data = res?.data?.data || res?.data || res;
      if (data?.id) setBuild(data);
      return data;
    } catch (_err) {
      // silent
      return null;
    }
  }, [isAuthenticated, refreshGuestBuildState]);

  const ensureBuild = useCallback(async () => {
    if (build?.id) return build;
    const resp = await createBuild({ name: buildName.trim() || "Cấu hình mới" });
    const nextBuild = resp?.data?.data || resp?.data || resp;
    setBuild(nextBuild);
    return nextBuild;
  }, [build, buildName]);

  const persistGuestBuild = useCallback((nextComponents, nextTotal) => {
    const saved = saveGuestBuild(
      { components: nextComponents, totalPrice: nextTotal },
      buildName
    );
    setGuestBuild(saved);
    setGuestBuildList(listGuestBuilds());
    return saved;
  }, [buildName]);

  const applyComponent = async (componentType, variantId, product, variants) => {
    setLoading(true);
    setError("");
    try {
      if (isAuthenticated) {
        const currentBuild = await ensureBuild();
        const resp = await addBuildItem(currentBuild.id, {
          productVariantId: Number(variantId),
          componentType
        });
        setBuild(resp?.data?.data || resp?.data || resp);
      } else {
        const variant = variants.find((v) => String(v.variant_id) === String(variantId));
        setGuestBuild((current) => {
          const currentComponents = current?.components || {};
          const prevQuantity = currentComponents[componentType]?.quantity || 1;
          const newComponents = { ...currentComponents, [componentType]: { product, variant, quantity: prevQuantity } };
          const newTotal = Object.values(newComponents).reduce((sum, item) => {
            const unitPrice = Number(item.variant?.price || item.product?.price || 0);
            const qty = Math.max(1, Number(item.quantity || 1));
            return sum + unitPrice * qty;
          }, 0);
          const saved = saveGuestBuild(
            { components: newComponents, totalPrice: newTotal },
            buildName
          );
          setGuestBuildList(listGuestBuilds());
          return saved;
        });
      }
      setCompatibility(null);
      showSuccess(`Đã thêm ${componentType.toUpperCase()} thành công.`);
      return true;
    } catch (err) {
      handleError(err, "Không thể thêm linh kiện.");
      return false;
    } finally {
      setLoading(false);
    }
  };

  const updateComponentQuantity = async (componentType, nextQuantity) => {
    const qty = Math.max(1, Math.min(4, Number(nextQuantity) || 1));
    if (isAuthenticated && build?.id) {
      const currentItem = build.components?.[componentType];
      const variantId = currentItem?.variant?.id || currentItem?.variant?.variant_id || currentItem?.productVariantId || currentItem?.variantId;
      if (variantId) {
        try {
          const resp = await addBuildItem(build.id, {
            productVariantId: Number(variantId),
            componentType,
            quantity: qty
          });
          setBuild(resp?.data?.data || resp?.data || resp);
          return;
        } catch (err) {
          setError(err.response?.data?.message || "Không thể cập nhật số lượng linh kiện.");
          return;
        }
      }
    } else {
      setGuestBuild((current) => {
        if (!current?.components?.[componentType]) return current;
        const currentComponents = { ...current.components };
        currentComponents[componentType] = {
          ...currentComponents[componentType],
          quantity: qty
        };
        const newTotal = Object.values(currentComponents).reduce((sum, item) => {
          const unitPrice = Number(item.variant?.price || item.product?.price || item.price || 0);
          const itemQty = Math.max(1, Number(item.quantity || 1));
          return sum + unitPrice * itemQty;
        }, 0);
        const saved = saveGuestBuild(
          { components: currentComponents, totalPrice: newTotal },
          buildName
        );
        setGuestBuildList(listGuestBuilds());
        return saved;
      });
    }
  };

  const batchApplyComponents = useCallback(async (entries, requirements, acceptedTotal, auditQuote) => {
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      if (!entries.length) throw new Error("Đề xuất chưa có linh kiện.");
      if (isAuthenticated) {
        const items = entries.map(({ componentType, product, variant, quantity }) => ({
          componentType, productId: Number(product.product_id ?? product.productId ?? product.id),
          productVariantId: Number(variant.variant_id ?? variant.id),
          expectedPrice: Number(variant.price), quantity: Number(quantity ?? 1)
        }));
        const response = await httpClient.put('/pc-builder/' + (build?.id || "current") + '/items', { name: buildName, items, requirements, acceptedTotal, auditQuote });
        setBuild(response.data.data);
      } else {
        const components = Object.fromEntries(entries.map(entry => [entry.componentType, entry]));
        const total = entries.reduce((sum, e) => sum + Number(e.variant.price) * (e.quantity ?? 1), 0);
        persistGuestBuild(components, total);
      }
      setCompatibility(null);
      return true;
    } catch (err) {
      if (!auditQuote) handleError(err, "Không thể lưu cấu hình đề xuất.");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, build?.id, buildName, persistGuestBuild, handleError]);

  const removeComponent = async (componentType) => {
    setLoading(true);
    setError("");
    try {
      if (isAuthenticated && build?.id) {
        const resp = await removeBuildItem(build.id, componentType);
        setBuild(resp?.data?.data || resp?.data || resp);
      } else {
        setGuestBuild((current) => {
          const currentComponents = { ...(current?.components || {}) };
          delete currentComponents[componentType];
          const newTotal = Object.values(currentComponents).reduce((sum, item) => {
            const unitPrice = Number(item.variant?.price || item.product?.price || 0);
            const qty = Math.max(1, Number(item.quantity || 1));
            return sum + unitPrice * qty;
          }, 0);
          const saved = saveGuestBuild(
            { components: currentComponents, totalPrice: newTotal },
            buildName
          );
          setGuestBuildList(listGuestBuilds());
          return saved;
        });
      }
      setCompatibility(null);
      showSuccess(`Đã xóa ${componentType.toUpperCase()}.`);
    } catch (err) {
      handleError(err, "Không thể xóa linh kiện.");
    } finally {
      setLoading(false);
    }
  };

  const checkCompatibility = async () => {
    if (selectedCount < 2) {
      setError("Cần ít nhất 2 linh kiện để kiểm tra.");
      return;
    }
    setLoading(true);
    try {
      const components = Object.entries(selectedItems).map(([type, item]) => ({
        component_type: type,
        variant_id: item.variant?.id || item.variant?.variant_id || item.variant?.skuId
      })).filter((c) => c.variant_id);

      const resp = await checkRawCompatibility({ components });
      const result = resp?.data?.data || resp?.data || resp;
      setCompatibility(result);
      if (result?.compatible) showSuccess("Cấu hình tương thích hoàn toàn.");
    } catch (err) {
      handleError(err, "Lỗi kiểm tra tương thích.");
    } finally {
      setLoading(false);
    }
  };

  const getAiSuggestion = async (purpose, budget) => {
    setLoading(true);
    setError("");
    setSuggestion(null);
    try {
      const resp = await apiSuggestBuild({ requirements: purpose, budget });
      setSuggestion(resp?.data?.data || resp?.data || resp);
      showSuccess("AI Advisor đã tạo gợi ý.");
    } catch (err) {
      handleError(err, "Không thể tạo gợi ý AI.");
    } finally {
      setLoading(false);
    }
  };

  const commitSave = async () => {
    if (isAuthenticated) {
      if (!build?.id) {
        setError("Chưa có cấu hình để lưu.");
        return;
      }
      setLoading(true);
      try {
        await saveBuild(build.id, { name: buildName });
        showSuccess("Đã lưu lên tài khoản.");
      } catch (err) {
        handleError(err, "Lỗi khi lưu.");
      } finally {
        setLoading(false);
      }
      return;
    }

    persistGuestBuild(guestBuild.components, guestBuild.totalPrice);
    showSuccess("Đã lưu cấu hình trên trình duyệt. Đăng ký để đồng bộ lên tài khoản.");
  };

  const saveGuestBuildAs = useCallback((name) => {
    const saved = saveGuestBuild(
      { components: guestBuild.components, totalPrice: guestBuild.totalPrice },
      name || buildName
    );
    setBuildName(saved.name);
    refreshGuestBuildState();
    showSuccess("Đã lưu cấu hình khách trên trình duyệt.");
  }, [guestBuild, buildName, refreshGuestBuildState, showSuccess]);

  const createNewGuestBuild = useCallback((name) => {
    const slot = createGuestBuildSlot(name || "Cấu hình mới");
    setBuildName(slot.name);
    refreshGuestBuildState();
    showSuccess("Đã tạo cấu hình mới.");
  }, [refreshGuestBuildState, showSuccess]);

  const loadGuestBuildById = useCallback((buildId) => {
    const loaded = switchGuestBuild(buildId);
    if (!loaded) return;
    setBuildName(loaded.name);
    refreshGuestBuildState();
    showSuccess(`Đã mở: ${loaded.name}`);
  }, [refreshGuestBuildState, showSuccess]);

  const removeGuestBuildSlot = useCallback((buildId) => {
    const loaded = deleteGuestBuild(buildId);
    if (!loaded) {
      setError("Cần giữ ít nhất một cấu hình.");
      return;
    }
    setBuildName(loaded.name);
    refreshGuestBuildState();
    showSuccess("Đã xóa cấu hình đã lưu.");
  }, [refreshGuestBuildState, showSuccess]);

  const exportGuestBuilds = useCallback(() => {
    const blob = new Blob([exportGuestBuildsJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pc-build-${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showSuccess("Đã tải file cấu hình.");
  }, [showSuccess]);

  const importGuestBuilds = useCallback(async (file) => {
    if (!file) return;
    try {
      const text = await file.text();
      const loaded = importGuestBuildsJson(text);
      setBuildName(loaded.name);
      refreshGuestBuildState();
      showSuccess("Đã nhập cấu hình từ file.");
    } catch (err) {
      handleError(err, "Không thể nhập file cấu hình.");
    }
  }, [refreshGuestBuildState, showSuccess, handleError]);

  const clearAll = async () => {
    if (!confirm("Xóa toàn bộ cấu hình?")) return;
    if (isAuthenticated) {
      const currentBuildId = build?.id;
      const existingTypes = Object.keys(build?.components || {});
      setBuild((prev) => (prev ? { ...prev, components: {}, totalPrice: 0 } : null));
      if (currentBuildId && existingTypes.length > 0) {
        await Promise.allSettled(
          existingTypes.map((cType) => removeBuildItem(currentBuildId, cType))
        );
      }
    } else {
      const store = getGuestPcBuildStore();
      store.builds[store.activeBuildId] = {
        ...store.builds[store.activeBuildId],
        components: {},
        totalPrice: 0,
        updatedAt: new Date().toISOString()
      };
      setGuestPcBuildStore(store);
      refreshGuestBuildState();
    }
    setCompatibility(null);
    setSuggestion(null);
    showSuccess("Đã xóa toàn bộ linh kiện khỏi cấu hình.");
  };

  useEffect(() => {
    if (!isAuthenticated) {
      refreshGuestBuildState();
    }
  }, [isAuthenticated, refreshGuestBuildState]);

  useEffect(() => {
    fetchCurrentBuild();
  }, [fetchCurrentBuild]);

  const lastCompatKeyRef = useRef("");

  useEffect(() => {
    if (selectedCount < 2) {
      setCompatibility(null);
      lastCompatKeyRef.current = "";
      return;
    }

    // Cache key — avoid re-calling API when components haven't changed
    const currentComponentsKey = Object.entries(selectedItems)
      .map(([type, item]) => {
        const vId = item.variant?.id || item.variant?.variant_id || item.variant?.skuId || item.variantId || item.productVariantId;
        return `${type}:${vId}`;
      })
      .sort()
      .join("|");

    if (currentComponentsKey === lastCompatKeyRef.current) return;

    const timer = setTimeout(async () => {
      try {
        const components = Object.entries(selectedItems)
          .map(([type, item]) => ({
            component_type: type,
            variant_id: item.variant?.id || item.variant?.variant_id || item.variant?.skuId || item.variantId || item.productVariantId
          }))
          .filter((c) => c.variant_id);

        if (components.length >= 2) {
          const resp = await checkRawCompatibility({ components });
          const result = resp?.data?.data || resp?.data || resp;
          if (result?.checks || result?.compatible !== undefined) {
            setCompatibility(result);
            lastCompatKeyRef.current = currentComponentsKey;
          }
        }
      } catch (err) {
        console.warn("[usePcBuilder] Auto-check compatibility error:", err?.message || err);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [selectedItems, selectedCount]);

  const activeBuildId = useMemo(() => (isAuthenticated ? build?.id : guestBuild?.id) || null, [isAuthenticated, build, guestBuild]);

  return {
    buildName,
    setBuildName,
    activeBuild,
    activeBuildId,
    totalPrice,
    selectedItems,
    selectedCount,
    guestBuildList,
    loading,
    error,
    success,
    compatibility,
    suggestion,
    actions: {
      activeBuildId,
      applyComponent,
      updateComponentQuantity,
      batchApplyComponents,
      removeComponent,
      checkCompatibility,
      getAiSuggestion,
      commitSave,
      clearAll,
      saveGuestBuildAs,
      createNewGuestBuild,
      loadGuestBuildById,
      removeGuestBuildSlot,
      exportGuestBuilds,
      importGuestBuilds,
      refreshCurrentBuild: fetchCurrentBuild,
      setSuggestion,
      setError
    }
  };
}
