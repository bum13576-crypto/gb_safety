/* ============================================================
   안전본부 — 내 신고 이력 (history.html)

   로그인한 본인이 실명으로 낸 신고만 보여줍니다.
   익명 신고는 누가 냈는지 기록을 남기지 않으므로 여기에 나오지 않습니다.
   거르는 일은 구글 쪽(myReports)이 합니다. 여기 온 자료는 전부 본인 것입니다.
   ============================================================ */

(function () {
  "use strict";

  // 로그인한 사람만 들어옵니다. 구분은 가리지 않습니다.
  const me = AUTH.guard();
  if (!me) return;

  const $ = (s) => document.querySelector(s);
  const box = $("[data-rows]");

  AUTH.callAuth(
    { action: "myreports" },
    function (res) {
      if (!res.ok) return failed(res.error);
      render(res.rows || []);
    },
    failed
  );

  function failed(msg) {
    $("[data-count]").textContent = msg || "불러오지 못했습니다.";
  }

  function render(rows) {
    const done = rows.filter((r) => r.status === "개선 완료").length;
    $("[data-count]").textContent = rows.length
      ? "모두 " + rows.length + "건 · 개선 완료 " + done + "건"
      : "";
    $("[data-empty]").hidden = rows.length > 0;

    box.innerHTML = rows.map(card).join("");
  }

  function card(r) {
    const where = [r.building, r.floor, r.spot].filter(Boolean).join(" · ");
    const tail = [r.type, r.hazard, r.grade ? r.grade + "등급" : ""]
      .filter(Boolean)
      .join(" · ");

    return (
      '<article class="history-item">' +
      '<div class="history-item-head">' +
      '<span class="history-no">' + escapeHtml(r.no || "-") + "</span>" +
      statusBadge(r.status) +
      "</div>" +
      '<p class="history-meta">' +
      escapeHtml(dayOnly(r.submittedAt)) + " 접수" +
      (tail ? " · " + escapeHtml(tail) : "") +
      "</p>" +
      '<p class="history-text">' + escapeHtml(r.situation || "") + "</p>" +
      (where ? '<p class="history-where">' + escapeHtml(where) + "</p>" : "") +
      (r.status === "개선 완료" && r.doneAt
        ? '<p class="history-done">' +
          escapeHtml(dayOnly(r.doneAt)) +
          " 개선 완료</p>"
        : "") +
      "</article>"
    );
  }

  function statusBadge(status) {
    return status === "개선 완료"
      ? '<span class="badge badge-c">개선 완료</span>'
      : '<span class="badge badge-b">접수 · 확인 중</span>';
  }

  function dayOnly(iso) {
    return String(iso || "").slice(0, 10) || "-";
  }
})();
