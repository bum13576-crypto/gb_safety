/* ============================================================
   안전본부 — 마이페이지 (내 정보 · 비밀번호 변경 · 서명 수정)

   화면마다 따로 만들지 않고, 이 파일 하나가 어느 화면에서든
   오른쪽 위 단추에 붙어 창을 띄웁니다.
   단추에 data-mypage 를 달아 두면 알아서 연결됩니다.

   비밀번호 변경과 서명 수정은 평소에 접혀 있고 단추를 누르면 열립니다.
   서명은 근로자가 아닌 사람(전자결재를 하는 사람)에게만 보입니다.
   서명을 그리는 칸은 sigpad.js가 만듭니다.

   비밀번호는 여기서도 원문이 나가지 않습니다.
   브라우저에서 한 번 뭉갠 값만 구글로 보냅니다.
   ============================================================ */

(function () {
  "use strict";

  if (typeof AUTH === "undefined") return;

  let box = null;
  let pad = null;

  function build() {
    if (box) return box;

    box = document.createElement("div");
    box.className = "modal";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "mypage-title");
    box.innerHTML =
      '<div class="modal-panel">' +
      '<div class="modal-head">' +
      '<h2 id="mypage-title">마이페이지</h2>' +
      "<p>내 정보를 확인하고 비밀번호와 서명을 바꿉니다.</p>" +
      "</div>" +
      '<dl class="mypage-info" data-mp-info></dl>' +

      '<div class="mypage-toggles">' +
      '<button class="btn btn-secondary btn-sm" type="button" aria-expanded="false" aria-controls="mp-sec-pw" data-mp-open="pw">비밀번호 변경</button>' +
      '<button class="btn btn-secondary btn-sm" type="button" aria-expanded="false" aria-controls="mp-sec-sig" data-mp-open="sig">서명 수정</button>' +
      "</div>" +

      // 비밀번호 변경
      '<form class="mypage-sec" id="mp-sec-pw" data-mp-sec="pw" data-mp-form novalidate hidden>' +
      '<div class="field">' +
      '<label class="field-label" for="mp-old">지금 쓰는 비밀번호</label>' +
      '<input class="input" id="mp-old" type="password" autocomplete="current-password" data-mp-old />' +
      "</div>" +
      '<div class="field">' +
      '<label class="field-label" for="mp-new">새 비밀번호</label>' +
      '<input class="input" id="mp-new" type="password" autocomplete="new-password" data-mp-new />' +
      '<p class="field-hint">6자 이상</p>' +
      "</div>" +
      '<div class="field">' +
      '<label class="field-label" for="mp-new2">새 비밀번호 확인</label>' +
      '<input class="input" id="mp-new2" type="password" autocomplete="new-password" data-mp-new2 />' +
      '<p class="field-error" data-mp-err hidden></p>' +
      '<p class="mypage-done" data-mp-done hidden>비밀번호를 바꿨습니다.</p>' +
      "</div>" +
      '<button class="btn btn-primary" type="submit" data-mp-save>변경하기</button>' +
      "</form>" +

      // 서명 수정
      '<div class="mypage-sec" id="mp-sec-sig" data-mp-sec="sig" hidden>' +
      '<p class="field-label" id="mp-sig-label">서명 <span class="field-note">(전자결재용)</span></p>' +
      '<canvas class="sigpad" width="600" height="200" role="img" aria-labelledby="mp-sig-label" data-mp-sig></canvas>' +
      '<div class="sigpad-foot">' +
      '<p class="field-hint">손가락이나 마우스로 네모 안에 서명해 주세요.</p>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-mp-sigclear>지우기</button>' +
      "</div>" +
      '<p class="field-error" data-mp-sigerr hidden></p>' +
      '<button class="btn btn-primary" type="button" data-mp-sigsave>서명 저장</button>' +
      "</div>" +

      '<div class="btn-row mypage-foot">' +
      '<button class="btn btn-ghost" type="button" data-mp-close>닫기</button>' +
      "</div>" +
      "</div>";

    document.body.appendChild(box);

    pad = SIG.pad(box.querySelector("[data-mp-sig]"));

    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-mp-close]")) return close();
      const opener = e.target.closest("[data-mp-open]");
      if (opener) return toggle(opener.dataset.mpOpen);
      if (e.target.closest("[data-mp-sigclear]")) return pad.clear();
      if (e.target.closest("[data-mp-sigsave]")) return saveSig();
    });
    box.querySelector("[data-mp-form]").addEventListener("submit", submit);

    return box;
  }

  /* 한 번에 한 칸만 엽니다. 열린 칸의 단추를 다시 누르면 접힙니다. */
  function toggle(name) {
    box.querySelectorAll("[data-mp-sec]").forEach(function (sec) {
      const on = sec.dataset.mpSec === name && sec.hidden;
      sec.hidden = !on;
      box.querySelector('[data-mp-open="' + sec.dataset.mpSec + '"]').setAttribute("aria-expanded", String(on));
      if (on && name === "pw") box.querySelector("[data-mp-old]").focus();
    });
  }

  let lastFocus = null;

  function open() {
    const me = AUTH.me();
    if (!me) {
      location.href = GATE_PAGE;
      return;
    }

    build();
    fillInfo(me);
    reset(me);

    lastFocus = document.activeElement;
    box.classList.add("open");
    document.body.style.overflow = "hidden";
    setTimeout(function () {
      box.querySelector("[data-mp-open]").focus();
    }, 30);
  }

  function close() {
    if (!box) return;
    box.classList.remove("open");
    document.body.style.overflow = "";
    if (lastFocus) {
      try {
        lastFocus.focus();
      } catch (e) {}
    }
  }

  function reset(me) {
    box.querySelector("[data-mp-form]").reset();
    box.querySelectorAll("[data-mp-err], [data-mp-done], [data-mp-sigerr], [data-mp-sec]").forEach(function (el) {
      el.hidden = true;
    });
    box.querySelectorAll("[data-mp-open]").forEach(function (b) {
      b.setAttribute("aria-expanded", "false");
    });
    // 근로자는 결재를 하지 않으므로 서명 단추가 없습니다.
    box.querySelector('[data-mp-open="sig"]').hidden = me.role === AUTH.ROLE.WORKER;
    pad.load(me.sig || "");
  }

  function fillInfo(me) {
    const rows = [
      ["이름", me.name],
      ["구분", roleLabel(me.role)],
      ["권한", me.perm],
      ["소속 기업", me.companyName],
      ["아이디", me.loginId],
      ["휴대폰", me.tel],
      ["이메일", me.email],
    ].filter(function (pair) {
      return pair[1];
    });

    box.querySelector("[data-mp-info]").innerHTML = rows
      .map(function (pair) {
        return (
          "<div><dt>" + esc(pair[0]) + "</dt><dd>" + esc(pair[1]) + "</dd></div>"
        );
      })
      .join("");
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* ---------- 서명 저장 ---------- */

  function saveSig() {
    const err = box.querySelector("[data-mp-sigerr]");
    err.hidden = true;
    const sig = pad.text();
    const problem = SIG.problem(sig);
    if (problem) {
      err.textContent = problem;
      err.hidden = false;
      return;
    }

    const button = box.querySelector("[data-mp-sigsave]");
    button.disabled = true;
    button.textContent = "저장하는 중…";

    AUTH.callAuth(
      { action: "setsig", sig: sig },
      function (res) {
        button.disabled = false;
        button.textContent = "서명 저장";
        if (!res.ok) {
          err.textContent = res.error || "저장하지 못했습니다.";
          err.hidden = false;
          return;
        }
        // 이 브라우저가 들고 있는 내 정보에도 새 서명을 넣어 둡니다.
        const me = AUTH.me();
        me.sig = res.sig;
        AUTH.signIn(AUTH.token(), me);
        if (typeof toast === "function") toast("서명을 저장했습니다.");
        toggle("sig");
      },
      function (msg) {
        button.disabled = false;
        button.textContent = "서명 저장";
        err.textContent = msg;
        err.hidden = false;
      }
    );
  }

  /* ---------- 비밀번호 보내기 ---------- */

  function submit(e) {
    e.preventDefault();

    const err = box.querySelector("[data-mp-err]");
    const done = box.querySelector("[data-mp-done]");
    err.hidden = true;
    done.hidden = true;

    const now = box.querySelector("[data-mp-old]").value;
    const next = box.querySelector("[data-mp-new]").value;
    const again = box.querySelector("[data-mp-new2]").value;

    if (!now) return fail("지금 쓰는 비밀번호를 넣어 주세요.");
    if (next.length < 6) return fail("새 비밀번호는 6자 이상으로 정해 주세요.");
    if (next !== again) return fail("새 비밀번호 확인이 다릅니다.");
    if (now === next) return fail("지금 쓰시는 비밀번호와 같습니다.");

    const button = box.querySelector("[data-mp-save]");
    button.disabled = true;
    button.textContent = "바꾸는 중…";

    AUTH.callAuth(
      {
        action: "changepw",
        // 원문 비밀번호는 보내지 않습니다. 여기서 한 번 뭉개서 보냅니다.
        old: AUTH.sha256(now),
        pw: AUTH.sha256(next),
      },
      function (res) {
        button.disabled = false;
        button.textContent = "변경하기";
        if (!res.ok) return fail(res.error || "바꾸지 못했습니다.");

        box.querySelector("[data-mp-form]").reset();
        done.hidden = false;
        if (typeof toast === "function") toast("비밀번호를 바꿨습니다.");
        setTimeout(close, 1600);
      },
      function (msg) {
        button.disabled = false;
        button.textContent = "변경하기";
        fail(msg);
      }
    );

    function fail(message) {
      err.textContent = message;
      err.hidden = false;
    }
  }

  /* ---------- 단추 연결 ---------- */

  // 머리말은 화면이 그려진 뒤에 다시 그려질 수 있으므로 문서 전체에서 받습니다.
  document.addEventListener("click", function (e) {
    if (!e.target.closest("[data-mypage]")) return;
    e.preventDefault();
    open();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && box && box.classList.contains("open")) close();
  });

  window.MYPAGE = { open: open, close: close };
})();
