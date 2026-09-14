/* ============================================================
   안전본부 — 마이페이지 (비밀번호 변경)

   화면마다 따로 만들지 않고, 이 파일 하나가 어느 화면에서든
   오른쪽 위 단추에 붙어 창을 띄웁니다.
   단추에 data-mypage 를 달아 두면 알아서 연결됩니다.

   비밀번호는 여기서도 원문이 나가지 않습니다.
   브라우저에서 한 번 뭉갠 값만 구글로 보냅니다.
   ============================================================ */

(function () {
  "use strict";

  if (typeof AUTH === "undefined") return;

  let box = null;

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
      "<p>내 정보를 확인하고 비밀번호를 바꿉니다.</p>" +
      "</div>" +
      '<dl class="mypage-info" data-mp-info></dl>' +
      '<form data-mp-form novalidate>' +
      '<p class="mypage-subtitle">비밀번호 변경</p>' +
      '<div class="field">' +
      '<label class="field-label" for="mp-old">지금 쓰는 비밀번호</label>' +
      '<input class="input" id="mp-old" type="password" autocomplete="current-password" data-mp-old />' +
      "</div>" +
      '<div class="field">' +
      '<label class="field-label" for="mp-new">새 비밀번호</label>' +
      '<input class="input" id="mp-new" type="password" autocomplete="new-password" data-mp-new />' +
      '<p class="field-hint">6자 이상. 다른 곳에서 쓰시는 비밀번호는 쓰지 마세요.</p>' +
      "</div>" +
      '<div class="field">' +
      '<label class="field-label" for="mp-new2">새 비밀번호 확인</label>' +
      '<input class="input" id="mp-new2" type="password" autocomplete="new-password" data-mp-new2 />' +
      '<p class="field-error" data-mp-err hidden></p>' +
      '<p class="mypage-done" data-mp-done hidden>비밀번호를 바꿨습니다.</p>' +
      "</div>" +
      '<div class="btn-row">' +
      '<button class="btn btn-primary" type="submit" data-mp-save>변경하기</button>' +
      '<button class="btn btn-ghost" type="button" data-mp-close>닫기</button>' +
      "</div>" +
      "</form>" +
      "</div>";

    document.body.appendChild(box);

    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-mp-close]")) close();
    });
    box.querySelector("[data-mp-form]").addEventListener("submit", submit);

    return box;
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
    reset();

    lastFocus = document.activeElement;
    box.classList.add("open");
    document.body.style.overflow = "hidden";
    setTimeout(function () {
      box.querySelector("[data-mp-old]").focus();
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

  function reset() {
    box.querySelector("[data-mp-form]").reset();
    box.querySelector("[data-mp-err]").hidden = true;
    box.querySelector("[data-mp-done]").hidden = true;
  }

  function fillInfo(me) {
    const rows = [
      ["이름", me.name],
      ["구분", roleLabel(me.role)],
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

  function roleLabel(role) {
    if (role === AUTH.ROLE.OWNER) return "메인 관리자";
    if (role === AUTH.ROLE.ADMIN) return "관리자";
    return "근로자";
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* ---------- 보내기 ---------- */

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
