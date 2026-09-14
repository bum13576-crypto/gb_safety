/* ============================================================
   안전본부 — 접수 대장 (요약 카드 · 위험등급 추이 · 목록)

   메인 관리자 화면(admin.html)과 서브 관리자 화면(manager.html)이
   같은 코드를 씁니다. 두 곳에 복사해 두면 한쪽만 고쳐져 어긋납니다.

   기업을 갈라내는 일은 여기서 하지 않습니다. 구글 쪽에서 이미
   그 사람 기업 줄만 보내주기 때문에, 여기 도착한 자료는 전부 보여도 됩니다.
   ============================================================ */

const BOARD = (function () {
  "use strict";

  const STATUS_OPEN = "접수";
  const STATUS_DONE = "개선 완료";

  // 신고유형 표시 순서입니다. 여기 없는 유형은 뒤에 붙습니다.
  const TYPE_ORDER = ["아차사고", "시설개선", "안전개선제안"];

  // 등급 색은 신고 폼의 A·B·C 색을 그대로 씁니다.
  const GRADES = [
    { key: "A", label: "A · 즉시" },
    { key: "B", label: "B · 계획" },
    { key: "C", label: "C · 개선" },
    { key: "", label: "등급없음" },
  ];

  const TREND_DAYS = 30;

  function init(opts) {
    const showCompany = !!(opts && opts.showCompany);
    const cols = showCompany ? 8 : 7;

    const el = {};
    [
      "state", "state-text", "retry", "board", "updated", "reload",
      "sum-week", "sum-week-range", "sum-types", "sum-open", "sum-open-note",
      "trend", "trend-axis", "trend-legend", "trend-range",
      "rows", "empty", "company-filter",
    ].forEach((k) => {
      el[k] = document.querySelector("[data-" + k + "]");
    });

    let reports = [];
    let filter = "all";
    let onlyCompany = "";

    /* ---------- 불러오기 ---------- */

    function load() {
      showState("접수 대장을 불러오는 중입니다.", false);
      if (el.reload) el.reload.disabled = true;

      AUTH.callAuth(
        { action: "list" },
        function (res) {
          if (el.reload) el.reload.disabled = false;
          if (!res.ok) return showState(res.error || "불러오지 못했습니다.", true);

          reports = (res.rows || []).slice().sort(byNewest);
          el.state.hidden = true;
          el.board.hidden = false;
          if (el.updated) el.updated.textContent = nowLabel() + " 기준";
          fillCompanyFilter();
          renderAll();
        },
        function (msg) {
          if (el.reload) el.reload.disabled = false;
          showState(msg, true);
        }
      );
    }

    function showState(message, failed) {
      el.state.hidden = false;
      el["state-text"].textContent = message;
      el["state-text"].classList.toggle("admin-state-fail", !!failed);
      if (el.retry) el.retry.hidden = !failed;
      if (failed) el.board.hidden = true;
    }

    function byNewest(a, b) {
      return String(b.submittedAt).localeCompare(String(a.submittedAt));
    }

    /* ---------- 기업 거르기 (메인 관리자 화면에만 있습니다) ---------- */

    function fillCompanyFilter() {
      if (!el["company-filter"]) return;

      const seen = {};
      reports.forEach((r) => {
        if (r.company) seen[r.company] = r.companyName || r.company;
      });
      const codes = Object.keys(seen).sort();

      el["company-filter"].innerHTML =
        '<option value="">기업 전체</option>' +
        codes
          .map(
            (c) =>
              '<option value="' + escapeHtml(c) + '"' +
              (onlyCompany === c ? " selected" : "") +
              ">" + escapeHtml(seen[c]) + "</option>"
          )
          .join("");
    }

    function scoped() {
      return onlyCompany
        ? reports.filter((r) => r.company === onlyCompany)
        : reports;
    }

    /* ---------- 그리기 ---------- */

    function renderAll() {
      renderCards();
      renderTrend();
      renderRows();
    }

    /* ---------- 요약 카드 ---------- */

    function renderCards() {
      const list = scoped();
      const monday = weekStart();

      el["sum-week"].textContent = list
        .filter((r) => dateOf(r) >= monday)
        .length.toLocaleString("ko-KR");
      el["sum-week-range"].textContent = shortDate(monday) + " 월요일부터";

      const counts = {};
      list.forEach((r) => {
        const key = r.type || "기타";
        counts[key] = (counts[key] || 0) + 1;
      });

      const names = TYPE_ORDER.filter((t) => t in counts).concat(
        Object.keys(counts).filter((t) => TYPE_ORDER.indexOf(t) === -1)
      );

      el["sum-types"].innerHTML = names.length
        ? names
            .map(
              (name) =>
                '<li><span class="admin-breakdown-name">' +
                escapeHtml(name) +
                '</span><span class="admin-breakdown-count">' +
                counts[name].toLocaleString("ko-KR") +
                "</span></li>"
            )
            .join("")
        : '<li class="admin-breakdown-none">아직 접수된 신고가 없습니다.</li>';

      const open = list.filter(isOpen);
      el["sum-open"].textContent = open.length.toLocaleString("ko-KR");

      const openA = open.filter((r) => r.grade === "A").length;
      el["sum-open-note"].textContent = openA
        ? "그중 A등급 " + openA + "건"
        : list.length
        ? "A등급 미개선 없음"
        : "";
    }

    function isOpen(r) {
      return r.status !== STATUS_DONE;
    }

    /* ---------- 추이 그래프 ---------- */

    function renderTrend() {
      if (!el.trend) return;
      const list = scoped();
      const days = [];
      const today = midnight(new Date());

      for (let i = TREND_DAYS - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        days.push({ date: d, key: dayKey(d), counts: {}, total: 0 });
      }

      const index = {};
      days.forEach((d) => (index[d.key] = d));

      list.forEach((r) => {
        const slot = index[dayKey(dateOf(r))];
        if (!slot) return;
        const g = GRADES.some((x) => x.key === r.grade) ? r.grade : "";
        slot.counts[g] = (slot.counts[g] || 0) + 1;
        slot.total++;
      });

      const peak = Math.max(1, ...days.map((d) => d.total));

      el.trend.innerHTML = days
        .map((d) => {
          const stack = GRADES.filter((g) => d.counts[g.key])
            .map(
              (g) =>
                '<span class="trend-seg" data-grade="' +
                (g.key || "none") +
                '" style="--h:' +
                ((d.counts[g.key] / peak) * 100).toFixed(2) +
                '%"></span>'
            )
            .join("");

          return (
            '<div class="trend-day" title="' +
            escapeHtml(dayTitle(d)) +
            '"><span class="trend-stack">' +
            stack +
            "</span></div>"
          );
        })
        .join("");

      /* 눈금 날짜를 30개 다 적으면 겹칩니다. 일주일 간격으로만 남기되,
         오늘부터 거꾸로 세어야 맨 끝 두 개가 붙지 않습니다. */
      const last = days.length - 1;
      el["trend-axis"].innerHTML = days
        .map((d, i) =>
          (last - i) % 7 === 0
            ? '<span class="trend-tick" style="left:' +
              (((i + 0.5) / days.length) * 100).toFixed(2) +
              '%">' +
              shortDate(d.date) +
              "</span>"
            : ""
        )
        .join("");

      const totals = {};
      GRADES.forEach((g) => (totals[g.key] = 0));
      days.forEach((d) =>
        GRADES.forEach((g) => (totals[g.key] += d.counts[g.key] || 0))
      );

      el["trend-legend"].innerHTML = GRADES.map(
        (g) =>
          '<li><span class="trend-key" data-grade="' +
          (g.key || "none") +
          '"></span><span>' +
          escapeHtml(g.label) +
          "</span><strong>" +
          totals[g.key] +
          "</strong></li>"
      ).join("");

      el["trend-range"].textContent =
        shortDate(days[0].date) + " – " + shortDate(days[days.length - 1].date);

      requestAnimationFrame(() =>
        requestAnimationFrame(() => el.trend.classList.add("on"))
      );
    }

    function dayTitle(d) {
      if (!d.total) return shortDate(d.date) + " 접수 없음";
      const parts = GRADES.filter((g) => d.counts[g.key]).map(
        (g) => (g.key || "등급없음") + " " + d.counts[g.key] + "건"
      );
      return shortDate(d.date) + " " + parts.join(", ");
    }

    /* ---------- 목록 ---------- */

    function visible() {
      const list = scoped();
      const today = dayKey(new Date());
      if (filter === "open") return list.filter(isOpen);
      if (filter === "a") return list.filter((r) => r.grade === "A");
      if (filter === "new")
        return list.filter((r) => dayKey(dateOf(r)) === today);
      return list;
    }

    function renderRows() {
      const list = visible();
      const today = dayKey(new Date());

      el.rows.innerHTML = list
        .map((r) => {
          const done = r.status === STATUS_DONE;
          const isNew = dayKey(dateOf(r)) === today;
          const no = escapeHtml(r.no);

          return (
            '<tr class="admin-row' +
            (done ? " is-done" : "") +
            '" data-no="' + no + '">' +
            '<td class="admin-cell-when">' +
            '<button class="admin-open" type="button" data-toggle aria-expanded="false">' +
            escapeHtml(stamp(dateOf(r))) +
            (isNew ? '<span class="tag-new">NEW</span>' : "") +
            "</button></td>" +
            (showCompany
              ? '<td class="admin-cell-company">' +
                escapeHtml(r.companyName || r.company || "-") +
                "</td>"
              : "") +
            '<td class="admin-cell-no">' + no + "</td>" +
            "<td>" + escapeHtml(r.type || "-") + "</td>" +
            "<td>" + gradeBadge(r.grade) + "</td>" +
            "<td>" +
            (r.anon === "익명"
              ? '<span class="badge badge-neutral">익명</span>'
              : '<span class="admin-named">' +
                escapeHtml(r.reporterName || "실명") +
                "</span>") +
            "</td>" +
            '<td class="admin-cell-text">' + escapeHtml(r.situation || "-") + "</td>" +
            '<td class="admin-col-done">' +
            '<label class="admin-check"><input type="checkbox" data-done' +
            (done ? " checked" : "") +
            ' aria-label="개선 완료 표시" /><span></span></label>' +
            "</td></tr>" +
            detailRow(r)
          );
        })
        .join("");

      el.empty.hidden = list.length > 0;
    }

    function detailRow(r) {
      const items = [
        ["위험유형", r.hazard],
        ["장소", [r.building, r.floor, r.spot].filter(Boolean).join(" · ")],
        ["발생", [r.date, r.time].filter(Boolean).join(" ")],
        ["사진", r.photos && r.photos !== "0" ? r.photos + "장" : ""],
        ["개선 의견", r.suggestion],
        ["소속", r.reporterTeam],
        ["이름", r.reporterName],
        ["연락처", r.reporterTel],
        ["완료일시", r.doneAt ? stamp(new Date(r.doneAt)) : ""],
      ].filter((pair) => pair[1]);

      const body = items.length
        ? '<dl class="admin-detail-list">' +
          items
            .map(
              (pair) =>
                "<div><dt>" +
                escapeHtml(pair[0]) +
                "</dt><dd>" +
                escapeHtml(pair[1]) +
                "</dd></div>"
            )
            .join("") +
          "</dl>"
        : '<p class="fine">추가로 적힌 내용이 없습니다.</p>';

      return (
        '<tr class="admin-detail" hidden><td colspan="' + cols + '">' +
        body +
        "</td></tr>"
      );
    }

    function gradeBadge(grade) {
      if (!grade) return '<span class="admin-nograde">-</span>';
      const tone = { A: "badge-a", B: "badge-b", C: "badge-c" }[grade];
      return (
        '<span class="badge ' + (tone || "badge-neutral") + '">' +
        escapeHtml(grade) +
        "</span>"
      );
    }

    /* ---------- 개선 완료 체크 ---------- */

    el.rows.addEventListener("change", function (e) {
      const box = e.target.closest("[data-done]");
      if (!box) return;

      const tr = box.closest(".admin-row");
      const no = tr.dataset.no;
      const wanted = box.checked ? STATUS_DONE : STATUS_OPEN;

      box.disabled = true;
      tr.classList.add("is-saving");

      AUTH.callAuth(
        { action: "status", no: no, status: wanted },
        function (res) {
          box.disabled = false;
          tr.classList.remove("is-saving");

          if (!res.ok) {
            box.checked = !box.checked;
            toast("저장하지 못했습니다. " + (res.error || ""));
            return;
          }

          tr.classList.toggle("is-done", wanted === STATUS_DONE);

          const record = reports.filter((r) => r.no === no)[0];
          if (record) {
            record.status = res.status;
            record.doneAt = res.doneAt || "";
          }

          // 미개선 카드는 바로 다시 계산합니다.
          renderCards();
          toast(
            wanted === STATUS_DONE
              ? no + " 개선 완료로 기록했습니다."
              : no + " 미개선으로 되돌렸습니다."
          );

          // 거르기가 켜져 있으면 목록에서 빠져야 하므로 다시 그립니다.
          if (filter !== "all") renderRows();
        },
        function (msg) {
          box.disabled = false;
          box.checked = !box.checked;
          tr.classList.remove("is-saving");
          toast("저장하지 못했습니다. " + msg);
        }
      );
    });

    /* ---------- 상세 펼치기 ---------- */

    el.rows.addEventListener("click", function (e) {
      const button = e.target.closest("[data-toggle]");
      if (!button) return;

      const tr = button.closest(".admin-row");
      const detail = tr.nextElementSibling;
      if (!detail || !detail.classList.contains("admin-detail")) return;

      const open = detail.hidden;
      detail.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    });

    /* ---------- 거르기 ---------- */

    document.querySelectorAll("[data-filter]").forEach((button) =>
      button.addEventListener("click", function () {
        filter = button.dataset.filter;
        document
          .querySelectorAll("[data-filter]")
          .forEach((b) => b.classList.toggle("on", b === button));
        renderRows();
      })
    );

    if (el["company-filter"]) {
      el["company-filter"].addEventListener("change", function () {
        onlyCompany = el["company-filter"].value;
        renderAll();
      });
    }

    if (el.reload) el.reload.addEventListener("click", load);
    if (el.retry) el.retry.addEventListener("click", load);

    return { load: load, rows: () => reports };
  }

  /* ---------- 날짜 도우미 ---------- */

  function dateOf(r) {
    const d = new Date(r.submittedAt);
    return isNaN(d.getTime()) ? new Date(0) : d;
  }

  function midnight(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  // 한 주는 월요일에 시작하는 것으로 봅니다.
  function weekStart() {
    const d = midnight(new Date());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  function dayKey(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function shortDate(d) {
    return pad(d.getMonth() + 1) + "/" + pad(d.getDate());
  }

  function stamp(d) {
    return shortDate(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function nowLabel() {
    const d = new Date();
    return (
      d.getFullYear() + "." + pad(d.getMonth() + 1) + "." + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes())
    );
  }

  return { init: init, stamp: stamp, shortDate: shortDate, dayKey: dayKey };
})();
