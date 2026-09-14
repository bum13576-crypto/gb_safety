/* ============================================================
   안전본부 — 휴대폰 번호 자동 하이픈

   숫자만 눌러도 010-1234-5678 처럼 "-"가 알아서 들어갑니다.
   화면에 <input type="tel"> 이 있으면 자동으로 붙습니다.
   붙이고 싶지 않은 칸에는 data-no-telmask 를 달아 두세요.
   ============================================================ */

(function () {
  "use strict";

  /* 자릿수 나누는 규칙
       02        서울    → 02-123-4567 / 02-1234-5678
       050x      안심번호 → 0507-1234-5678
       그 밖      → 010-1234-5678 (11자리) / 031-123-4567 (10자리)  */
  function formatTel(raw) {
    let d = String(raw || "").replace(/\D/g, "");
    if (!d) return "";

    let head, mid;
    if (d.indexOf("02") === 0) {
      d = d.slice(0, 10);
      head = 2;
      mid = d.length > 9 ? 4 : 3;
    } else if (/^050\d/.test(d)) {
      d = d.slice(0, 12);
      head = 4;
      mid = 4;
    } else {
      d = d.slice(0, 11);
      head = 3;
      mid = d.length > 10 ? 4 : 3;
    }

    if (d.length <= head) return d;
    if (d.length <= head + mid) return d.slice(0, head) + "-" + d.slice(head);
    return (
      d.slice(0, head) + "-" +
      d.slice(head, head + mid) + "-" +
      d.slice(head + mid)
    );
  }

  function attach(el) {
    if (el.dataset.telmask === "on") return;
    el.dataset.telmask = "on";

    el.addEventListener("input", function () {
      // 커서 앞에 숫자가 몇 개 있었는지 세어 두고, 고친 뒤 그 자리로 돌려놓습니다.
      // 이게 없으면 가운데를 고칠 때 커서가 맨 뒤로 튑니다.
      const caret = el.selectionStart;
      const before = el.value.slice(0, caret).replace(/\D/g, "").length;

      const out = formatTel(el.value);
      if (out === el.value) return;
      el.value = out;

      let pos = 0;
      let seen = 0;
      while (pos < out.length && seen < before) {
        if (/\d/.test(out.charAt(pos))) seen++;
        pos++;
      }
      try {
        el.setSelectionRange(pos, pos);
      } catch (e) {}
    });

    /* 지우기(백스페이스)가 "-" 위에서 먹히지 않는 문제를 막습니다.
       "-"만 지우면 다시 붙어서 아무 일도 안 일어난 것처럼 보입니다.
       그래서 "-" 앞의 숫자까지 같이 지웁니다. */
    el.addEventListener("keydown", function (e) {
      if (e.key !== "Backspace") return;
      if (el.selectionStart !== el.selectionEnd) return;
      const at = el.selectionStart;
      if (at > 0 && el.value.charAt(at - 1) === "-") {
        e.preventDefault();
        el.value = el.value.slice(0, at - 2) + el.value.slice(at);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        try {
          el.setSelectionRange(at - 2, at - 2);
        } catch (err) {}
      }
    });

    // 붙여넣기 등으로 이미 값이 들어 있으면 한 번 다듬어 둡니다.
    if (el.value) el.value = formatTel(el.value);
  }

  function scan() {
    document
      .querySelectorAll('input[type="tel"]:not([data-no-telmask])')
      .forEach(attach);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scan);
  } else {
    scan();
  }

  window.TEL = { format: formatTel, attach: attach };
})();
