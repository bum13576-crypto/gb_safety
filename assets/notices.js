/* ============================================================
   안전본부 — 공지 · 교육 쓰기 (admin.html · manager.html)

   메인 관리자와 서브 관리자가 같은 코드를 씁니다.
   두 곳에 복사해 두면 한쪽만 고쳐져 어긋납니다.

   메인 관리자가 쓴 글은 모든 기업이 봅니다.
   서브 관리자가 쓴 글은 자기 기업만 봅니다.
   가르는 일은 구글 쪽(saveNotice)이 합니다. 여기서는 하지 않습니다.
   ============================================================ */

const NOTICES = (function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));

  const COLS = 7;

  function init() {
    let notes = [];

    /* ---------- 구분에 따라 칸을 켜고 끕니다 ---------- */

    function syncKind() {
      const edu = $("[data-nt-kind]").value === "교육";
      $$("[data-edu]").forEach((el) => (el.hidden = !edu));
      $("[data-nt-title]").placeholder = edu
        ? "예) 3분기 근로자 정기 안전보건교육"
        : "예) 밀폐공간 작업 전 산소농도 측정 의무화 시행";
    }

    $("[data-nt-kind]").addEventListener("change", syncKind);

    /* ---------- 목록 ---------- */

    function load() {
      $("[data-nt-rows]").innerHTML =
        '<tr><td colspan="' + COLS + '">불러오는 중…</td></tr>';

      AUTH.callAuth(
        { action: "allnotices" },
        function (res) {
          if (!res.ok) return fail(res.error);
          notes = res.rows || [];

          $("[data-nt-rows]").innerHTML = notes
            .map(
              (n) =>
                '<tr data-id="' + escapeHtml(n.id) + '">' +
                "<td>" + escapeHtml(dayOnly(n.postedAt)) + "</td>" +
                "<td>" + escapeHtml(n.kind) + "</td>" +
                "<td>" + escapeHtml(n.tag || "-") + "</td>" +
                '<td class="admin-cell-text">' + escapeHtml(n.title) + "</td>" +
                "<td>" + escapeHtml(n.date || "-") + "</td>" +
                "<td>" +
                (n.show === "숨김"
                  ? '<span class="badge badge-neutral">숨김</span>'
                  : '<span class="badge badge-c">게시</span>') +
                "</td>" +
                '<td class="admin-col-act">' +
                '<button class="btn btn-ghost btn-sm" type="button" data-nt-edit>수정</button> ' +
                '<button class="btn btn-ghost btn-sm" type="button" data-nt-del>삭제</button>' +
                "</td></tr>"
            )
            .join("");

          $("[data-nt-empty]").hidden = notes.length > 0;
        },
        fail
      );
    }

    function fail(msg) {
      $("[data-nt-rows]").innerHTML =
        '<tr><td colspan="' + COLS + '" class="admin-state-fail">' +
        escapeHtml(msg || "불러오지 못했습니다.") +
        "</td></tr>";
    }

    /* ---------- 수정 · 삭제 ---------- */

    $("[data-nt-rows]").addEventListener("click", function (e) {
      const tr = e.target.closest("tr");
      if (!tr) return;
      const id = tr.dataset.id;
      const n = notes.filter((x) => x.id === id)[0];
      if (!n) return;

      if (e.target.closest("[data-nt-del]")) {
        if (!confirm("「" + n.title + "」을 지우시겠습니까?")) return;
        AUTH.callAuth(
          { action: "noticedel", id: id },
          function (res) {
            if (!res.ok) return toast("지우지 못했습니다. " + (res.error || ""));
            toast("지웠습니다.");
            load();
          },
          (msg) => toast("지우지 못했습니다. " + msg)
        );
        return;
      }

      if (!e.target.closest("[data-nt-edit]")) return;

      $("[data-nt-form]").dataset.editing = id;
      $("[data-nt-kind]").value = n.kind || "공지";
      syncKind();
      $("[data-nt-tag]").value = n.tag || "";
      $("[data-nt-title]").value = n.title || "";
      $("[data-nt-body]").value = n.body || "";
      $("[data-nt-date]").value = n.date || "";
      $("[data-nt-time]").value = n.time || "";
      $("[data-nt-place]").value = n.place || "";
      $("[data-nt-target]").value = n.target || "";
      $("[data-nt-show]").value = n.show || "게시";
      $("[data-notice-title]").textContent = "글 수정";
      $("[data-nt-reset]").hidden = false;
      $("[data-nt-form]").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    /* ---------- 쓰기 ---------- */

    function resetForm() {
      $("[data-nt-form]").reset();
      delete $("[data-nt-form]").dataset.editing;
      $("[data-notice-title]").textContent = "공지 등록";
      $("[data-nt-reset]").hidden = true;
      syncKind();
    }

    $("[data-nt-reset]").addEventListener("click", resetForm);

    $("[data-nt-form]").addEventListener("submit", function (e) {
      e.preventDefault();

      const title = $("[data-nt-title]").value.trim();
      if (!title) return toast("제목을 적어 주세요.");

      const btn = $("[data-nt-save]");
      btn.disabled = true;

      AUTH.callAuth(
        {
          action: "noticesave",
          id: $("[data-nt-form]").dataset.editing || "",
          kind: $("[data-nt-kind]").value,
          tag: $("[data-nt-tag]").value.trim(),
          title: title,
          body: $("[data-nt-body]").value.trim(),
          date: $("[data-nt-date]").value,
          time: $("[data-nt-time]").value.trim(),
          place: $("[data-nt-place]").value.trim(),
          target: $("[data-nt-target]").value.trim(),
          show: $("[data-nt-show]").value,
        },
        function (res) {
          btn.disabled = false;
          if (!res.ok) return toast("저장하지 못했습니다. " + (res.error || ""));
          toast("저장했습니다.");
          resetForm();
          load();
        },
        function (msg) {
          btn.disabled = false;
          toast("저장하지 못했습니다. " + msg);
        }
      );
    });

    syncKind();

    return { load: load };
  }

  function dayOnly(iso) {
    return String(iso || "").slice(0, 10) || "-";
  }

  return { init: init };
})();
