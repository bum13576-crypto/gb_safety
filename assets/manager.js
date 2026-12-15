/* ============================================================
   안전본부 — 서브 관리자 화면 (manager.html)

   자기 기업 접수만 보고, 자기 기업 근로자만 승인합니다.
   공지·교육도 쓸 수 있고, 그 글은 자기 기업 사람에게만 보입니다.

   ★ 기업을 갈라내는 일은 이 파일이 하지 않습니다.
     구글 쪽(doGet → reportRows / accountsFor)이 이미 자기 기업 줄만
     내보내므로, 여기 도착한 자료는 전부 보여도 됩니다.
     화면에서 숨기는 방식이 아니라 애초에 오지 않는 방식입니다.

   예전에 있던 ADMIN_KEY는 없앴습니다. 이제 사람마다 로그인해서
   출입증을 받습니다. 파일에 열쇠를 적어두지 않습니다.
   ============================================================ */

(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));

  // 메인 관리자가 이 주소로 들어오면 전체 관리 화면으로 보냅니다.
  const who = AUTH.me();
  if (who && who.role === AUTH.ROLE.OWNER) {
    location.replace("admin.html");
    return;
  }

  const me = AUTH.guard([AUTH.ROLE.ADMIN]);
  if (!me) return;

  $("[data-who]").outerHTML = userChipHtml(me); // 근로자 화면과 같은 이름표
  $("[data-logout]").addEventListener("click", () => AUTH.signOut(true));

  const board = BOARD.init({ showCompany: false });
  const notices = NOTICES.init();

  /* ---------- 탭 ---------- */

  let loaded = { users: false, notices: false };

  function openTab(name) {
    // 계정 관리 화면은 승인 대기와 계정 목록을 함께 보여줍니다.
    if (name === "users" && !loaded.users) {
      loadPending();
      loadUsers();
    }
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
    loaded = { users: false, notices: false };
    openTab($("[data-tab].on").dataset.tab);
    // 접수 탭은 board.js가 같은 단추에 붙어 있어 알아서 다시 부릅니다.
  });

  /* ---------- 승인 대기 ---------- */

  function loadPending() {
    $("[data-pending-rows]").innerHTML =
      '<tr><td colspan="8">불러오는 중…</td></tr>';

    AUTH.callAuth(
      { action: "pending" },
      function (res) {
        if (!res.ok) return failRow("[data-pending-rows]", 8, res.error);

        const rows = res.rows || [];
        badge(rows.length);

        $("[data-pending-rows]").innerHTML = rows
          .map(
            (a) =>
              '<tr data-uid="' + escapeHtml(a.uid) + '">' +
              "<td>" + escapeHtml(dayOnly(a.joinedAt)) + "</td>" +
              "<td>" + roleBadge(a.role) + "</td>" +
              "<td>" + escapeHtml(a.name) + "</td>" +
              "<td>" + escapeHtml(a.birth || "-") + "</td>" +
              '<td class="admin-cell-tel">' + escapeHtml(a.tel || "-") + "</td>" +
              "<td>" + escapeHtml(a.loginId || "-") + "</td>" +
              "<td>" + sigMark(a) + "</td>" +
              '<td class="admin-col-act">' +
              '<button class="btn btn-primary btn-sm" type="button" data-approve>승인</button> ' +
              '<button class="btn btn-ghost btn-sm" type="button" data-reject>거절</button>' +
              "</td></tr>"
          )
          .join("");

        $("[data-pending-empty]").hidden = rows.length > 0;
      },
      (msg) => failRow("[data-pending-rows]", 8, msg)
    );
  }

  function badge(n) {
    const dot = $("[data-pending-count]");
    dot.textContent = n;
    dot.hidden = !n;
  }

  $("[data-pending-rows]").addEventListener("click", function (e) {
    const yes = e.target.closest("[data-approve]");
    const no = e.target.closest("[data-reject]");
    if (!yes && !no) return;

    const tr = e.target.closest("tr");
    const uid = tr.dataset.uid;
    const name = tr.children[1].textContent;

    if (no && !confirm(name + " 님의 신청을 거절하시겠습니까?")) return;

    tr.style.opacity = "0.5";
    AUTH.callAuth(
      { action: yes ? "approve" : "reject", uid: uid },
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
        toast(name + " 님을 " + (yes ? "승인" : "거절") + "했습니다.");
      },
      function (msg) {
        tr.style.opacity = "";
        toast("처리하지 못했습니다. " + msg);
      }
    );
  });

  /* ---------- 계정 관리 ---------- */

  let users = [];
  let userFilter = "";

  function loadUsers() {
    $("[data-user-rows]").innerHTML =
      '<tr><td colspan="7">불러오는 중…</td></tr>';

    AUTH.callAuth(
      { action: "users" },
      function (res) {
        if (!res.ok) return failRow("[data-user-rows]", 7, res.error);
        loaded.users = true;
        users = res.rows || [];
        renderUsers();
      },
      (msg) => failRow("[data-user-rows]", 7, msg)
    );
  }

  function renderUsers() {
    const list = userFilter
      ? users.filter((u) => u.state === userFilter)
      : users;

    $("[data-user-rows]").innerHTML = list
      .map(
        (u) =>
          '<tr data-uid="' + escapeHtml(u.uid) + '">' +
          "<td>" + escapeHtml(u.companyName || u.company || "-") + "</td>" +
          "<td>" + (roleSwitch(u) || roleBadge(u.role)) + permBadge(u) + "</td>" +
          "<td>" + escapeHtml(u.name) + "</td>" +
          "<td>" + escapeHtml(u.loginId || "-") + "</td>" +
          '<td class="admin-cell-tel">' +
          escapeHtml(u.tel || u.email || "-") +
          "</td>" +
          "<td>" + stateBadge(u.state) + "</td>" +
          '<td class="admin-col-act">' +
          permButton(u) +
          '<button class="btn btn-ghost btn-sm" type="button" data-resetpw>비밀번호 초기화</button> ' +
          (u.state === "승인"
            ? '<button class="btn btn-ghost btn-sm" type="button" data-stop>정지</button>'
            : '<button class="btn btn-secondary btn-sm" type="button" data-allow>승인</button>') +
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
    const target = users.filter((u) => u.uid === uid)[0];
    if (!target) return;

    // 구분 바꾸기 근로자 ↔ 관리자 (app.js의 changeRole)
    const sw = e.target.closest("[data-setrole]");
    if (sw) {
      changeRole(target, sw.dataset.setrole, renderUsers);
      return;
    }

    // 팀장 지정·해제 (app.js의 togglePerm이 두 관리 화면에 같이 씁니다)
    if (e.target.closest("[data-perm]")) {
      togglePerm(target, renderUsers);
      return;
    }

    if (e.target.closest("[data-resetpw]")) {
      const pw = prompt(
        target.name +
          " 님의 새 비밀번호를 정해 주세요.\n(6자 이상, 본인에게 직접 알려주셔야 합니다)"
      );
      if (pw === null) return;
      if (pw.trim().length < 6) return toast("6자 이상으로 정해 주세요.");

      // 원문 비밀번호는 보내지 않습니다. 여기서 한 번 뭉개서 보냅니다.
      AUTH.callAuth(
        { action: "resetpw", uid: uid, pw: AUTH.sha256(pw.trim()) },
        (res) =>
          toast(
            res.ok
              ? target.name + " 님의 비밀번호를 바꿨습니다. 본인에게 알려주세요."
              : "바꾸지 못했습니다. " + (res.error || "")
          ),
        (msg) => toast("바꾸지 못했습니다. " + msg)
      );
      return;
    }

    const stop = e.target.closest("[data-stop]");
    const allow = e.target.closest("[data-allow]");
    if (!stop && !allow) return;

    if (stop && !confirm(target.name + " 님의 사용을 중지하시겠습니까?")) return;

    AUTH.callAuth(
      { action: stop ? "reject" : "approve", uid: uid },
      function (res) {
        if (!res.ok) return toast("처리하지 못했습니다. " + (res.error || ""));
        target.state = res.state;
        renderUsers();
        loadPending();
        toast(target.name + " 님을 " + res.state + " 상태로 바꿨습니다.");
      },
      (msg) => toast("처리하지 못했습니다. " + msg)
    );
  });

  /* ---------- 잡다한 도구 ---------- */

  function failRow(sel, cols, msg) {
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
