/* ============================================================
   안전본부 — 첫 화면

   흐름
   기업 선택 ─┬ 근로자 ─┬ 익명으로 신고 → report.html (코드 불필요)
              │         └ 로그인 → 접속코드 → 로그인 → index.html
              └ 관리자 ── 접속코드 → 로그인 → index.html
   맨 아래 [메인 관리자]는 기업 선택 없이 바로 로그인 → index.html
   세 구분 모두 index.html로 갑니다. 관리 화면은 거기서 들어갑니다.
   ============================================================ */

(function () {
  "use strict";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  const steps = {};
  $$("[data-step]").forEach((el) => (steps[el.dataset.step] = el));

  const backBtn = $("[data-back]");
  const companySel = $("[data-company]");

  // mode = worker | admin | owner
  let mode = "worker";
  let company = null; // { code, name }

  /* ---------- 화면 전환 ---------- */

  function show(name) {
    Object.keys(steps).forEach((k) => (steps[k].hidden = k !== name));
    backBtn.hidden = name === "pick";
    clearErrors();

    // 어느 기업으로 들어가는 중인지 각 단계 위에 적어 둡니다.
    const label = company
      ? company.name + " · " + roleLabel()
      : mode === "owner"
      ? "안전본부 전체 관리"
      : "";
    $$("[data-where]").forEach((el) => (el.textContent = label));

    const first = steps[name].querySelector("input:not([type=hidden]), select");
    if (first && first.offsetParent !== null) {
      try {
        first.focus();
      } catch (e) {}
    }
  }

  function roleLabel() {
    if (mode === "admin") return "관리자";
    if (mode === "owner") return "ADMIN";
    return "근로자";
  }

  function fail(which, msg) {
    const el = $('[data-err="' + which + '"]');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  function clearErrors() {
    $$("[data-err]").forEach((el) => {
      el.hidden = true;
      el.textContent = "";
    });
  }

  function busy(btn, on, label) {
    if (!btn) return;
    btn.disabled = on;
    if (on) {
      btn.dataset.label = btn.textContent;
      btn.textContent = label || "확인 중…";
    } else if (btn.dataset.label) {
      btn.textContent = btn.dataset.label;
    }
  }

  /* ---------- 기업 목록 ---------- */

  function loadCompanies() {
    AUTH.call({ action: "companies" }, function (res) {
      if (!res.ok) {
        companySel.innerHTML = '<option value="">목록을 불러오지 못했습니다</option>';
        fail("pick", res.error || "기업 목록을 불러오지 못했습니다.");
        return;
      }
      if (!res.rows.length) {
        companySel.innerHTML = '<option value="">등록된 기업이 없습니다</option>';
        fail("pick", "등록된 기업이 없습니다. 메인 관리자에게 문의하세요.");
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
    }, function (msg) {
      companySel.innerHTML = '<option value="">연결하지 못했습니다</option>';
      fail("pick", msg);
    });
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }

  function pickedCompany() {
    const code = companySel.value;
    if (!code) return null;
    const opt = companySel.options[companySel.selectedIndex];
    return { code: code, name: opt.textContent.trim() };
  }

  /* ---------- 이미 로그인되어 있을 때 ---------- */

  /* 로그인한 뒤 처음 보는 화면입니다.
     세 구분 모두 기업 홈(index.html)으로 갑니다. 관리자는 거기서
     머리말의 [관리자 페이지] 단추나 숫자 카드로 관리 화면에 들어갑니다.
     구분마다 다른 화면으로 보내지 마세요. 사용자 결정입니다. */
  function homeFor() {
    return "index.html";
  }

  function showSignedIn() {
    const who = AUTH.me();
    if (!who || !AUTH.token()) return;

    const box = document.createElement("div");
    box.className = "gate-signed";
    box.innerHTML =
      '<p><strong>' + esc(who.name) + "</strong>님으로 로그인되어 있습니다" +
      (who.companyName ? " <span>· " + esc(who.companyName) + "</span>" : "") +
      "</p>";

    const go = document.createElement("button");
    go.type = "button";
    go.className = "btn btn-primary btn-sm";
    go.textContent = "들어가기";
    go.addEventListener("click", () => (location.href = homeFor()));

    const out = document.createElement("button");
    out.type = "button";
    out.className = "gate-link";
    out.textContent = "로그아웃";
    out.addEventListener("click", () => {
      AUTH.signOut();
      location.reload();
    });

    const row = document.createElement("div");
    row.className = "gate-signed-row";
    row.appendChild(go);
    row.appendChild(out);
    box.appendChild(row);

    steps.pick.insertBefore(box, steps.pick.firstChild);
  }

  /* ---------- 단계별 동작 ---------- */

  $$("[data-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const picked = pickedCompany();
      if (!picked) {
        fail("pick", "기업을 먼저 선택해 주세요.");
        return;
      }
      company = picked;
      AUTH.setCompany(company);
      mode = btn.dataset.pick;

      if (mode === "worker") {
        show("worker");
      } else {
        toCode(btn);
      }
    });
  });

  /* 접속코드 단계.

     이 PC에서 [이 기업 + 이 구분]으로 이미 통과한 적이 있으면,
     그때 쓴 코드를 화면 뒤에서 한 번 확인해 보고 맞으면 그냥 넘어갑니다.
     관리자가 코드를 바꿨으면 확인이 실패하므로 다시 묻습니다.

     기억은 기업만이 아니라 구분까지 묶어서 합니다.
     근로자로 통과했다고 관리자 입구까지 열어주면 안 됩니다. */
  function toCode(trigger) {
    const saved = company ? AUTH.savedCode(company.code, mode) : "";
    if (!saved) return askCode();

    busy(trigger, true, "확인 중…");
    AUTH.call(
      { action: "verifycode", company: company.code, code: saved },
      function (res) {
        busy(trigger, false);
        if (res.ok) return toLogin();
        // 코드가 바뀌었습니다. 기억을 지우고 새로 받습니다.
        AUTH.forgetCode(company.code, mode);
        askCode("접속코드가 바뀌었습니다. 새 코드를 넣어 주세요.");
      },
      function () {
        // 인터넷이 잠깐 끊겼을 수도 있습니다. 그럴 땐 그냥 물어봅니다.
        busy(trigger, false);
        askCode();
      }
    );
  }

  function askCode(notice) {
    $("[data-code]").value = "";
    show("code");
    if (notice) fail("code", notice);
  }

  function toLogin() {
    $("[data-login-title]").textContent = roleLabel() + " 로그인";
    $$("[data-only]").forEach((el) => {
      el.hidden = el.dataset.only.split(" ").indexOf(mode) === -1;
    });
    show("login");
  }

  $("[data-go-anon]").addEventListener("click", () => {
    location.href = "report.html?c=" + encodeURIComponent(company.code);
  });

  $("[data-go-login]").addEventListener("click", function () {
    toCode($("[data-go-login]"));
  });

  $("[data-owner]").addEventListener("click", () => {
    mode = "owner";
    company = null;
    toLogin();
  });

  backBtn.addEventListener("click", () => {
    mode = "worker";
    company = null;
    show("pick");
  });

  /* ---------- 접속코드 확인 ---------- */

  $("[data-form-code]").addEventListener("submit", (e) => {
    e.preventDefault();
    clearErrors();

    const code = $("[data-code]").value.trim();
    if (!code) {
      fail("code", "접속코드를 넣어 주세요.");
      return;
    }

    const btn = $("[data-submit-code]");
    busy(btn, true);

    AUTH.call(
      { action: "verifycode", company: company.code, code: code },
      function (res) {
        busy(btn, false);
        if (!res.ok) {
          fail("code", res.error || "접속코드가 맞지 않습니다.");
          return;
        }
        // 다음부터 안 묻도록 이 PC에 기억해 둡니다 (기업 + 구분 별로).
        AUTH.rememberCode(company.code, mode, code);
        $("[data-code]").value = "";
        toLogin();
      },
      function (msg) {
        busy(btn, false);
        fail("code", msg);
      }
    );
  });

  /* ---------- 로그인 ---------- */

  $("[data-form-login]").addEventListener("submit", (e) => {
    e.preventDefault();
    clearErrors();

    const plain = $("[data-pw]").value;
    if (!plain) {
      fail("login", "비밀번호를 넣어 주세요.");
      return;
    }

    const params = {
      action: "login",
      // 원문 비밀번호는 보내지 않습니다. 여기서 한 번 뭉개서 보냅니다.
      pw: AUTH.sha256(plain),
    };

    if (mode === "worker") {
      const name = $("[data-name]").value.trim();
      const birth = $("[data-birth]").value.trim();
      if (!name || !birth) {
        fail("login", "이름과 생년월일을 넣어 주세요.");
        return;
      }
      params.role = AUTH.ROLE.WORKER;
      params.company = company.code;
      params.name = name;
      params.birth = birth;
    } else {
      const id = $("[data-loginid]").value.trim();
      if (!id) {
        fail("login", "아이디를 넣어 주세요.");
        return;
      }
      params.role = "관리자";
      params.loginId = id;
    }

    const btn = $("[data-submit-login]");
    busy(btn, true, "확인 중…");

    AUTH.call(
      params,
      function (res) {
        busy(btn, false);
        if (!res.ok) {
          fail("login", res.error || "정보가 맞지 않습니다.");
          return;
        }

        // 관리자 입구로 들어왔는데 근로자 계정이면 막습니다.
        if (mode === "admin" && res.me.role === AUTH.ROLE.WORKER) {
          fail("login", "관리자 계정이 아닙니다. 근로자는 처음으로 돌아가 [근로자]를 고르세요.");
          return;
        }
        // 메인 관리자 입구는 메인 관리자만 씁니다.
        if (mode === "owner" && res.me.role !== AUTH.ROLE.OWNER) {
          fail("login", "ADMIN 계정이 아닙니다. 처음으로 돌아가 기업을 고르세요.");
          return;
        }
        // 서버관리자·관리자가 고른 기업과 계정의 기업이 다르면 막습니다.
        if (
          mode === "admin" &&
          res.me.role !== AUTH.ROLE.OWNER &&
          company &&
          res.me.company !== company.code
        ) {
          fail("login", "이 기업의 계정이 아닙니다.");
          return;
        }

        AUTH.signIn(res.token, res.me);
        location.href = homeFor();
      },
      function (msg) {
        busy(btn, false);
        fail("login", msg);
      }
    );
  });

  /* ---------- 시작 ---------- */

  loadCompanies();
  showSignedIn();
  show("pick");
})();
