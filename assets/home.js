/* ============================================================
   안전본부 — 기업 홈 (index.html) · 안전게시판 (bulletin.html)

   로그인한 사람만 들어옵니다. 익명 신고자는 첫 화면에서 신고 폼으로
   바로 가므로 이 화면을 거치지 않습니다.

   맨 위 인사와 숫자 카드는 로그인한 사람에 따라 내용이 달라집니다.
   근로자는 자기 신고를, 관리자는 처리해야 할 건수를 봅니다.
   숫자는 전부 시트에서 내려온 실제 값입니다. 지어낸 수를 넣지 마세요.

   공지사항과 교육일정도 시트에서 내려옵니다.
   관리자가 등록한 글이 그대로 보입니다.
   ============================================================ */

(function () {
  "use strict";

  const me = AUTH.guard();
  if (!me) return;

  const noticeBox = document.querySelector("[data-notice-list]");
  const courseBox = document.querySelector("[data-course-list]");

  /* ============================================================
     ① 인사 — 누구인지, 어느 공장인지
     ============================================================ */

  const WORKER = AUTH.ROLE.WORKER;
  const OWNER = AUTH.ROLE.OWNER;

  // 관리자는 자기 관리 화면으로, 근로자는 자기 신고 이력으로 갑니다.
  const HOME =
    me.role === OWNER
      ? "admin.html"
      : me.role === AUTH.ROLE.ADMIN
      ? "manager.html"
      : "history.html";

  fill("[data-hello-where]", roleLabel(me.role) + " · " + (me.companyName || "전체 관리"));
  fill("[data-hello-name]", me.name + " 님");

  /* ============================================================
     ② 숫자 카드 — 근로자는 자기 신고, 관리자는 처리할 일
     ============================================================ */

  const statBox = document.querySelector("[data-stats]");

  // 첫 화면(index.html)은 인사만 씁니다. 숫자·공지는 안전게시판(bulletin.html)에만 있어
  // 거기서만 시트를 부릅니다.
  if (!statBox && !noticeBox) return;

  /* 구글은 요청 한 번에 2초쯤 그냥 듭니다. 그래서 세 번 나눠 부르면
     6초를 기다리게 됩니다. 첫 화면에 필요한 것은 "home" 하나로 받습니다.
     ★ 화면에 무언가를 더할 때 요청을 새로 만들지 말고 여기에 얹으세요. */
  AUTH.callAuth(
    { action: "home" },
    function (res) {
      if (!res.ok) {
        statFail(res.error);
        return failed(res.error);
      }

      const sum = res.sum || {};

      if (me.role === WORKER) {
        const mine = res.mine || { total: 0, done: 0, latest: "" };
        cards([
          { label: "내가 낸 신고", value: mine.total, unit: "건",
            note: mine.total ? "가장 최근 " + String(mine.latest).slice(0, 10) : "아직 없습니다" },
          { label: "처리 중", value: mine.total - mine.done, unit: "건",
            note: "담당자가 확인하고 있습니다" },
          { label: "개선 완료", value: mine.done, unit: "건", note: "조치가 끝난 건입니다" },
        ]);
      } else {
        cards([
          { label: "미개선", value: sum.open || 0, unit: "건",
            note: "아직 조치가 끝나지 않았습니다" },
          { label: "A등급 미개선", value: sum.aOpen || 0, unit: "건",
            note: "오늘 중 현장 확인이 필요합니다" },
          { label: "승인 대기", value: res.pending || 0, unit: "명",
            note: "가입 신청을 기다리는 사람" },
        ]);
      }

      paintPlant(me.role === OWNER ? "전체" : "우리 공장", sum);
      paintChart(sum.weeks);

      const rows = res.notices || [];
      renderNotices(rows.filter((n) => n.kind !== "교육"));
      renderCourses(rows.filter((n) => n.kind === "교육"));
    },
    function (msg) {
      statFail(msg);
      failed(msg);
    }
  );

  /* 최근 13주 꺾은선 그래프.
     그리는 일은 app.js의 initUsageChart()가 한다. 여기서는 숫자만 꽂는다.
     ★ 숫자는 전부 시트에서 온 것이다. 지어낸 수를 넣지 말 것. */
  function paintChart(w) {
    const chart = document.querySelector("[data-chart]");
    if (!chart || !w || !w.labels || w.labels.length < 2) return;

    // 신고가 한 건도 없으면 빈 검은 상자만 남습니다. 그럴 때는 아예 숨깁니다.
    const all = ["near", "fac", "sug", "done"].reduce(
      (n, k) => n + (w[k] || []).reduce((a, b) => a + b, 0),
      0
    );
    if (!all) return;

    chart.dataset.points = w.labels.join(",");
    ["near", "fac", "sug", "done"].forEach(function (key) {
      const el = chart.querySelector('[data-series="' + key + '"]');
      if (el) el.dataset.values = (w[key] || []).join(",");
    });

    const range = chart.querySelector("[data-chart-range]");
    if (range) {
      range.textContent =
        w.labels[0] + " – " + w.labels[w.labels.length - 1] + " · 주별";
    }

    chart.hidden = false;
    initUsageChart();
  }

  function paintPlant(who, sum) {
    const line = document.querySelector("[data-plant]");
    if (!line) return;
    line.textContent =
      who + " — 이번 달 신고 " + (sum.monthTotal || 0) + "건 · 개선 완료 " +
      (sum.doneMonth || 0) + "건 · 미개선 " + (sum.open || 0) + "건";
    line.hidden = false;
  }

  // 왼쪽에 세로로 쌓이는 줄입니다. 글은 왼쪽, 숫자는 오른쪽 끝.
  function cards(list) {
    if (!statBox) return;
    statBox.innerHTML = list
      .map(
        (c) =>
          '<a class="card stat" href="' + HOME + '">' +
          '<span class="stat-text">' +
          '<span class="stat-label">' + escapeHtml(c.label) + "</span>" +
          '<span class="stat-note">' + escapeHtml(c.note) + "</span>" +
          "</span>" +
          '<span class="stat-value"><strong>' + escapeHtml(String(c.value)) +
          "</strong><span>" + escapeHtml(c.unit) + "</span></span>" +
          "</a>"
      )
      .join("");
  }

  function statFail(msg) {
    if (!statBox) return;
    statBox.innerHTML =
      '<p class="notice-loading">' + escapeHtml(msg || "숫자를 불러오지 못했습니다.") + "</p>";
  }

  function fill(sel, text) {
    const el = document.querySelector(sel);
    if (el) el.textContent = text;
  }

  /* ============================================================
     ③ 공지 · 교육
     ============================================================ */

  const MAX_NOTICE = 5;
  const MAX_COURSE = 3;

  function failed(msg) {
    const line = '<li class="notice-loading">' + escapeHtml(msg || "불러오지 못했습니다.") + "</li>";
    if (noticeBox) noticeBox.innerHTML = line;
    if (courseBox)
      courseBox.innerHTML =
        '<p class="notice-loading">' + escapeHtml(msg || "불러오지 못했습니다.") + "</p>";
  }

  /* ---------- 안전 공지 ---------- */

  function renderNotices(list) {
    if (!noticeBox) return;

    if (!list.length) {
      noticeBox.innerHTML = '<li class="notice-loading">등록된 공지가 없습니다.</li>';
      return;
    }

    noticeBox.innerHTML = list
      .slice(0, MAX_NOTICE)
      .map(function (n) {
        const tag = n.tag || "공지";
        // 말머리가 "필독"이면 눈에 띄게 점을 찍습니다.
        const badge =
          '<span class="badge ' +
          (tag === "필독" ? "badge-a badge-dot" : "badge-neutral") +
          '">' +
          escapeHtml(tag) +
          "</span>";

        const head =
          badge +
          '<span class="notice-title">' + escapeHtml(n.title) + "</span>" +
          '<span class="notice-date">' + escapeHtml(shortDate(n)) + "</span>";

        // 내용이 있으면 눌러서 펼칩니다. 없으면 누를 것이 없으니 그냥 한 줄입니다.
        if (!n.body) {
          return '<li><div class="notice-row is-plain">' + head + "</div></li>";
        }
        return (
          "<li>" +
          '<button class="notice-row" type="button" data-notice-open aria-expanded="false">' +
          head +
          "</button>" +
          '<div class="notice-body" hidden>' +
          escapeHtml(n.body).replace(/\n/g, "<br>") +
          "</div></li>"
        );
      })
      .join("");
  }

  noticeBox &&
    noticeBox.addEventListener("click", function (e) {
      const button = e.target.closest("[data-notice-open]");
      if (!button) return;
      const body = button.nextElementSibling;
      if (!body) return;
      const open = body.hidden;
      body.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    });

  /* ---------- 다가오는 교육 ---------- */

  function renderCourses(list) {
    if (!courseBox) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 지난 교육은 뺍니다. 날짜가 빈 글도 뺍니다.
    const soon = list
      .filter(function (n) {
        const d = dateOf(n.date);
        return d && d >= today;
      })
      .sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date));
      })
      .slice(0, MAX_COURSE);

    if (!soon.length) {
      courseBox.innerHTML =
        '<p class="notice-loading">예정된 교육이 없습니다.</p>';
      return;
    }

    courseBox.innerHTML = soon
      .map(function (n) {
        const d = dateOf(n.date);
        const line1 = [n.time, n.place].filter(Boolean).join(" · ");
        const line2 = n.target ? "대상 " + n.target : "";

        return (
          '<div class="card card-cream course">' +
          '<div class="course-date">' +
          '<span class="course-month">' + (d.getMonth() + 1) + "월</span>" +
          '<span class="course-day">' + pad(d.getDate()) + "</span>" +
          "</div>" +
          '<div class="course-body">' +
          (n.tag
            ? '<span class="badge badge-outline">' + escapeHtml(n.tag) + "</span>"
            : "") +
          '<h3 class="course-title">' + escapeHtml(n.title) + "</h3>" +
          (line1 || line2
            ? '<p class="course-meta">' +
              (line1 ? "<span>" + escapeHtml(line1) + "</span>" : "") +
              (line1 && line2 ? "<br />" : "") +
              (line2 ? "<span>" + escapeHtml(line2) + "</span>" : "") +
              "</p>"
            : "") +
          "</div></div>"
        );
      })
      .join("");
  }

  /* ---------- 날짜 도우미 ---------- */

  function dateOf(text) {
    const s = String(text || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(s + "T00:00:00");
    return isNaN(d.getTime()) ? null : d;
  }

  function shortDate(n) {
    const d = dateOf(n.date) || dateOf(n.postedAt);
    return d ? pad(d.getMonth() + 1) + "." + pad(d.getDate()) : "";
  }
})();
