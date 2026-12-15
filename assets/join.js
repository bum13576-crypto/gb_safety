/* ============================================================
   안전본부 — 회원가입 신청

   접속코드 없이 쓸 수 있는 화면입니다.
   코드를 받으려면 승인이 먼저인데, 승인을 받으려면 신청을 해야 하니
   신청은 코드 밖에 두어야 합니다.
   ============================================================ */

(function () {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.prototype.slice.call(document.querySelectorAll(sel));

  const ROLE_ADMIN = "서브";
  const ROLE_MANAGER = "관리자";
  const ROLE_WORKER = "근로자";

  let role = ROLE_WORKER;

  /* ---------- 구분 전환 ---------- */

  function syncRole() {
    $$("[data-role]").forEach((b) =>
      b.classList.toggle("is-on", b.dataset.role === role)
    );
    // data-only가 붙은 칸은 거기 적힌 구분(띄어쓰기로 여럿)일 때만 보입니다.
    $$("[data-only]").forEach((el) => {
      el.hidden = el.dataset.only.split(" ").indexOf(role) === -1;
    });
  }

  // 아이디로 로그인하고 서명을 남기는 구분
  const needsSig = () => role === ROLE_ADMIN || role === ROLE_MANAGER;

  /* ---------- 서명 (그리는 칸은 sigpad.js가 만듭니다) ---------- */

  const pad = SIG.pad($("[data-sig]"));
  $("[data-sig-clear]").addEventListener("click", pad.clear);

  $$("[data-role]").forEach((btn) => {
    btn.addEventListener("click", () => {
      role = btn.dataset.role;
      syncRole();
      clearError();
    });
  });

  /* ---------- 기업 목록 ---------- */

  const companySel = $("[data-company]");

  AUTH.call(
    { action: "companies" },
    function (res) {
      if (!res.ok || !res.rows.length) {
        companySel.innerHTML = '<option value="">등록된 기업이 없습니다</option>';
        showError(res.error || "기업 목록을 불러오지 못했습니다.");
        return;
      }
      const saved = AUTH.company();
      companySel.innerHTML =
        '<option value="">기업을 선택하세요</option>' +
        res.rows
          .map(
            (c) =>
              '<option value="' +
              esc(c.code) +
              '"' +
              (saved && saved.code === c.code ? " selected" : "") +
              ">" +
              esc(c.name) +
              "</option>"
          )
          .join("");
    },
    function (msg) {
      companySel.innerHTML = '<option value="">연결하지 못했습니다</option>';
      showError(msg);
    }
  );

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }

  /* ---------- 오류 표시 ---------- */

  const errEl = $("[data-err]");

  function showError(msg) {
    errEl.textContent = msg;
    errEl.hidden = false;
    errEl.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function clearError() {
    errEl.hidden = true;
    errEl.textContent = "";
  }

  /* ---------- 보내기 ---------- */

  $("[data-form]").addEventListener("submit", function (e) {
    e.preventDefault();
    clearError();

    const company = companySel.value;
    const name = $("[data-name]").value.trim();
    const birth = $("[data-birth]").value.trim();
    const pw = $("[data-pw]").value;
    const pw2 = $("[data-pw2]").value;

    if (!company) return showError("소속 기업을 선택해 주세요.");
    if (!name) return showError("성함을 적어 주세요.");
    if (!birth) return showError("생년월일을 적어 주세요.");
    if (pw.length < 6) return showError("비밀번호는 6자 이상으로 정해 주세요.");
    if (pw !== pw2) return showError("비밀번호 확인이 다릅니다.");

    const params = {
      action: "join",
      role: role,
      company: company,
      name: name,
      birth: birth,
      // 원문 비밀번호는 보내지 않습니다. 여기서 한 번 뭉개서 보냅니다.
      pw: AUTH.sha256(pw),
    };

    if (needsSig()) {
      const loginId = $("[data-loginid]").value.trim();
      const tel = $("[data-tel2]").value.trim();
      const sig = pad.text();
      if (!loginId) return showError("아이디를 적어 주세요.");
      if (!tel) return showError("휴대폰 번호를 적어 주세요.");
      if (SIG.problem(sig)) return showError(SIG.problem(sig));
      params.sig = sig;
      params.loginId = loginId;
      params.email = $("[data-email]").value.trim();
      params.tel = tel;
    } else {
      const tel = $("[data-tel]").value.trim();
      if (!tel) return showError("휴대폰 번호를 적어 주세요.");
      params.tel = tel;
    }

    const btn = $("[data-submit]");
    btn.disabled = true;
    btn.textContent = "보내는 중…";

    AUTH.call(
      params,
      function (res) {
        btn.disabled = false;
        btn.textContent = "가입 신청하기";

        if (!res.ok) return showError(res.error || "신청하지 못했습니다.");

        $("[data-done-msg]").textContent =
          role === ROLE_ADMIN
            ? "안전본부에서 확인한 뒤 승인합니다. 승인되면 적어주신 연락처로 알려드립니다."
            : "소속 기업 서버관리자가 확인한 뒤 승인합니다. 승인되면 로그인하실 수 있습니다.";

        $('[data-step="form"]').hidden = true;
        $('[data-step="done"]').hidden = false;
        window.scrollTo(0, 0);
      },
      function (msg) {
        btn.disabled = false;
        btn.textContent = "가입 신청하기";
        showError(msg);
      }
    );
  });

  syncRole();
})();
