/* ============================================================
   안전본부 — 메인 관리자 화면 (admin.html)

   접수 현황 / 계정 관리 / 기업 관리 / 공지사항

   접수 목록·요약·추이는 assets/board.js가 담당합니다.
   서브 관리자 화면과 같은 코드를 씁니다.
   ============================================================ */

(function () {
  "use strict";

  // 메인 관리자만 들어옵니다. 아니면 첫 화면으로 돌려보냅니다.
  const me = AUTH.guard([AUTH.ROLE.OWNER]);
  if (!me) return;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));

  $("[data-who]").outerHTML = userChipHtml(me); // 근로자 화면과 같은 이름표
  $("[data-logout]").addEventListener("click", () => AUTH.signOut(true));

  const board = BOARD.init({ showCompany: true });
  const notices = NOTICES.init();

  /* ============================================================
     탭
     ============================================================ */

  let loaded = { users: false, companies: false, notices: false };

  function openTab(name) {
    // 계정 관리 화면은 승인 대기와 계정 목록을 함께 보여줍니다.
    if (name === "users" && !loaded.users) {
      loadPending();
      loadUsers();
    }
    if (name === "companies" && !loaded.companies) loadCompanies();
    if (name === "notices" && !loaded.notices) {
      loaded.notices = true;
      notices.load();
    }
  }

  $$("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = btn.dataset.tab;
      $$("[data-tab]").forEach((b) => b.classList.toggle("on", b === btn));
      $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== name));
      openTab(name); // 처음 열 때만 불러옵니다
    });
  });

  $("[data-reload]").addEventListener("click", () => {
    loaded = { users: false, companies: false, notices: false };
    openTab($("[data-tab].on").dataset.tab); // 접수 탭은 board.js가 알아서 다시 부릅니다
  });

  /* ============================================================
     승인 대기
     ============================================================ */

  function loadPending() {
    fill("[data-pending-rows]", '<tr><td colspan="9">불러오는 중…</td></tr>');

    AUTH.callAuth({ action: "pending" }, function (res) {
      if (!res.ok) return fail("[data-pending-rows]", 9, res.error);

      const rows = res.rows || [];
      badge(rows.length);

      $("[data-pending-rows]").innerHTML = rows
        .map(
          (a) =>
            '<tr data-uid="' + escapeHtml(a.uid) + '">' +
            "<td>" + escapeHtml(dayOnly(a.joinedAt)) + "</td>" +
            "<td>" + escapeHtml(a.companyName || a.company || "-") + "</td>" +
            "<td>" + roleBadge(a.role) + "</td>" +
            "<td>" + escapeHtml(a.name) + "</td>" +
            "<td>" + escapeHtml(a.birth || "-") + "</td>" +
            '<td class="admin-cell-tel">' +
            escapeHtml(a.tel || a.email || "-") +
            "</td>" +
            "<td>" + escapeHtml(a.loginId || "-") + "</td>" +
            "<td>" + sigMark(a) + "</td>" +
            '<td class="admin-col-act">' +
            '<button class="btn btn-primary btn-sm" type="button" data-approve>승인</button> ' +
            '<button class="btn btn-ghost btn-sm" type="button" data-reject>거절</button>' +
            "</td></tr>"
        )
        .join("");

      $("[data-pending-empty]").hidden = rows.length > 0;
    }, (msg) => fail("[data-pending-rows]", 9, msg));
  }

  function badge(n) {
    const dot = $("[data-pending-count]");
    dot.textContent = n;
    dot.hidden = !n;
  }

  $("[data-pending-rows]").addEventListener("click", function (e) {
    const ok = e.target.closest("[data-approve]");
    const no = e.target.closest("[data-reject]");
    if (!ok && !no) return;

    const tr = e.target.closest("tr");
    const uid = tr.dataset.uid;
    const name = tr.children[3].textContent;

    if (no && !confirm(name + " 님의 신청을 거절하시겠습니까?")) return;

    tr.style.opacity = "0.5";
    AUTH.callAuth(
      { action: ok ? "approve" : "reject", uid: uid },
      function (res) {
        if (!res.ok) {
          tr.style.opacity = "";
          return toast("처리하지 못했습니다. " + (res.error || ""));
        }
        tr.remove();
        const left = $("[data-pending-rows]").children.length;
        badge(left);
        $("[data-pending-empty]").hidden = left > 0;
        loadUsers(); // 바로 아래 계정 목록도 같이 새로 그립니다
        toast(name + " 님을 " + (ok ? "승인" : "거절") + "했습니다.");
      },
      function (msg) {
        tr.style.opacity = "";
        toast("처리하지 못했습니다. " + msg);
      }
    );
  });

  /* ============================================================
     계정
     ============================================================ */

  let users = [];
  let userFilter = "";

  function loadUsers() {
    fill("[data-user-rows]", '<tr><td colspan="7">불러오는 중…</td></tr>');

    AUTH.callAuth({ action: "users" }, function (res) {
      if (!res.ok) return fail("[data-user-rows]", 7, res.error);
      loaded.users = true;
      users = res.rows || [];
      renderUsers();
    }, (msg) => fail("[data-user-rows]", 7, msg));
  }

  // 거르기 단추 여섯 개가 한 줄에 있습니다. 앞의 넷은 상태, 뒤의 둘은 구분입니다.
  const ROLE_PICK = { 서버관리자: AUTH.ROLE.ADMIN, 관리자: AUTH.ROLE.MANAGER, 근로자: AUTH.ROLE.WORKER };

  function renderUsers() {
    // 삭제된 계정은 [삭제된 계정] 단추를 눌렀을 때만 따로 보입니다.
    const live = users.filter((u) => u.state !== "삭제");
    const list = !userFilter
      ? live
      : ROLE_PICK[userFilter]
      ? live.filter((u) => u.role === ROLE_PICK[userFilter])
      : users.filter((u) => u.state === userFilter);

    $("[data-user-rows]").innerHTML = list
      .map(
        (u) =>
          '<tr data-uid="' + escapeHtml(u.uid) + '">' +
          "<td>" + escapeHtml(u.companyName || u.company || "-") + "</td>" +
          "<td>" + (u.state === "삭제" ? roleBadge(u.role) : roleSwitch(u) || roleBadge(u.role)) + permBadge(u) + "</td>" +
          "<td>" + escapeHtml(u.name) + "</td>" +
          "<td>" + escapeHtml(u.loginId || "-") + "</td>" +
          '<td class="admin-cell-tel">' +
          escapeHtml(u.tel || u.email || "-") +
          "</td>" +
          "<td>" + stateBadge(u.state) + "</td>" +
          '<td class="admin-col-act">' +
          (u.state === "삭제"
            ? '<span class="admin-muted">' + escapeHtml(dayOnly(u.deletedAt)) + " 삭제</span>"
            : permButton(u) +
              '<button class="btn btn-ghost btn-sm" type="button" data-resetpw>비밀번호 초기화</button> ' +
              (u.state === "승인"
                ? '<button class="btn btn-ghost btn-sm" type="button" data-stop>정지</button> '
                : '<button class="btn btn-secondary btn-sm" type="button" data-allow>승인</button> ') +
              '<button class="btn btn-ghost btn-sm btn-danger-text" type="button" data-del>삭제</button>') +
          "</td></tr>"
      )
      .join("");

    $("[data-user-empty]").hidden = list.length > 0;
  }

  $$("[data-ufilter]").forEach((b) =>
    b.addEventListener("click", () => {
      userFilter = b.dataset.ufilter;
      $$("[data-ufilter]").forEach((x) => x.classList.toggle("on", x === b));
      renderUsers();
    })
  );

  $("[data-user-rows]").addEventListener("click", function (e) {
    const tr = e.target.closest("tr");
    if (!tr) return;
    const uid = tr.dataset.uid;
    const who = users.filter((u) => u.uid === uid)[0];
    if (!who) return;

    // 구분 바꾸기 근로자 ↔ 관리자 (app.js의 changeRole)
    const sw = e.target.closest("[data-setrole]");
    if (sw) {
      changeRole(who, sw.dataset.setrole, renderUsers);
      return;
    }

    // 팀장 지정·해제 (app.js의 togglePerm이 두 관리 화면에 같이 씁니다)
    if (e.target.closest("[data-perm]")) {
      togglePerm(who, renderUsers);
      return;
    }

    if (e.target.closest("[data-resetpw]")) {
      const pw = prompt(
        who.name + " 님의 새 비밀번호를 정해 주세요.\n(6자 이상, 본인에게 직접 알려주셔야 합니다)"
      );
      if (pw === null) return;
      if (pw.trim().length < 6) return toast("6자 이상으로 정해 주세요.");

      // 원문 비밀번호는 보내지 않습니다. 여기서 한 번 뭉개서 보냅니다.
      AUTH.callAuth(
        { action: "resetpw", uid: uid, pw: AUTH.sha256(pw.trim()) },
        (res) =>
          toast(
            res.ok
              ? who.name + " 님의 비밀번호를 바꿨습니다. 본인에게 알려주세요."
              : "바꾸지 못했습니다. " + (res.error || "")
          ),
        (msg) => toast("바꾸지 못했습니다. " + msg)
      );
      return;
    }

    // 계정 삭제 (ADMIN만). 시트에서 줄을 없애지 않고 "삭제된 계정"으로 옮겨 둡니다.
    if (e.target.closest("[data-del]")) {
      if (!confirm(who.name + " 님의 계정을 삭제하시겠습니까?\n로그인할 수 없게 되고, [삭제된 계정]으로 따로 모입니다.\n작업허가서의 서명·기록은 그대로 남습니다.")) return;
      AUTH.callAuth(
        { action: "deleteuser", uid: uid },
        function (res) {
          if (!res.ok) return toast("삭제하지 못했습니다. " + (res.error || ""));
          who.state = res.state;
          who.perm = "";
          who.deletedAt = res.deletedAt;
          renderUsers();
          loadPending();
          toast(who.name + " 님의 계정을 삭제했습니다.");
        },
        (msg) => toast("삭제하지 못했습니다. " + msg)
      );
      return;
    }

    const stop = e.target.closest("[data-stop]");
    const allow = e.target.closest("[data-allow]");
    if (!stop && !allow) return;

    if (stop && !confirm(who.name + " 님의 사용을 중지하시겠습니까?")) return;

    AUTH.callAuth(
      { action: stop ? "reject" : "approve", uid: uid },
      function (res) {
        if (!res.ok) return toast("처리하지 못했습니다. " + (res.error || ""));
        who.state = res.state;
        renderUsers();
        loadPending();
        toast(who.name + " 님을 " + res.state + " 상태로 바꿨습니다.");
      },
      (msg) => toast("처리하지 못했습니다. " + msg)
    );
  });

  /* ============================================================
     기업
     ============================================================ */

  let comps = [];

  function loadCompanies() {
    fill("[data-comp-rows]", '<tr><td colspan="6">불러오는 중…</td></tr>');

    AUTH.callAuth({ action: "allcompanies" }, function (res) {
      if (!res.ok) return fail("[data-comp-rows]", 6, res.error);
      loaded.companies = true;
      comps = res.rows || [];

      $("[data-comp-rows]").innerHTML = comps
        .map(
          (c) =>
            '<tr data-code="' + escapeHtml(c.code) + '">' +
            '<td class="admin-cell-no">' + escapeHtml(c.code) + "</td>" +
            "<td>" + escapeHtml(c.name) + "</td>" +
            '<td class="admin-cell-code">' + escapeHtml(c.joinCode || "-") + "</td>" +
            "<td>" +
            (c.active === "중지"
              ? '<span class="badge badge-neutral">중지</span>'
              : '<span class="badge badge-c">사용</span>') +
            "</td>" +
            "<td>" + escapeHtml(dayOnly(c.createdAt)) + "</td>" +
            '<td class="admin-col-act">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-comp-edit>수정</button>' +
            "</td></tr>"
        )
        .join("");

      $("[data-comp-empty]").hidden = comps.length > 0;
    }, (msg) => fail("[data-comp-rows]", 6, msg));
  }

  $("[data-comp-rows]").addEventListener("click", function (e) {
    if (!e.target.closest("[data-comp-edit]")) return;
    const code = e.target.closest("tr").dataset.code;
    const c = comps.filter((x) => x.code === code)[0];
    if (!c) return;

    $("[data-comp-code]").value = c.code;
    $("[data-comp-code]").readOnly = true;
    $("[data-comp-name]").value = c.name;
    $("[data-comp-join]").value = c.joinCode || "";
    $("[data-comp-active]").value = c.active || "사용";
    $("[data-comp-title]").textContent = c.name + " 수정";
    $("[data-comp-reset]").hidden = false;
    $("[data-comp-name]").focus();
  });

  $("[data-comp-reset]").addEventListener("click", resetCompForm);

  function resetCompForm() {
    $("[data-comp-form]").reset();
    $("[data-comp-code]").readOnly = false;
    $("[data-comp-title]").textContent = "기업 등록";
    $("[data-comp-reset]").hidden = true;
  }

  $("[data-comp-form]").addEventListener("submit", function (e) {
    e.preventDefault();

    const code = $("[data-comp-code]").value.trim();
    const name = $("[data-comp-name]").value.trim();
    const joinCode = $("[data-comp-join]").value.trim();
    if (!code || !name) return toast("기업코드와 기업명을 적어 주세요.");
    if (!joinCode) return toast("접속코드를 적어 주세요.");

    const btn = $("[data-comp-save]");
    btn.disabled = true;

    AUTH.callAuth(
      {
        action: "companysave",
        code: code,
        name: name,
        joinCode: joinCode,
        active: $("[data-comp-active]").value,
      },
      function (res) {
        btn.disabled = false;
        if (!res.ok) return toast("저장하지 못했습니다. " + (res.error || ""));
        toast(name + " 저장했습니다.");
        resetCompForm();
        loadCompanies();
      },
      function (msg) {
        btn.disabled = false;
        toast("저장하지 못했습니다. " + msg);
      }
    );
  });

  /* ============================================================
     잡다한 도구
     ============================================================ */

  function fill(sel, html) {
    $(sel).innerHTML = html;
  }

  function fail(sel, cols, msg) {
    $(sel).innerHTML =
      '<tr><td colspan="' + cols + '" class="admin-state-fail">' +
      escapeHtml(msg || "불러오지 못했습니다.") +
      "</td></tr>";
  }

  function roleBadge(role) {
    if (role === AUTH.ROLE.ADMIN)
      return '<span class="badge badge-b">서버관리자</span>';
    if (role === AUTH.ROLE.MANAGER) return '<span class="badge badge-outline">관리자</span>';
    return '<span class="badge badge-neutral">근로자</span>';
  }

  function stateBadge(state) {
    if (state === "승인") return '<span class="badge badge-c">승인</span>';
    if (state === "대기") return '<span class="badge badge-b">대기</span>';
    if (state === "삭제") return '<span class="badge badge-neutral">삭제</span>';
    return '<span class="badge badge-a">정지</span>';
  }

  function dayOnly(iso) {
    return String(iso || "").slice(0, 10) || "-";
  }

  /* ---------- 시작 ---------- */

  board.load();

  // 승인 대기 건수는 탭을 안 열어도 바로 보이게 미리 세어 둡니다.
  AUTH.callAuth({ action: "pending" }, function (res) {
    if (res.ok) badge((res.rows || []).length);
  });
})();
