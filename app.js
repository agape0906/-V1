(() => {
  const STORAGE_KEY = "recruit-tracker-pro.v1";
  const STATUS_OPTIONS = [
    { value: "applied", label: "応募" },
    { value: "screening", label: "書類選考" },
    { value: "interview", label: "面接中" },
    { value: "offer", label: "内定" },
    { value: "hired", label: "採用" },
    { value: "rejected", label: "不採用" },
    { value: "withdrawn", label: "辞退" }
  ];
  const PRIORITY_OPTIONS = [
    { value: "high", label: "高" },
    { value: "medium", label: "中" },
    { value: "low", label: "低" }
  ];
  const SOURCE_OPTIONS = ["求人媒体", "エージェント", "リファラル", "ダイレクト", "自社サイト", "その他"];
  const STATUS_SET = new Set(STATUS_OPTIONS.map((v) => v.value));
  const PRIORITY_SET = new Set(PRIORITY_OPTIONS.map((v) => v.value));
  const RESOLVED = new Set(["hired", "rejected", "withdrawn"]);
  const PRIORITY_ORDER = { high: 3, medium: 2, low: 1 };

  let state = createDefaultState();
  let toastTimer = null;

  function createDefaultState() {
    return {
      candidates: [],
      interviews: [],
      evaluations: [],
      settings: { companyName: "", monthlyTarget: 3, reminderDays: 5 },
      ui: { candidateStatusFilter: "all" }
    };
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  function parseDate(value) {
    if (!value || typeof value !== "string") return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T00:00:00`);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function safeDateValue(date) {
    return date ? date.getTime() : 0;
  }

  function formatDate(value) {
    const date = parseDate(value);
    if (!date) return "-";
    return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
  }

  function formatDateTime(value) {
    const date = parseDate(value);
    if (!date) return "-";
    return date.toLocaleString("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function toDateInputValue(value) {
    const date = parseDate(value);
    if (!date) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function toDatetimeLocalValue(value) {
    const date = parseDate(value);
    if (!date) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  function fromDatetimeLocalValue(value) {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function truncate(value, max = 90) {
    const text = String(value ?? "");
    return text.length > max ? `${text.slice(0, max)}...` : text;
  }

  function percent(num) {
    return `${Math.round(num)}%`;
  }

  function labelForStatus(status) {
    return STATUS_OPTIONS.find((v) => v.value === status)?.label || "未設定";
  }

  function labelForPriority(priority) {
    return PRIORITY_OPTIONS.find((v) => v.value === priority)?.label || "中";
  }

  function getPage() {
    return document.body?.dataset.page || "home";
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function normalizeState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== "object") return base;

    base.candidates = (Array.isArray(raw.candidates) ? raw.candidates : [])
      .map((v) => {
        if (!v || typeof v !== "object") return null;
        const name = String(v.name || "").trim();
        if (!name) return null;
        return {
          id: typeof v.id === "string" ? v.id : uid("cand"),
          name,
          kana: String(v.kana || ""),
          phone: String(v.phone || ""),
          email: String(v.email || ""),
          source: String(v.source || ""),
          status: STATUS_SET.has(v.status) ? v.status : "applied",
          priority: PRIORITY_SET.has(v.priority) ? v.priority : "medium",
          appliedAt: String(v.appliedAt || ""),
          hiredAt: String(v.hiredAt || ""),
          notes: String(v.notes || ""),
          createdAt: String(v.createdAt || nowIso()),
          updatedAt: String(v.updatedAt || nowIso())
        };
      })
      .filter(Boolean);

    const idSet = new Set(base.candidates.map((c) => c.id));

    base.interviews = (Array.isArray(raw.interviews) ? raw.interviews : [])
      .map((v) => {
        if (!v || typeof v !== "object" || !idSet.has(v.candidateId)) return null;
        return {
          id: typeof v.id === "string" ? v.id : uid("int"),
          candidateId: v.candidateId,
          scheduledAt: String(v.scheduledAt || ""),
          type: String(v.type || "一次"),
          interviewer: String(v.interviewer || ""),
          location: String(v.location || ""),
          result: String(v.result || "scheduled"),
          notes: String(v.notes || ""),
          createdAt: String(v.createdAt || nowIso()),
          updatedAt: String(v.updatedAt || nowIso())
        };
      })
      .filter(Boolean);

    base.evaluations = (Array.isArray(raw.evaluations) ? raw.evaluations : [])
      .map((v) => {
        if (!v || typeof v !== "object" || !idSet.has(v.candidateId)) return null;
        const skill = Math.min(5, Math.max(1, Number(v.skill) || 3));
        const communication = Math.min(5, Math.max(1, Number(v.communication) || 3));
        const culture = Math.min(5, Math.max(1, Number(v.culture) || 3));
        return {
          id: typeof v.id === "string" ? v.id : uid("eva"),
          candidateId: v.candidateId,
          skill,
          communication,
          culture,
          total: Number(v.total) || Number(((skill + communication + culture) / 3).toFixed(1)),
          comment: String(v.comment || ""),
          createdAt: String(v.createdAt || nowIso()),
          updatedAt: String(v.updatedAt || nowIso())
        };
      })
      .filter(Boolean);

    if (raw.settings && typeof raw.settings === "object") {
      base.settings.companyName = String(raw.settings.companyName || "");
      base.settings.monthlyTarget = Math.max(1, Number(raw.settings.monthlyTarget) || 3);
      base.settings.reminderDays = Math.max(1, Number(raw.settings.reminderDays) || 5);
    }
    if (raw.ui && typeof raw.ui === "object") {
      const filter = raw.ui.candidateStatusFilter;
      base.ui.candidateStatusFilter = filter === "all" || STATUS_SET.has(filter) ? filter : "all";
    }

    return base;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return normalizeState(JSON.parse(raw));
    } catch (_error) {
      return createDefaultState();
    }
  }

  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function activateNav() {
    const page = getPage();
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.page === page));
  }

  function findCandidate(id) {
    return state.candidates.find((c) => c.id === id) || null;
  }

  function candidateName(id) {
    return findCandidate(id)?.name || "削除済み候補者";
  }

  function emptyHtml(message) {
    return `<div class="empty-state">${escapeHtml(message)}</div>`;
  }

  function closeModal() {
    const root = document.getElementById("modal-root");
    if (root) root.innerHTML = "";
  }

  function openModal({ title, body, submitText, onSubmit }) {
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h2 class="modal-title">${escapeHtml(title)}</h2>
            <button type="button" class="modal-close" id="modal-close"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form id="modal-form">
            <div class="modal-body">${body}</div>
            <div class="modal-foot">
              <button type="button" class="btn btn-secondary" id="modal-cancel">キャンセル</button>
              <button type="submit" class="btn btn-primary">${submitText}</button>
            </div>
          </form>
        </div>
      </div>
    `;
    const backdrop = document.getElementById("modal-backdrop");
    document.getElementById("modal-close")?.addEventListener("click", closeModal);
    document.getElementById("modal-cancel")?.addEventListener("click", closeModal);
    backdrop?.addEventListener("click", (event) => {
      if (event.target === backdrop) closeModal();
    });
    document.getElementById("modal-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      onSubmit(new FormData(event.currentTarget));
    });
  }

  function metricData() {
    const now = new Date();
    const totalCandidates = state.candidates.length;
    const interviewIds = new Set(state.interviews.map((v) => v.candidateId));
    const interviewed = state.candidates.filter(
      (v) => interviewIds.has(v.id) || v.status === "interview" || v.status === "offer" || v.status === "hired"
    ).length;
    const offered = state.candidates.filter((v) => v.status === "offer" || v.status === "hired").length;
    const inProgress = state.candidates.filter((v) => !RESOLVED.has(v.status)).length;
    const interviewRate = totalCandidates ? (interviewed / totalCandidates) * 100 : 0;
    const offerRate = totalCandidates ? (offered / totalCandidates) * 100 : 0;
    const hiredThisMonth = state.candidates.filter((v) => {
      if (v.status !== "hired") return false;
      const d = parseDate(v.hiredAt || v.updatedAt);
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;

    const diffs = state.candidates
      .map((candidate) => {
        const applied = parseDate(candidate.appliedAt);
        if (!applied) return null;
        const firstInterview = state.interviews
          .filter((v) => v.candidateId === candidate.id && parseDate(v.scheduledAt))
          .sort((a, b) => safeDateValue(parseDate(a.scheduledAt)) - safeDateValue(parseDate(b.scheduledAt)))[0];
        if (!firstInterview) return null;
        const firstDate = parseDate(firstInterview.scheduledAt);
        const diff = Math.round((firstDate.getTime() - applied.getTime()) / (24 * 60 * 60 * 1000));
        return diff >= 0 ? diff : null;
      })
      .filter((v) => v !== null);
    const avgDays = diffs.length ? Number((diffs.reduce((sum, v) => sum + v, 0) / diffs.length).toFixed(1)) : null;
    const score = Math.min(100, Math.round(interviewRate * 0.55 + offerRate * 0.45));

    const upcomingInterviews = state.interviews
      .filter((v) => {
        const d = parseDate(v.scheduledAt);
        if (!d) return false;
        const delta = d.getTime() - now.getTime();
        return delta >= 0 && delta <= 7 * 24 * 60 * 60 * 1000;
      })
      .sort((a, b) => safeDateValue(parseDate(a.scheduledAt)) - safeDateValue(parseDate(b.scheduledAt)));

    const priorityCandidates = state.candidates
      .filter((v) => v.priority === "high" && !RESOLVED.has(v.status))
      .sort((a, b) => safeDateValue(parseDate(b.updatedAt)) - safeDateValue(parseDate(a.updatedAt)))
      .slice(0, 8);

    const sourceMap = {};
    state.candidates.forEach((candidate) => {
      const source = candidate.source || "未設定";
      if (!sourceMap[source]) sourceMap[source] = { source, applicants: 0, offers: 0, hired: 0 };
      sourceMap[source].applicants += 1;
      if (candidate.status === "offer" || candidate.status === "hired") sourceMap[source].offers += 1;
      if (candidate.status === "hired") sourceMap[source].hired += 1;
    });
    const sourceStats = Object.values(sourceMap).sort((a, b) => b.applicants - a.applicants);

    const monthlyMap = {};
    const monthlyLabels = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthlyMap[key] = 0;
      monthlyLabels.push(`${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    state.candidates.forEach((candidate) => {
      const d = parseDate(candidate.hiredAt);
      if (!d) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (Object.prototype.hasOwnProperty.call(monthlyMap, key)) monthlyMap[key] += 1;
    });
    const monthlyHires = monthlyLabels.map((label) => {
      const [year, month] = label.split("/");
      return { label, count: monthlyMap[`${year}-${month}`] || 0 };
    });

    const statusCounts = STATUS_OPTIONS.map((option) => ({
      label: option.label,
      count: state.candidates.filter((v) => v.status === option.value).length
    }));
    const evalAvg = state.evaluations.length
      ? Number((state.evaluations.reduce((sum, v) => sum + Number(v.total || 0), 0) / state.evaluations.length).toFixed(1))
      : null;

    return {
      totalCandidates,
      totalInterviews: state.interviews.length,
      offered,
      inProgress,
      interviewRate,
      offerRate,
      hiredThisMonth,
      avgDays,
      score,
      upcomingInterviews,
      priorityCandidates,
      sourceStats,
      monthlyHires,
      statusCounts,
      evalAvg
    };
  }

  function renderHome() {
    const metrics = metricData();
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(text);
    };

    setText("hero-total-candidates", metrics.totalCandidates);
    setText("hero-in-progress", metrics.inProgress);
    setText("hero-this-month", metrics.hiredThisMonth);
    setText("kpi-total-candidates", metrics.totalCandidates);
    setText("kpi-total-interviews", metrics.totalInterviews);
    setText("kpi-offered", metrics.offered);
    setText("kpi-this-month", metrics.hiredThisMonth);
    setText("summary-interview-rate", percent(metrics.interviewRate));
    setText("summary-offer-rate", percent(metrics.offerRate));
    setText("progress-score", metrics.score);
    setText("kpi-total-interviews-foot", `面接化率 ${percent(metrics.interviewRate)}`);
    setText("kpi-offered-foot", `内定率 ${percent(metrics.offerRate)}`);
    setText("kpi-this-month-foot", `目標 ${state.settings.monthlyTarget || 3}件`);
    setText("summary-days-to-interview", metrics.avgDays === null ? "-" : `${metrics.avgDays}日`);

    const ring = document.getElementById("progress-ring");
    if (ring) ring.style.background = `conic-gradient(var(--brand) ${metrics.score}%, #d8e1ea 0)`;

    const interviewsEl = document.getElementById("dashboard-upcoming-interviews");
    if (interviewsEl) {
      interviewsEl.innerHTML = !metrics.upcomingInterviews.length
        ? emptyHtml("直近7日間に予定された面接はありません。")
        : `<div class="simple-list">${metrics.upcomingInterviews
            .map(
              (v) => `
              <div class="list-item">
                <div>
                  <p class="list-title">${escapeHtml(candidateName(v.candidateId))} / ${escapeHtml(v.type || "面接")}</p>
                  <div class="list-meta">${formatDateTime(v.scheduledAt)} ・ ${escapeHtml(v.interviewer || "面接官未設定")}</div>
                </div>
                <a class="btn btn-soft btn-sm" href="./interviews.html">詳細</a>
              </div>`
            )
            .join("")}</div>`;
    }

    const priorityEl = document.getElementById("dashboard-priority-list");
    if (priorityEl) {
      priorityEl.innerHTML = !metrics.priorityCandidates.length
        ? emptyHtml("優先フォロー対象はありません。")
        : `<div class="simple-list">${metrics.priorityCandidates
            .map(
              (v) => `
              <div class="list-item">
                <div>
                  <p class="list-title">${escapeHtml(v.name)}</p>
                  <div class="list-meta">${escapeHtml(labelForStatus(v.status))} ・ 更新: ${formatDateTime(v.updatedAt)}</div>
                </div>
                <button class="btn btn-soft btn-sm" type="button" onclick="App.openCandidateModal('${v.id}')">編集</button>
              </div>`
            )
            .join("")}</div>`;
    }
  }

  function renderStatusFilters() {
    const el = document.getElementById("status-filters");
    if (!el) return;
    const counts = { all: state.candidates.length };
    STATUS_OPTIONS.forEach((v) => (counts[v.value] = 0));
    state.candidates.forEach((v) => {
      if (Object.prototype.hasOwnProperty.call(counts, v.status)) counts[v.status] += 1;
    });
    const current = state.ui.candidateStatusFilter || "all";
    const chips = [{ value: "all", label: "すべて" }, ...STATUS_OPTIONS]
      .map((v) => {
        const active = v.value === current ? "active" : "";
        return `<button class="chip ${active}" type="button" onclick="App.setCandidateStatusFilter('${v.value}')">${escapeHtml(
          v.label
        )} (${counts[v.value] || 0})</button>`;
      })
      .join("");
    el.innerHTML = chips;
  }

  function renderCandidates() {
    const container = document.getElementById("candidates-list");
    if (!container) return;
    renderStatusFilters();

    const query = (document.getElementById("candidate-search")?.value || "").trim().toLowerCase();
    const sort = document.getElementById("candidate-sort")?.value || "updated_desc";
    const filter = state.ui.candidateStatusFilter || "all";
    const list = state.candidates
      .filter((v) => {
        if (filter !== "all" && v.status !== filter) return false;
        if (!query) return true;
        const text = [v.name, v.kana, v.phone, v.email, v.notes].join(" ").toLowerCase();
        return text.includes(query);
      })
      .sort((a, b) => {
        if (sort === "name_asc") return a.name.localeCompare(b.name, "ja");
        if (sort === "created_desc") return safeDateValue(parseDate(b.createdAt)) - safeDateValue(parseDate(a.createdAt));
        if (sort === "priority_desc") {
          const p = (PRIORITY_ORDER[b.priority] || 0) - (PRIORITY_ORDER[a.priority] || 0);
          if (p !== 0) return p;
        }
        return safeDateValue(parseDate(b.updatedAt)) - safeDateValue(parseDate(a.updatedAt));
      });

    if (!list.length) {
      container.innerHTML = emptyHtml("条件に一致する候補者がいません。");
      return;
    }

    container.innerHTML = list
      .map(
        (v) => `
        <article class="candidate-card">
          <div class="candidate-header">
            <div>
              <h3 class="candidate-name">${escapeHtml(v.name)}</h3>
              <div class="candidate-meta">${escapeHtml(v.kana || "")}</div>
            </div>
            <div class="badge-row">
              <span class="badge status-${escapeHtml(v.status)}">${escapeHtml(labelForStatus(v.status))}</span>
              <span class="badge priority-${escapeHtml(v.priority)}">優先: ${escapeHtml(labelForPriority(v.priority))}</span>
            </div>
          </div>
          <div class="candidate-meta">
            電話: ${escapeHtml(v.phone || "-")}<br>
            メール: ${escapeHtml(v.email || "-")}<br>
            ソース: ${escapeHtml(v.source || "未設定")}<br>
            応募日: ${formatDate(v.appliedAt)} / 更新: ${formatDateTime(v.updatedAt)}
          </div>
          ${v.notes ? `<div class="candidate-meta">備考: ${escapeHtml(truncate(v.notes))}</div>` : ""}
          <div class="candidate-actions">
            <button class="btn btn-soft btn-sm" type="button" onclick="App.openCandidateModal('${v.id}')"><i class="fa-solid fa-pen"></i>編集</button>
            <button class="btn btn-soft btn-sm" type="button" onclick="App.openInterviewModal('${v.id}')"><i class="fa-solid fa-calendar-plus"></i>面接</button>
            <button class="btn btn-soft btn-sm" type="button" onclick="App.openEvaluationModal('${v.id}')"><i class="fa-solid fa-star"></i>評価</button>
            <button class="btn btn-danger btn-sm" type="button" onclick="App.deleteCandidate('${v.id}')"><i class="fa-solid fa-trash"></i>削除</button>
          </div>
        </article>`
      )
      .join("");
  }

  function renderInterviews() {
    const container = document.getElementById("interviews-list");
    if (!container) return;
    if (!state.interviews.length) {
      container.innerHTML = emptyHtml("面接はまだ登録されていません。");
      return;
    }
    const resultMap = {
      scheduled: { label: "予定", className: "status-screening" },
      pass: { label: "通過", className: "status-hired" },
      fail: { label: "見送り", className: "status-rejected" },
      hold: { label: "保留", className: "status-interview" }
    };
    const list = [...state.interviews].sort(
      (a, b) => safeDateValue(parseDate(a.scheduledAt)) - safeDateValue(parseDate(b.scheduledAt))
    );
    container.innerHTML = `<div class="simple-list">${list
      .map((v) => {
        const result = resultMap[v.result] || resultMap.scheduled;
        return `
          <div class="list-item">
            <div>
              <p class="list-title">${escapeHtml(candidateName(v.candidateId))} / ${escapeHtml(v.type || "面接")}</p>
              <div class="list-meta">${formatDateTime(v.scheduledAt)} ・ 面接官: ${escapeHtml(v.interviewer || "未設定")} ・ 場所: ${escapeHtml(v.location || "未設定")}</div>
              ${v.notes ? `<div class="list-meta">メモ: ${escapeHtml(truncate(v.notes))}</div>` : ""}
            </div>
            <div class="list-actions">
              <span class="badge ${result.className}">${result.label}</span>
              <button class="btn btn-soft btn-sm" type="button" onclick="App.openInterviewModal('${v.candidateId}','${v.id}')">編集</button>
              <button class="btn btn-danger btn-sm" type="button" onclick="App.deleteInterview('${v.id}')">削除</button>
            </div>
          </div>`;
      })
      .join("")}</div>`;
  }

  function renderEvaluations() {
    const container = document.getElementById("evaluations-list");
    if (!container) return;
    if (!state.evaluations.length) {
      container.innerHTML = emptyHtml("評価はまだ登録されていません。");
      return;
    }
    const list = [...state.evaluations].sort(
      (a, b) => safeDateValue(parseDate(b.updatedAt)) - safeDateValue(parseDate(a.updatedAt))
    );
    container.innerHTML = `<div class="simple-list">${list
      .map(
        (v) => `
        <div class="list-item">
          <div>
            <p class="list-title">${escapeHtml(candidateName(v.candidateId))} / 総合 ${Number(v.total || 0).toFixed(1)}</p>
            <div class="list-meta">スキル ${v.skill} / コミュ力 ${v.communication} / 文化適合 ${v.culture}</div>
            ${v.comment ? `<div class="list-meta">${escapeHtml(truncate(v.comment))}</div>` : ""}
          </div>
          <div class="list-actions">
            <button class="btn btn-soft btn-sm" type="button" onclick="App.openEvaluationModal('${v.candidateId}','${v.id}')">編集</button>
            <button class="btn btn-danger btn-sm" type="button" onclick="App.deleteEvaluation('${v.id}')">削除</button>
          </div>
        </div>`
      )
      .join("")}</div>`;
  }

  function renderAnalytics() {
    const m = metricData();
    const put = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(text);
    };
    put("ana-total-candidates", m.totalCandidates);
    put("ana-interview-rate", percent(m.interviewRate));
    put("ana-offer-rate", percent(m.offerRate));
    put("ana-evaluation-average", m.evalAvg === null ? "-" : `${m.evalAvg.toFixed(1)} / 5`);

    const monthlyEl = document.getElementById("monthly-chart");
    if (monthlyEl) {
      const max = Math.max(...m.monthlyHires.map((v) => v.count), 1);
      monthlyEl.innerHTML = m.monthlyHires
        .map((v) => {
          const width = Math.round((v.count / max) * 100);
          return `<div class="bar-item"><span>${escapeHtml(v.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div><strong>${v.count}</strong></div>`;
        })
        .join("");
    }

    const statusEl = document.getElementById("status-chart");
    if (statusEl) {
      const max = Math.max(...m.statusCounts.map((v) => v.count), 1);
      statusEl.innerHTML = m.statusCounts
        .map((v) => {
          const width = Math.round((v.count / max) * 100);
          return `<div class="status-row"><span>${escapeHtml(v.label)}</span><div class="status-track"><div class="status-fill" style="width:${width}%"></div></div><strong>${v.count}</strong></div>`;
        })
        .join("");
    }

    const tableEl = document.getElementById("source-table-body");
    if (tableEl) {
      tableEl.innerHTML = !m.sourceStats.length
        ? `<tr><td colspan="5">データがありません</td></tr>`
        : m.sourceStats
            .map((v) => {
              const rate = v.applicants ? Math.round((v.hired / v.applicants) * 100) : 0;
              return `<tr><td>${escapeHtml(v.source)}</td><td>${v.applicants}</td><td>${v.offers}</td><td>${v.hired}</td><td>${rate}%</td></tr>`;
            })
            .join("");
    }
  }

  function renderSettings() {
    const form = document.getElementById("settings-form");
    const company = document.getElementById("settings-company-name");
    const target = document.getElementById("settings-monthly-target");
    const reminder = document.getElementById("settings-reminder-days");
    const summary = document.getElementById("settings-data-summary");

    if (company) company.value = state.settings.companyName || "";
    if (target) target.value = String(state.settings.monthlyTarget || 3);
    if (reminder) reminder.value = String(state.settings.reminderDays || 5);

    if (summary) {
      const last = [
        ...state.candidates.map((v) => v.updatedAt),
        ...state.interviews.map((v) => v.updatedAt),
        ...state.evaluations.map((v) => v.updatedAt)
      ]
        .map(parseDate)
        .filter(Boolean)
        .sort((a, b) => b.getTime() - a.getTime())[0];
      summary.textContent = `候補者 ${state.candidates.length}件 / 面接 ${state.interviews.length}件 / 評価 ${state.evaluations.length}件 / 最終更新: ${
        last ? formatDateTime(last.toISOString()) : "-"
      }`;
    }

    if (form && form.dataset.bound !== "1") {
      form.dataset.bound = "1";
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        state.settings.companyName = String(company?.value || "").trim();
        state.settings.monthlyTarget = Math.max(1, Number(target?.value) || 3);
        state.settings.reminderDays = Math.max(1, Number(reminder?.value) || 5);
        saveState();
        renderSettings();
        showToast("設定を保存しました。");
      });
    }
  }

  function renderPage() {
    const page = getPage();
    if (page === "home") return renderHome();
    if (page === "candidates") return renderCandidates();
    if (page === "interviews") return renderInterviews();
    if (page === "evaluation") return renderEvaluations();
    if (page === "analytics") return renderAnalytics();
    if (page === "settings") return renderSettings();
  }

  function openCandidateModal(candidateId) {
    const current = candidateId ? findCandidate(candidateId) : null;
    const sourceOptions = SOURCE_OPTIONS.map((v) => {
      const selected = current?.source === v ? "selected" : "";
      return `<option value="${escapeHtml(v)}" ${selected}>${escapeHtml(v)}</option>`;
    }).join("");
    const statusOptions = STATUS_OPTIONS.map((v) => {
      const selected = (current?.status || "applied") === v.value ? "selected" : "";
      return `<option value="${v.value}" ${selected}>${escapeHtml(v.label)}</option>`;
    }).join("");
    const priorityOptions = PRIORITY_OPTIONS.map((v) => {
      const selected = (current?.priority || "medium") === v.value ? "selected" : "";
      return `<option value="${v.value}" ${selected}>${escapeHtml(v.label)}</option>`;
    }).join("");

    openModal({
      title: current ? "候補者を編集" : "候補者を追加",
      submitText: current ? "更新する" : "追加する",
      body: `
        <div class="form-grid">
          <label class="form-row"><span class="form-label">氏名 *</span><input class="form-input" name="name" required value="${escapeHtml(current?.name || "")}"></label>
          <label class="form-row"><span class="form-label">フリガナ</span><input class="form-input" name="kana" value="${escapeHtml(current?.kana || "")}"></label>
          <label class="form-row"><span class="form-label">電話番号</span><input class="form-input" name="phone" value="${escapeHtml(current?.phone || "")}"></label>
          <label class="form-row"><span class="form-label">メール</span><input class="form-input" type="email" name="email" value="${escapeHtml(current?.email || "")}"></label>
          <label class="form-row"><span class="form-label">採用ソース</span><select class="form-select" name="source"><option value="">未設定</option>${sourceOptions}</select></label>
          <label class="form-row"><span class="form-label">ステータス</span><select class="form-select" name="status">${statusOptions}</select></label>
          <label class="form-row"><span class="form-label">優先度</span><select class="form-select" name="priority">${priorityOptions}</select></label>
          <label class="form-row"><span class="form-label">応募日</span><input class="form-input" type="date" name="appliedAt" value="${toDateInputValue(current?.appliedAt)}"></label>
          <label class="form-row full"><span class="form-label">採用日</span><input class="form-input" type="date" name="hiredAt" value="${toDateInputValue(current?.hiredAt)}"></label>
          <label class="form-row full"><span class="form-label">備考</span><textarea class="form-textarea" name="notes">${escapeHtml(current?.notes || "")}</textarea></label>
        </div>
      `,
      onSubmit: (formData) => {
        const name = String(formData.get("name") || "").trim();
        if (!name) {
          showToast("氏名は必須です。");
          return;
        }
        const next = current || { id: uid("cand"), createdAt: nowIso() };
        next.name = name;
        next.kana = String(formData.get("kana") || "").trim();
        next.phone = String(formData.get("phone") || "").trim();
        next.email = String(formData.get("email") || "").trim();
        next.source = String(formData.get("source") || "").trim();
        next.status = STATUS_SET.has(formData.get("status")) ? formData.get("status") : "applied";
        next.priority = PRIORITY_SET.has(formData.get("priority")) ? formData.get("priority") : "medium";
        next.appliedAt = String(formData.get("appliedAt") || "");
        next.hiredAt = String(formData.get("hiredAt") || "");
        next.notes = String(formData.get("notes") || "").trim();
        next.updatedAt = nowIso();
        if (next.status === "hired" && !next.hiredAt) next.hiredAt = toDateInputValue(nowIso());
        if (!current) state.candidates.push(next);
        saveState();
        closeModal();
        renderPage();
        showToast(current ? "候補者を更新しました。" : "候補者を追加しました。");
      }
    });
  }

  function deleteCandidate(candidateId) {
    const candidate = findCandidate(candidateId);
    if (!candidate) return;
    if (!window.confirm(`${candidate.name} を削除しますか？関連データも削除されます。`)) return;
    state.candidates = state.candidates.filter((v) => v.id !== candidateId);
    state.interviews = state.interviews.filter((v) => v.candidateId !== candidateId);
    state.evaluations = state.evaluations.filter((v) => v.candidateId !== candidateId);
    saveState();
    renderPage();
    showToast("候補者を削除しました。");
  }

  function openInterviewModal(prefilledCandidateId = "", interviewId = "") {
    if (!state.candidates.length) {
      showToast("先に候補者を追加してください。");
      openCandidateModal();
      return;
    }
    const current = interviewId ? state.interviews.find((v) => v.id === interviewId) : null;
    const defaultCandidateId = current?.candidateId || prefilledCandidateId || state.candidates[0].id;
    const candidateOptions = [...state.candidates]
      .sort((a, b) => a.name.localeCompare(b.name, "ja"))
      .map((v) => `<option value="${v.id}" ${v.id === defaultCandidateId ? "selected" : ""}>${escapeHtml(v.name)}</option>`)
      .join("");
    const resultOptions = [
      { value: "scheduled", label: "予定" },
      { value: "pass", label: "通過" },
      { value: "fail", label: "見送り" },
      { value: "hold", label: "保留" }
    ]
      .map((v) => `<option value="${v.value}" ${(current?.result || "scheduled") === v.value ? "selected" : ""}>${v.label}</option>`)
      .join("");
    const typeOptions = ["一次", "二次", "最終", "カジュアル面談"]
      .map((v) => `<option value="${escapeHtml(v)}" ${(current?.type || "一次") === v ? "selected" : ""}>${escapeHtml(v)}</option>`)
      .join("");

    openModal({
      title: current ? "面接を編集" : "面接を追加",
      submitText: current ? "更新する" : "追加する",
      body: `
        <div class="form-grid">
          <label class="form-row"><span class="form-label">候補者 *</span><select class="form-select" name="candidateId" required>${candidateOptions}</select></label>
          <label class="form-row"><span class="form-label">日時 *</span><input class="form-input" type="datetime-local" name="scheduledAt" required value="${toDatetimeLocalValue(current?.scheduledAt || nowIso())}"></label>
          <label class="form-row"><span class="form-label">区分</span><select class="form-select" name="type">${typeOptions}</select></label>
          <label class="form-row"><span class="form-label">結果</span><select class="form-select" name="result">${resultOptions}</select></label>
          <label class="form-row"><span class="form-label">面接官</span><input class="form-input" name="interviewer" value="${escapeHtml(current?.interviewer || "")}"></label>
          <label class="form-row"><span class="form-label">場所 / URL</span><input class="form-input" name="location" value="${escapeHtml(current?.location || "")}"></label>
          <label class="form-row full"><span class="form-label">メモ</span><textarea class="form-textarea" name="notes">${escapeHtml(current?.notes || "")}</textarea></label>
        </div>
      `,
      onSubmit: (formData) => {
        const candidateId = String(formData.get("candidateId") || "");
        const scheduledAt = fromDatetimeLocalValue(String(formData.get("scheduledAt") || ""));
        if (!candidateId || !scheduledAt) {
          showToast("候補者と日時は必須です。");
          return;
        }
        const next = current || { id: uid("int"), createdAt: nowIso() };
        next.candidateId = candidateId;
        next.scheduledAt = scheduledAt;
        next.type = String(formData.get("type") || "一次");
        next.result = String(formData.get("result") || "scheduled");
        next.interviewer = String(formData.get("interviewer") || "").trim();
        next.location = String(formData.get("location") || "").trim();
        next.notes = String(formData.get("notes") || "").trim();
        next.updatedAt = nowIso();
        if (!current) state.interviews.push(next);

        const candidate = findCandidate(candidateId);
        if (candidate) {
          if (next.result === "fail") candidate.status = "rejected";
          else if (!RESOLVED.has(candidate.status)) candidate.status = "interview";
          candidate.updatedAt = nowIso();
        }

        saveState();
        closeModal();
        renderPage();
        showToast(current ? "面接を更新しました。" : "面接を追加しました。");
      }
    });
  }

  function deleteInterview(interviewId) {
    if (!window.confirm("この面接データを削除しますか？")) return;
    state.interviews = state.interviews.filter((v) => v.id !== interviewId);
    saveState();
    renderPage();
    showToast("面接データを削除しました。");
  }

  function openEvaluationModal(prefilledCandidateId = "", evaluationId = "") {
    if (!state.candidates.length) {
      showToast("先に候補者を追加してください。");
      openCandidateModal();
      return;
    }
    const current = evaluationId ? state.evaluations.find((v) => v.id === evaluationId) : null;
    const defaultCandidateId = current?.candidateId || prefilledCandidateId || state.candidates[0].id;
    const candidateOptions = [...state.candidates]
      .sort((a, b) => a.name.localeCompare(b.name, "ja"))
      .map((v) => `<option value="${v.id}" ${v.id === defaultCandidateId ? "selected" : ""}>${escapeHtml(v.name)}</option>`)
      .join("");

    openModal({
      title: current ? "評価を編集" : "評価を追加",
      submitText: current ? "更新する" : "追加する",
      body: `
        <div class="form-grid">
          <label class="form-row full"><span class="form-label">候補者 *</span><select class="form-select" name="candidateId" required>${candidateOptions}</select></label>
          <label class="form-row"><span class="form-label">スキル (1-5)</span><input class="form-input" type="number" min="1" max="5" name="skill" value="${current?.skill || 3}"></label>
          <label class="form-row"><span class="form-label">コミュニケーション (1-5)</span><input class="form-input" type="number" min="1" max="5" name="communication" value="${current?.communication || 3}"></label>
          <label class="form-row"><span class="form-label">カルチャーフィット (1-5)</span><input class="form-input" type="number" min="1" max="5" name="culture" value="${current?.culture || 3}"></label>
          <div></div>
          <label class="form-row full"><span class="form-label">コメント</span><textarea class="form-textarea" name="comment">${escapeHtml(current?.comment || "")}</textarea></label>
        </div>
      `,
      onSubmit: (formData) => {
        const candidateId = String(formData.get("candidateId") || "");
        if (!candidateId) {
          showToast("候補者を選択してください。");
          return;
        }
        const skill = Math.min(5, Math.max(1, Number(formData.get("skill")) || 3));
        const communication = Math.min(5, Math.max(1, Number(formData.get("communication")) || 3));
        const culture = Math.min(5, Math.max(1, Number(formData.get("culture")) || 3));
        const next = current || { id: uid("eva"), createdAt: nowIso() };
        next.candidateId = candidateId;
        next.skill = skill;
        next.communication = communication;
        next.culture = culture;
        next.total = Number(((skill + communication + culture) / 3).toFixed(1));
        next.comment = String(formData.get("comment") || "").trim();
        next.updatedAt = nowIso();
        if (!current) state.evaluations.push(next);
        const candidate = findCandidate(candidateId);
        if (candidate) candidate.updatedAt = nowIso();
        saveState();
        closeModal();
        renderPage();
        showToast(current ? "評価を更新しました。" : "評価を追加しました。");
      }
    });
  }

  function deleteEvaluation(evaluationId) {
    if (!window.confirm("この評価データを削除しますか？")) return;
    state.evaluations = state.evaluations.filter((v) => v.id !== evaluationId);
    saveState();
    renderPage();
    showToast("評価データを削除しました。");
  }

  function setCandidateStatusFilter(value) {
    state.ui.candidateStatusFilter = value === "all" || STATUS_SET.has(value) ? value : "all";
    saveState();
    renderCandidates();
  }

  function clearCandidateFilters() {
    const search = document.getElementById("candidate-search");
    const sort = document.getElementById("candidate-sort");
    if (search) search.value = "";
    if (sort) sort.value = "updated_desc";
    state.ui.candidateStatusFilter = "all";
    saveState();
    renderCandidates();
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recruit-tracker-pro-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("JSONをエクスポートしました。");
  }

  function importJSON(event) {
    const input = event?.target;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        state = normalizeState(JSON.parse(String(reader.result || "{}")));
        saveState();
        renderPage();
        showToast("JSONを読み込みました。");
      } catch (_error) {
        showToast("JSONの読み込みに失敗しました。");
      }
      if (input) input.value = "";
    };
    reader.readAsText(file);
  }

  function seedSampleData() {
    if (state.candidates.length && !window.confirm("既存データがあります。サンプルデータで上書きしますか？")) return;
    const now = new Date();
    const dateStr = (offsetDays) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const iso = (offsetDays, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, hour, 0, 0).toISOString();
    state = normalizeState({
      candidates: [
        { id: "cand_1", name: "山田 太郎", kana: "ヤマダ タロウ", phone: "090-1111-2222", email: "yamada@example.com", source: "求人媒体", status: "interview", priority: "high", appliedAt: dateStr(-18), notes: "バックエンド経験5年", createdAt: iso(-18, 10), updatedAt: iso(-1, 15) },
        { id: "cand_2", name: "佐藤 花子", kana: "サトウ ハナコ", phone: "080-3333-4444", email: "sato@example.com", source: "エージェント", status: "offer", priority: "high", appliedAt: dateStr(-24), notes: "PM経験あり", createdAt: iso(-24, 11), updatedAt: iso(-2, 11) },
        { id: "cand_3", name: "鈴木 一郎", kana: "スズキ イチロウ", phone: "070-5555-6666", email: "suzuki@example.com", source: "リファラル", status: "hired", priority: "medium", appliedAt: dateStr(-40), hiredAt: dateStr(-5), notes: "SRE経験", createdAt: iso(-40, 12), updatedAt: iso(-5, 10) },
        { id: "cand_4", name: "田中 美咲", kana: "タナカ ミサキ", phone: "090-7777-8888", email: "tanaka@example.com", source: "ダイレクト", status: "screening", priority: "medium", appliedAt: dateStr(-7), notes: "UIデザイナー", createdAt: iso(-7, 16), updatedAt: iso(-2, 9) },
        { id: "cand_5", name: "高橋 健", kana: "タカハシ ケン", phone: "080-9999-0000", email: "takahashi@example.com", source: "自社サイト", status: "applied", priority: "low", appliedAt: dateStr(-2), notes: "", createdAt: iso(-2, 14), updatedAt: iso(-2, 14) }
      ],
      interviews: [
        { id: "int_1", candidateId: "cand_1", scheduledAt: iso(1, 14), type: "二次", interviewer: "開発部長", location: "オンライン", result: "scheduled", notes: "設計課題のディスカッション", createdAt: iso(-2, 10), updatedAt: iso(-1, 12) },
        { id: "int_2", candidateId: "cand_2", scheduledAt: iso(3, 11), type: "最終", interviewer: "CTO", location: "本社", result: "scheduled", notes: "オファー条件確認", createdAt: iso(-3, 10), updatedAt: iso(-2, 12) }
      ],
      evaluations: [
        { id: "eva_1", candidateId: "cand_1", skill: 4, communication: 4, culture: 4, total: 4.0, comment: "課題解決力が高い。", createdAt: iso(-5, 18), updatedAt: iso(-5, 18) },
        { id: "eva_2", candidateId: "cand_2", skill: 5, communication: 4, culture: 4, total: 4.3, comment: "リーダー経験豊富。", createdAt: iso(-7, 19), updatedAt: iso(-7, 19) }
      ],
      settings: { companyName: "サンプル株式会社", monthlyTarget: 4, reminderDays: 5 },
      ui: { candidateStatusFilter: "all" }
    });
    saveState();
    renderPage();
    showToast("サンプルデータを投入しました。");
  }

  function resetAllData() {
    if (!window.confirm("全データを初期化します。よろしいですか？")) return;
    state = createDefaultState();
    saveState();
    renderPage();
    showToast("データを初期化しました。");
  }

  function init() {
    state = loadState();
    activateNav();
    renderPage();
  }

  const App = {
    init,
    closeModal,
    renderCandidates,
    clearCandidateFilters,
    setCandidateStatusFilter,
    openCandidateModal,
    deleteCandidate,
    openInterviewModal,
    deleteInterview,
    openEvaluationModal,
    deleteEvaluation,
    exportJSON,
    importJSON,
    seedSampleData,
    resetAllData
  };

  window.App = App;
  document.addEventListener("DOMContentLoaded", init);
})();
