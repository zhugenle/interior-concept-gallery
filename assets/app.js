/* Interior Concept Minimalist Curation & Selection Studio */
(function () {
  "use strict";

  const STORAGE_KEYS = {
    selected: "ic_selected_v1",
    excluded: "ic_excluded_v1",
    seen: "ic_seen_v1",
    prefs: "ic_view_prefs_v2",
  };

  const DOMAIN_LABELS = {
    commercial: "商业公装",
    luxury_villa: "豪华别墅",
    residential: "平层家装",
  };

  const MODE_LABELS = {
    classic_balanced: "经典均衡空间",
    grand_expansive: "超广角大空间",
    non_box_3d: "异形与多层立体",
  };

  const catalog = window.INTERIOR_CATALOG || { scenes: [], generated_at: "" };
  const allScenes = Array.isArray(catalog.scenes) ? catalog.scenes : [];
  const sceneById = new Map(allScenes.map((s) => [s.task_id, s]));

  // Persistent sets
  function loadSet(key) {
    try {
      const raw = localStorage.getItem(key);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveSet(key, setObj) {
    try {
      localStorage.setItem(key, JSON.stringify([...setObj]));
    } catch (_) {}
  }

  function loadPrefs() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.prefs) || "{}");
    } catch (_) {
      return {};
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(prefs));
    } catch (_) {}
  }

  const selectedIds = loadSet(STORAGE_KEYS.selected);
  const excludedIds = loadSet(STORAGE_KEYS.excluded);
  const seenIds = loadSet(STORAGE_KEYS.seen);
  const isFirstVisit = seenIds.size === 0;

  // On brand-new browser first visit, treat latest batch as unread or mark initial snapshot gracefully
  const latestBatchId = allScenes.length ? allScenes[0].batch_id : "";

  const prefs = Object.assign(
    {
      desktopCols: 5,
      mobileCols: 2,
      userSetDesktopCols: false,
      cleanMode: false,
      uniformRatio: false,
      filterBarOpen: window.innerWidth >= 1180,
      drawerOpen: window.innerWidth >= 1024,
      darkBackdrop: false,
    },
    loadPrefs()
  );

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  function getEffectiveCols() {
    if (isMobileViewport()) {
      const mc = Number(prefs.mobileCols) || 2;
      return Math.max(1, Math.min(3, mc));
    }
    const dc = Number(prefs.desktopCols) || 5;
    if (window.innerWidth < 960 && !prefs.userSetDesktopCols) {
      return Math.min(dc, 3);
    }
    return Math.max(2, Math.min(6, dc));
  }

  let lastRenderedCols = getEffectiveCols();

  // Filter State
  const state = {
    status: "all", // all | unread | selected | unmarked | excluded
    domain: "",
    mode: "",
    family: "",
    style: "",
    space: "",
    batch: "",
    ratio: "",
    sort: "newest",
    query: "",
  };

  let filteredScenes = [];
  let activeLightboxIdx = -1;
  let toastTimer = null;

  // DOM References
  const el = {
    headerMeta: document.getElementById("headerMeta"),
    statusTabs: document.getElementById("statusTabs"),
    countAll: document.getElementById("countAll"),
    countUnread: document.getElementById("countUnread"),
    countSelected: document.getElementById("countSelected"),
    countUnmarked: document.getElementById("countUnmarked"),
    countExcluded: document.getElementById("countExcluded"),
    toggleFilterBarBtn: document.getElementById("toggleFilterBarBtn"),
    activeFilterCount: document.getElementById("activeFilterCount"),
    toggleRatioModeBtn: document.getElementById("toggleRatioModeBtn"),
    toggleCleanModeBtn: document.getElementById("toggleCleanModeBtn"),
    filterBar: document.getElementById("filterBar"),
    domainPills: document.getElementById("domainPills"),
    filterMode: document.getElementById("filterMode"),
    filterFamily: document.getElementById("filterFamily"),
    filterStyle: document.getElementById("filterStyle"),
    filterSpace: document.getElementById("filterSpace"),
    filterBatch: document.getElementById("filterBatch"),
    filterRatio: document.getElementById("filterRatio"),
    sortOrder: document.getElementById("sortOrder"),
    searchInput: document.getElementById("searchInput"),
    markAllReadBtn: document.getElementById("markAllReadBtn"),
    selectFilteredBtn: document.getElementById("selectFilteredBtn"),
    importSelectionBtn: document.getElementById("importSelectionBtn"),
    importFileInput: document.getElementById("importFileInput"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    resultSummary: document.getElementById("resultSummary"),
    galleryGrid: document.getElementById("galleryGrid"),
    selectionDock: document.getElementById("selectionDock"),
    dockThumbs: document.getElementById("dockThumbs"),
    dockCountNum: document.getElementById("dockCountNum"),
    dockFilterSelectedBtn: document.getElementById("dockFilterSelectedBtn"),
    dockCopyIdsBtn: document.getElementById("dockCopyIdsBtn"),
    dockExportJsonBtn: document.getElementById("dockExportJsonBtn"),
    dockExportCsvBtn: document.getElementById("dockExportCsvBtn"),
    dockClearBtn: document.getElementById("dockClearBtn"),
    lightbox: document.getElementById("lightbox"),
    lbIndex: document.getElementById("lbIndex"),
    lbTitle: document.getElementById("lbTitle"),
    lbSubtitle: document.getElementById("lbSubtitle"),
    lbSelectBtn: document.getElementById("lbSelectBtn"),
    lbSelectLabel: document.getElementById("lbSelectLabel"),
    lbExcludeBtn: document.getElementById("lbExcludeBtn"),
    lbExcludeLabel: document.getElementById("lbExcludeLabel"),
    lbZoomBtn: document.getElementById("lbZoomBtn"),
    lbBackdropBtn: document.getElementById("lbBackdropBtn"),
    lbInfoToggleBtn: document.getElementById("lbInfoToggleBtn"),
    lbCloseBtn: document.getElementById("lbCloseBtn"),
    lbImgContainer: document.getElementById("lbImgContainer"),
    lbImg: document.getElementById("lbImg"),
    lbPrevBtn: document.getElementById("lbPrevBtn"),
    lbNextBtn: document.getElementById("lbNextBtn"),
    lbDrawer: document.getElementById("lbDrawer"),
    lbBadges: document.getElementById("lbBadges"),
    drawerSpaceTitle: document.getElementById("drawerSpaceTitle"),
    drawerStyleTitle: document.getElementById("drawerStyleTitle"),
    drawerTaskId: document.getElementById("drawerTaskId"),
    drawerRecipe: document.getElementById("drawerRecipe"),
    drawerQc: document.getElementById("drawerQc"),
    drawerOrigPath: document.getElementById("drawerOrigPath"),
    drawerPrompt: document.getElementById("drawerPrompt"),
    copyOrigPathBtn: document.getElementById("copyOrigPathBtn"),
    copyPromptBtn: document.getElementById("copyPromptBtn"),
    downloadThumbLink: document.getElementById("downloadThumbLink"),
    toast: document.getElementById("toast"),
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2000);
  }

  function isUnread(scene) {
    if (isFirstVisit) {
      return scene.is_latest_sync === true || scene.batch_id === latestBatchId;
    }
    return !seenIds.has(scene.task_id);
  }

  function markSeen(taskId) {
    if (!seenIds.has(taskId)) {
      seenIds.add(taskId);
      saveSet(STORAGE_KEYS.seen, seenIds);
    }
  }

  function formatTime(isoStr) {
    if (!isoStr) return "-";
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return isoStr;
    }
  }

  function getThumbSrc(scene) {
    return scene.thumb_url || ("../" + scene.image_rel_path);
  }

  function populateFilters() {
    function fillSelect(selectEl, pairs) {
      const firstOpt = selectEl.options[0];
      selectEl.innerHTML = "";
      selectEl.appendChild(firstOpt);
      pairs.forEach(([val, label]) => {
        if (!val) return;
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = label;
        selectEl.appendChild(opt);
      });
    }

    const modes = [...new Set(allScenes.map((s) => s.spatial_mode || "classic_balanced"))];
    fillSelect(
      el.filterMode,
      modes.map((m) => [m, MODE_LABELS[m] || m])
    );

    const families = [...new Set(allScenes.map((s) => s.family_zh).filter(Boolean))].sort();
    fillSelect(
      el.filterFamily,
      families.map((f) => [f, f])
    );

    const styleMap = new Map();
    allScenes.forEach((s) => {
      if (s.style_id && !styleMap.has(s.style_id)) {
        styleMap.set(s.style_id, s.style_zh || s.style_id);
      }
    });
    fillSelect(
      el.filterStyle,
      [...styleMap.entries()].sort((a, b) => a[1].localeCompare(b[1], "zh-CN"))
    );

    const spaceMap = new Map();
    allScenes.forEach((s) => {
      if (s.space_id && !spaceMap.has(s.space_id)) {
        spaceMap.set(s.space_id, s.space_zh || s.space_id);
      }
    });
    fillSelect(
      el.filterSpace,
      [...spaceMap.entries()].sort((a, b) => a[1].localeCompare(b[1], "zh-CN"))
    );

    const batches = [...new Set(allScenes.map((s) => s.batch_id).filter(Boolean))].sort().reverse();
    fillSelect(
      el.filterBatch,
      batches.map((b) => [b, b])
    );

    const ratios = [...new Set(allScenes.map((s) => s.aspect_ratio).filter(Boolean))];
    fillSelect(
      el.filterRatio,
      ratios.map((r) => [r, r])
    );
  }

  function applyViewPrefs() {
    const activeCols = getEffectiveCols();
    el.galleryGrid.classList.remove("cols-1", "cols-2", "cols-3", "cols-4", "cols-5", "cols-6");
    el.galleryGrid.classList.add(`cols-${activeCols}`);
    document.querySelectorAll(".col-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.cols) === activeCols);
    });

    el.galleryGrid.classList.toggle("clean-mode", !!prefs.cleanMode);
    el.toggleCleanModeBtn.classList.toggle("active", !!prefs.cleanMode);

    el.galleryGrid.classList.toggle("uniform-ratio", !!prefs.uniformRatio);
    el.toggleRatioModeBtn.classList.toggle("active", !!prefs.uniformRatio);
    el.toggleRatioModeBtn.textContent = prefs.uniformRatio ? "整齐裁切" : "原画幅";

    el.filterBar.hidden = !prefs.filterBarOpen;
    el.toggleFilterBarBtn.classList.toggle("active", !!prefs.filterBarOpen);

    el.lbDrawer.hidden = !prefs.drawerOpen;
    el.lbInfoToggleBtn.classList.toggle("active", !!prefs.drawerOpen);

    el.lightbox.classList.toggle("dark-backdrop", !!prefs.darkBackdrop);
    el.lbBackdropBtn.textContent = prefs.darkBackdrop ? "白底" : "暗底";
  }

  function toggleSelect(taskId, silent) {
    if (!sceneById.has(taskId)) return;
    markSeen(taskId);
    if (selectedIds.has(taskId)) {
      selectedIds.delete(taskId);
      if (!silent) showToast(`已取消选定 ${taskId}`);
    } else {
      selectedIds.add(taskId);
      excludedIds.delete(taskId);
      saveSet(STORAGE_KEYS.excluded, excludedIds);
      if (!silent) showToast(`✓ 已选入方案 ${taskId}`);
    }
    saveSet(STORAGE_KEYS.selected, selectedIds);
    syncSelectionUI(taskId);
  }

  function toggleExclude(taskId, silent) {
    if (!sceneById.has(taskId)) return;
    markSeen(taskId);
    if (excludedIds.has(taskId)) {
      excludedIds.delete(taskId);
      if (!silent) showToast(`已恢复 ${taskId}`);
    } else {
      excludedIds.add(taskId);
      selectedIds.delete(taskId);
      saveSet(STORAGE_KEYS.selected, selectedIds);
      if (!silent) showToast(`已移至排除 ${taskId}`);
    }
    saveSet(STORAGE_KEYS.excluded, excludedIds);
    syncSelectionUI(taskId);
  }

  function updateCountersAndDock() {
    let unreadCnt = 0;
    let selCnt = 0;
    let excCnt = 0;
    let unmCnt = 0;

    allScenes.forEach((s) => {
      if (isUnread(s)) unreadCnt++;
      const isSel = selectedIds.has(s.task_id);
      const isExc = excludedIds.has(s.task_id);
      if (isSel) selCnt++;
      else if (isExc) excCnt++;
      else unmCnt++;
    });

    el.countAll.textContent = allScenes.length;
    el.countUnread.textContent = unreadCnt;
    el.countSelected.textContent = selCnt;
    el.countUnmarked.textContent = unmCnt;
    el.countExcluded.textContent = excCnt;

    el.markAllReadBtn.hidden = unreadCnt === 0;

    el.headerMeta.textContent =
      `共 ${allScenes.length} 张方案 · 同步于 ${formatTime(catalog.generated_at)}` +
      (catalog.thumb_spec ? ` · ${catalog.thumb_spec}` : "");

    // Active filter badge count
    const activeFilters = [
      state.domain,
      state.mode,
      state.family,
      state.style,
      state.space,
      state.batch,
      state.ratio,
      state.query,
    ].filter(Boolean).length;
    el.activeFilterCount.hidden = activeFilters === 0;
    el.activeFilterCount.textContent = activeFilters;
    el.resetFiltersBtn.hidden = activeFilters === 0 && state.status === "all";

    // Floating Selection Dock
    const validSelectedScenes = allScenes.filter((s) => selectedIds.has(s.task_id));
    if (validSelectedScenes.length === 0) {
      el.selectionDock.hidden = true;
    } else {
      el.selectionDock.hidden = false;
      el.dockCountNum.textContent = validSelectedScenes.length;
      el.dockFilterSelectedBtn.textContent =
        state.status === "selected" ? "返回全部" : "仅看已选";
      el.dockThumbs.innerHTML = validSelectedScenes
        .slice(0, 6)
        .map((s) => `<img src="${getThumbSrc(s)}" alt="${s.task_id}" />`)
        .join("");
    }
  }

  function syncSelectionUI(changedTaskId) {
    updateCountersAndDock();

    // If current tab depends on selection status, re-render grid cleanly
    if (state.status !== "all") {
      const prevId =
        activeLightboxIdx >= 0 && filteredScenes[activeLightboxIdx]
          ? filteredScenes[activeLightboxIdx].task_id
          : null;
      renderGallery();
      if (!el.lightbox.hidden && prevId) {
        if (!filteredScenes.length) {
          closeLightbox();
        } else {
          const nextIdx = filteredScenes.findIndex((s) => s.task_id === prevId);
          activeLightboxIdx =
            nextIdx >= 0 ? nextIdx : Math.min(activeLightboxIdx, filteredScenes.length - 1);
          renderLightboxScene();
        }
      }
      return;
    }

    // Fast in-place card update without scroll jump
    if (changedTaskId) {
      const card = el.galleryGrid.querySelector(`[data-task-id="${CSS.escape(changedTaskId)}"]`);
      if (card) {
        const isSel = selectedIds.has(changedTaskId);
        const isExc = excludedIds.has(changedTaskId);
        card.classList.toggle("is-selected", isSel);
        card.classList.toggle("is-excluded", isExc);
        const selBtn = card.querySelector(".select-btn");
        const excBtn = card.querySelector(".exclude-btn");
        if (selBtn) selBtn.classList.toggle("active", isSel);
        if (excBtn) excBtn.classList.toggle("active", isExc);
        const newPill = card.querySelector(".new-pill");
        if (newPill && seenIds.has(changedTaskId)) newPill.remove();
      }
    }

    if (!el.lightbox.hidden) {
      updateLightboxButtons();
    }
  }

  function computeFilteredScenes() {
    const q = state.query.trim().toLowerCase();
    const list = allScenes.filter((s) => {
      const isSel = selectedIds.has(s.task_id);
      const isExc = excludedIds.has(s.task_id);

      if (state.status === "all" && isExc) {
        // Keep excluded visible but dimmed in 'all', OR show normally? Keep visible & dimmed so nothing disappears unexpectedly
      }
      if (state.status === "unread" && !isUnread(s)) return false;
      if (state.status === "selected" && !isSel) return false;
      if (state.status === "unmarked" && (isSel || isExc)) return false;
      if (state.status === "excluded" && !isExc) return false;

      if (state.domain && s.domain !== state.domain) return false;
      if (state.mode && (s.spatial_mode || "classic_balanced") !== state.mode) return false;
      if (state.family && s.family_zh !== state.family) return false;
      if (state.style && s.style_id !== state.style) return false;
      if (state.space && s.space_id !== state.space) return false;
      if (state.batch && s.batch_id !== state.batch) return false;
      if (state.ratio && s.aspect_ratio !== state.ratio) return false;

      if (q) {
        const hay = [
          s.task_id,
          s.batch_id,
          s.space_zh,
          s.style_zh,
          s.family_zh,
          s.structure_zh,
          s.lighting_zh,
          s.camera_zh,
          s.palette_en,
          s.summary_zh,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (state.sort === "id_asc") return a.task_id.localeCompare(b.task_id);
      if (state.sort === "id_desc") return b.task_id.localeCompare(a.task_id);
      if (state.sort === "style") {
        return (a.style_zh || "").localeCompare(b.style_zh || "", "zh-CN") || b.task_id.localeCompare(a.task_id);
      }
      if (state.sort === "space") {
        return (a.space_zh || "").localeCompare(b.space_zh || "", "zh-CN") || b.task_id.localeCompare(a.task_id);
      }
      // newest
      const ta = a.updated_at || a.completed_at || "";
      const tb = b.updated_at || b.completed_at || "";
      return tb.localeCompare(ta) || b.task_id.localeCompare(a.task_id);
    });

    return list;
  }

  function getAspectCss(scene) {
    if (scene.thumb_w && scene.thumb_h) {
      return `${scene.thumb_w} / ${scene.thumb_h}`;
    }
    if (scene.aspect_ratio && scene.aspect_ratio.includes(":")) {
      const [w, h] = scene.aspect_ratio.split(":");
      return `${w} / ${h}`;
    }
    return "16 / 9";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getHeightRatio(scene) {
    if (prefs.uniformRatio) return 0.625;
    if (scene.thumb_w && scene.thumb_h) {
      return scene.thumb_h / scene.thumb_w;
    }
    if (scene.aspect_ratio && scene.aspect_ratio.includes(":")) {
      const parts = scene.aspect_ratio.split(":");
      const w = parseFloat(parts[0]);
      const h = parseFloat(parts[1]);
      if (w > 0 && h > 0) return h / w;
    }
    return 0.5625;
  }

  function renderGallery() {
    updateCountersAndDock();
    filteredScenes = computeFilteredScenes();
    const colCount = getEffectiveCols();
    lastRenderedCols = colCount;
    el.galleryGrid.classList.remove("cols-1", "cols-2", "cols-3", "cols-4", "cols-5", "cols-6");
    el.galleryGrid.classList.add(`cols-${colCount}`);

    el.resultSummary.textContent =
      filteredScenes.length === allScenes.length
        ? `当前展示全部 ${allScenes.length} 张效果图（${colCount} 列瀑布流）`
        : `筛选结果：${filteredScenes.length} / ${allScenes.length} 张（${colCount} 列瀑布流）`;

    if (!filteredScenes.length) {
      el.galleryGrid.innerHTML = `
        <div class="empty-state">
          <h3>当前筛选条件下暂无图像</h3>
          <p>可以尝试切换上方状态标签或点击“重置筛选”查看全部方案</p>
        </div>
      `;
      return;
    }

    const colEls = [];
    const colHeights = new Array(colCount).fill(0);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < colCount; i++) {
      const col = document.createElement("div");
      col.className = "masonry-col";
      colEls.push(col);
      frag.appendChild(col);
    }

    const captionWeight = prefs.cleanMode ? 0 : 0.2;

    filteredScenes.forEach((scene, idx) => {
      const isSel = selectedIds.has(scene.task_id);
      const isExc = excludedIds.has(scene.task_id);
      const unread = isUnread(scene);
      const card = document.createElement("article");
      card.className =
        "card" + (isSel ? " is-selected" : "") + (isExc ? " is-excluded" : "");
      card.dataset.taskId = scene.task_id;

      const domainShort = DOMAIN_LABELS[scene.domain] || scene.domain_zh || "";
      const ratioCss = getAspectCss(scene);

      card.innerHTML = `
        <div class="card-media" style="aspect-ratio: ${ratioCss};">
          <img src="${escapeHtml(getThumbSrc(scene))}" alt="${escapeHtml(scene.space_zh)}" loading="lazy" decoding="async" />
          <div class="card-top-left">
            ${unread ? '<span class="new-pill">NEW</span>' : ""}
            <span class="hover-domain-pill">${escapeHtml(domainShort)}</span>
          </div>
          <div class="card-actions">
            <button type="button" class="card-action-btn exclude-btn ${isExc ? "active" : ""}" title="排除方案 (快捷键 X)">✕</button>
            <button type="button" class="card-action-btn select-btn ${isSel ? "active" : ""}" title="选入方案 (快捷键 S)">✓</button>
          </div>
        </div>
        <div class="card-caption">
          <div class="caption-row-1">
            <span class="caption-space" title="${escapeHtml(scene.space_zh)}">${escapeHtml(scene.space_zh)}</span>
            <span class="caption-id">${escapeHtml(scene.task_id)}</span>
          </div>
          <div class="caption-row-2">
            <span class="caption-style" title="${escapeHtml(scene.style_zh)}">${escapeHtml(scene.style_zh)}</span>
            <span class="caption-ratio">${escapeHtml(scene.aspect_ratio || "")}</span>
          </div>
        </div>
      `;

      card.querySelector(".select-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        toggleSelect(scene.task_id);
      });

      card.querySelector(".exclude-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        toggleExclude(scene.task_id);
      });

      card.addEventListener("click", () => {
        openLightbox(idx);
      });

      // Place card into shortest column for true balanced masonry waterfall
      let targetCol = 0;
      for (let c = 1; c < colCount; c++) {
        if (colHeights[c] < colHeights[targetCol] - 0.001) {
          targetCol = c;
        }
      }
      colEls[targetCol].appendChild(card);
      colHeights[targetCol] += getHeightRatio(scene) + captionWeight;
    });

    el.galleryGrid.innerHTML = "";
    el.galleryGrid.appendChild(frag);
  }

  // Lightbox Logic
  function openLightbox(idx) {
    if (idx < 0 || idx >= filteredScenes.length) return;
    activeLightboxIdx = idx;
    el.lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    el.lbImgContainer.classList.remove("zoomed");
    el.lbZoomBtn.classList.remove("active");
    renderLightboxScene();
  }

  function closeLightbox() {
    el.lightbox.hidden = true;
    document.body.style.overflow = "";
    activeLightboxIdx = -1;
  }

  function stepLightbox(delta) {
    if (!filteredScenes.length) return;
    activeLightboxIdx = (activeLightboxIdx + delta + filteredScenes.length) % filteredScenes.length;
    el.lbImgContainer.classList.remove("zoomed");
    el.lbZoomBtn.classList.remove("active");
    renderLightboxScene();
  }

  function updateLightboxButtons() {
    const scene = filteredScenes[activeLightboxIdx];
    if (!scene) return;
    const isSel = selectedIds.has(scene.task_id);
    const isExc = excludedIds.has(scene.task_id);

    el.lbSelectBtn.classList.toggle("is-selected", isSel);
    el.lbSelectLabel.textContent = isSel ? "已选入围 (S)" : "选入方案 (S)";

    el.lbExcludeBtn.classList.toggle("is-excluded", isExc);
    el.lbExcludeLabel.textContent = isExc ? "已排除 (X)" : "排除 (X)";
  }

  function renderLightboxScene() {
    const scene = filteredScenes[activeLightboxIdx];
    if (!scene) return;

    markSeen(scene.task_id);
    const cardNewPill = el.galleryGrid.querySelector(
      `[data-task-id="${CSS.escape(scene.task_id)}"] .new-pill`
    );
    if (cardNewPill) cardNewPill.remove();
    updateCountersAndDock();

    const src = getThumbSrc(scene);
    el.lbImg.src = src;
    el.lbImg.alt = scene.space_zh || scene.task_id;
    el.lbIndex.textContent = `${activeLightboxIdx + 1} / ${filteredScenes.length}`;
    el.lbTitle.textContent = scene.space_zh || scene.task_id;
    el.lbSubtitle.textContent = `${scene.style_zh || ""} · ${scene.task_id}`;

    updateLightboxButtons();

    // Drawer Metadata
    const domainLabel = DOMAIN_LABELS[scene.domain] || scene.domain_zh || scene.domain;
    const modeLabel = MODE_LABELS[scene.spatial_mode] || scene.spatial_mode_zh || "经典均衡";
    el.lbBadges.innerHTML = [
      domainLabel,
      modeLabel,
      scene.family_zh,
      scene.aspect_ratio,
    ]
      .filter(Boolean)
      .map((t) => `<span class="info-tag">${escapeHtml(t)}</span>`)
      .join("");

    el.drawerSpaceTitle.textContent = scene.space_zh || scene.space_id || "室内空间";
    el.drawerStyleTitle.textContent = scene.style_zh || scene.style_id || "";
    el.drawerTaskId.textContent = `${scene.task_id} · 批次 ${scene.batch_id || "-"}`;

    const recipePairs = [
      ["建筑结构", scene.structure_zh],
      ["材质色彩", scene.palette_en],
      ["光影氛围", scene.lighting_zh],
      ["镜头机位", scene.camera_zh],
      ["窗外语境", scene.exterior_zh],
    ].filter((p) => p[1]);

    el.drawerRecipe.innerHTML = recipePairs
      .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
      .join("");

    const dimInfo =
      scene.thumb_w && scene.thumb_h
        ? `缩略图 ${scene.thumb_w}×${scene.thumb_h} (${scene.thumb_kb || "-"} KB)` +
          (scene.orig_w && scene.orig_h ? ` ｜ 原图 ${scene.orig_w}×${scene.orig_h}` : "")
        : "";

    el.drawerQc.innerHTML =
      `<div>${scene.qc_passed !== false ? "✓ 视觉质检通过" : "待复核"} · ${escapeHtml(scene.qc_notes || "材质与空间透视达标")}</div>` +
      (dimInfo ? `<div style="margin-top:4px;font-size:11px;opacity:0.75;">${escapeHtml(dimInfo)}</div>` : "");

    el.drawerOrigPath.textContent = scene.image_rel_path || "-";
    el.drawerPrompt.textContent = scene.prompt_en || "-";
    el.downloadThumbLink.href = src;
    el.downloadThumbLink.download = `${scene.task_id}_${scene.space_id || "interior"}.webp`;

    // Preload adjacent thumbnails for instant keyboard flipping
    [-1, 1].forEach((offset) => {
      if (filteredScenes.length > 1) {
        const neighbor =
          filteredScenes[(activeLightboxIdx + offset + filteredScenes.length) % filteredScenes.length];
        if (neighbor) {
          const pre = new Image();
          pre.src = getThumbSrc(neighbor);
        }
      }
    });
  }

  function toggleLightboxZoom() {
    const zoomed = el.lbImgContainer.classList.toggle("zoomed");
    el.lbZoomBtn.classList.toggle("active", zoomed);
    el.lbZoomBtn.textContent = zoomed ? "适应窗口" : "放大细节";
  }

  // Export & Clipboard Helpers
  function getSelectedSceneObjects() {
    return allScenes.filter((s) => selectedIds.has(s.task_id));
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(successMsg);
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSelectedJson() {
    const items = getSelectedSceneObjects();
    if (!items.length) return;
    const payload = {
      exported_at: new Date().toISOString(),
      selected_count: items.length,
      task_ids: items.map((s) => s.task_id),
      original_paths: items.map((s) => s.image_rel_path),
      scenes: items.map((s) => ({
        task_id: s.task_id,
        batch_id: s.batch_id,
        domain: s.domain,
        domain_zh: s.domain_zh,
        spatial_mode: s.spatial_mode,
        space_zh: s.space_zh,
        style_zh: s.style_zh,
        aspect_ratio: s.aspect_ratio,
        image_rel_path: s.image_rel_path,
        thumb_url: s.thumb_url,
        prompt_en: s.prompt_en,
      })),
    };
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    downloadBlob(
      `selected_interiors_${stamp}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8"
    );
    showToast(`已导出 ${items.length} 张选图 JSON 清单`);
  }

  function exportSelectedCsv() {
    const items = getSelectedSceneObjects();
    if (!items.length) return;
    const headers = [
      "task_id",
      "batch_id",
      "domain_zh",
      "spatial_mode_zh",
      "space_zh",
      "style_zh",
      "aspect_ratio",
      "image_rel_path",
    ];
    const rows = [
      headers.join(","),
      ...items.map((s) =>
        headers
          .map((h) => `"${String(s[h] || "").replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    downloadBlob(
      `selected_interiors_${stamp}.csv`,
      "\uFEFF" + rows.join("\n"),
      "text/csv;charset=utf-8"
    );
    showToast(`已导出 ${items.length} 张选图 CSV 表格`);
  }

  // Event Bindings
  function bindEvents() {
    // Status Tabs
    el.statusTabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".status-tab");
      if (!btn) return;
      state.status = btn.dataset.status;
      el.statusTabs.querySelectorAll(".status-tab").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderGallery();
    });

    // Domain Pills
    el.domainPills.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      state.domain = btn.dataset.domain;
      el.domainPills.querySelectorAll(".pill").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderGallery();
    });

    // Column Buttons (Desktop & Mobile Masonry Reflow)
    document.querySelectorAll(".col-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = Number(btn.dataset.cols);
        if (isMobileViewport()) {
          prefs.mobileCols = chosen;
        } else {
          prefs.desktopCols = chosen;
          prefs.userSetDesktopCols = true;
        }
        savePrefs();
        applyViewPrefs();
        renderGallery();
      });
    });

    // Responsive Breakpoint Reflow (5-col Desktop <-> 2-col Mobile)
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const nextCols = getEffectiveCols();
        if (nextCols !== lastRenderedCols) {
          applyViewPrefs();
          renderGallery();
        }
      }, 120);
    });

    // View Toggles
    el.toggleCleanModeBtn.addEventListener("click", () => {
      prefs.cleanMode = !prefs.cleanMode;
      savePrefs();
      applyViewPrefs();
      renderGallery();
    });

    el.toggleRatioModeBtn.addEventListener("click", () => {
      prefs.uniformRatio = !prefs.uniformRatio;
      savePrefs();
      applyViewPrefs();
      renderGallery();
    });

    el.toggleFilterBarBtn.addEventListener("click", () => {
      prefs.filterBarOpen = !prefs.filterBarOpen;
      savePrefs();
      applyViewPrefs();
    });

    // Selects & Search
    const selectBindings = [
      [el.filterMode, "mode"],
      [el.filterFamily, "family"],
      [el.filterStyle, "style"],
      [el.filterSpace, "space"],
      [el.filterBatch, "batch"],
      [el.filterRatio, "ratio"],
      [el.sortOrder, "sort"],
    ];
    selectBindings.forEach(([sel, key]) => {
      sel.addEventListener("change", () => {
        state[key] = sel.value;
        renderGallery();
      });
    });

    el.searchInput.addEventListener("input", () => {
      state.query = el.searchInput.value;
      renderGallery();
    });

    el.markAllReadBtn.addEventListener("click", () => {
      allScenes.forEach((s) => seenIds.add(s.task_id));
      saveSet(STORAGE_KEYS.seen, seenIds);
      renderGallery();
      showToast("已将当前全部方案标为已看");
    });

    el.selectFilteredBtn.addEventListener("click", () => {
      if (!filteredScenes.length) return;
      let added = 0;
      filteredScenes.forEach((s) => {
        if (!selectedIds.has(s.task_id)) {
          selectedIds.add(s.task_id);
          excludedIds.delete(s.task_id);
          added++;
        }
      });
      saveSet(STORAGE_KEYS.selected, selectedIds);
      saveSet(STORAGE_KEYS.excluded, excludedIds);
      renderGallery();
      showToast(`已将当前筛选的 ${added} 张方案加入已选`);
    });

    el.importSelectionBtn.addEventListener("click", () => {
      el.importFileInput.click();
    });

    el.importFileInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || "{}"));
          const ids = Array.isArray(data.task_ids)
            ? data.task_ids
            : Array.isArray(data)
            ? data
            : [];
          let imported = 0;
          ids.forEach((id) => {
            if (sceneById.has(id)) {
              selectedIds.add(id);
              excludedIds.delete(id);
              imported++;
            }
          });
          saveSet(STORAGE_KEYS.selected, selectedIds);
          saveSet(STORAGE_KEYS.excluded, excludedIds);
          renderGallery();
          showToast(`成功导入 ${imported} 张已选方案`);
        } catch (_) {
          showToast("清单文件格式无法识别");
        }
        el.importFileInput.value = "";
      };
      reader.readAsText(file);
    });

    el.resetFiltersBtn.addEventListener("click", () => {
      state.status = "all";
      state.domain = "";
      state.mode = "";
      state.family = "";
      state.style = "";
      state.space = "";
      state.batch = "";
      state.ratio = "";
      state.query = "";
      el.searchInput.value = "";
      [
        el.filterMode,
        el.filterFamily,
        el.filterStyle,
        el.filterSpace,
        el.filterBatch,
        el.filterRatio,
      ].forEach((s) => (s.value = ""));
      el.statusTabs.querySelectorAll(".status-tab").forEach((b) => {
        b.classList.toggle("active", b.dataset.status === "all");
      });
      el.domainPills.querySelectorAll(".pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.domain === "");
      });
      renderGallery();
    });

    // Selection Dock Actions
    el.dockFilterSelectedBtn.addEventListener("click", () => {
      state.status = state.status === "selected" ? "all" : "selected";
      el.statusTabs.querySelectorAll(".status-tab").forEach((b) => {
        b.classList.toggle("active", b.dataset.status === state.status);
      });
      renderGallery();
    });

    el.dockCopyIdsBtn.addEventListener("click", () => {
      const items = getSelectedSceneObjects();
      if (!items.length) return;
      const lines = items.map(
        (s) => `${s.task_id}\t${s.space_zh}\t${s.style_zh}\t${s.image_rel_path}`
      );
      copyText(lines.join("\n"), `已复制 ${items.length} 张已选编号与本地原图路径`);
    });

    el.dockExportJsonBtn.addEventListener("click", exportSelectedJson);
    el.dockExportCsvBtn.addEventListener("click", exportSelectedCsv);

    let clearConfirmArmed = false;
    let clearConfirmTimer = null;
    el.dockClearBtn.addEventListener("click", () => {
      if (!clearConfirmArmed) {
        clearConfirmArmed = true;
        el.dockClearBtn.textContent = "确认清空?";
        clearTimeout(clearConfirmTimer);
        clearConfirmTimer = setTimeout(() => {
          clearConfirmArmed = false;
          el.dockClearBtn.textContent = "清空";
        }, 2500);
        return;
      }
      clearConfirmArmed = false;
      el.dockClearBtn.textContent = "清空";
      selectedIds.clear();
      saveSet(STORAGE_KEYS.selected, selectedIds);
      if (state.status === "selected") {
        state.status = "all";
        el.statusTabs.querySelectorAll(".status-tab").forEach((b) => {
          b.classList.toggle("active", b.dataset.status === "all");
        });
      }
      renderGallery();
      showToast("已清空选图清单");
    });

    // Lightbox Controls
    el.lbCloseBtn.addEventListener("click", closeLightbox);
    el.lbPrevBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      stepLightbox(-1);
    });
    el.lbNextBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      stepLightbox(1);
    });
    el.lbImg.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleLightboxZoom();
    });
    el.lbImgContainer.addEventListener("click", (e) => {
      if (e.target === el.lbImgContainer && !el.lbImgContainer.classList.contains("zoomed")) {
        closeLightbox();
      }
    });
    el.lbZoomBtn.addEventListener("click", toggleLightboxZoom);

    el.lbBackdropBtn.addEventListener("click", () => {
      prefs.darkBackdrop = !prefs.darkBackdrop;
      savePrefs();
      applyViewPrefs();
    });

    el.lbInfoToggleBtn.addEventListener("click", () => {
      prefs.drawerOpen = !prefs.drawerOpen;
      savePrefs();
      applyViewPrefs();
    });

    el.lbSelectBtn.addEventListener("click", () => {
      const scene = filteredScenes[activeLightboxIdx];
      if (scene) toggleSelect(scene.task_id);
    });

    el.lbExcludeBtn.addEventListener("click", () => {
      const scene = filteredScenes[activeLightboxIdx];
      if (scene) toggleExclude(scene.task_id);
    });

    el.copyOrigPathBtn.addEventListener("click", () => {
      const scene = filteredScenes[activeLightboxIdx];
      if (scene) copyText(scene.image_rel_path, "已复制本地原图路径");
    });

    el.copyPromptBtn.addEventListener("click", () => {
      const scene = filteredScenes[activeLightboxIdx];
      if (scene) copyText(scene.prompt_en, "已复制英文 Prompt");
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName) || "";
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (!el.lightbox.hidden) {
        if (e.key === "Escape") {
          e.preventDefault();
          closeLightbox();
        } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
          e.preventDefault();
          stepLightbox(-1);
        } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
          e.preventDefault();
          stepLightbox(1);
        } else if (e.key === "s" || e.key === "S" || e.key === " ") {
          e.preventDefault();
          const scene = filteredScenes[activeLightboxIdx];
          if (scene) toggleSelect(scene.task_id);
        } else if (e.key === "x" || e.key === "X") {
          e.preventDefault();
          const scene = filteredScenes[activeLightboxIdx];
          if (scene) toggleExclude(scene.task_id);
        } else if (e.key === "i" || e.key === "I") {
          e.preventDefault();
          prefs.drawerOpen = !prefs.drawerOpen;
          savePrefs();
          applyViewPrefs();
        }
        return;
      }

      if (!inInput && e.key === "/") {
        e.preventDefault();
        if (!prefs.filterBarOpen) {
          prefs.filterBarOpen = true;
          savePrefs();
          applyViewPrefs();
        }
        el.searchInput.focus();
      }
    });
  }

  populateFilters();
  applyViewPrefs();
  bindEvents();
  renderGallery();
})();
