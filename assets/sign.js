/* ============================================================
   안전본부 — 외부업체 책임자 서명 (sign.html)

   작업허가서 작성자가 [업체 서명 받기]로 만든 링크를 문자로 받아 들어옵니다.
   주소에 허가번호(no)와 비밀 글자(k)가 있고, 구글 쪽이 그 둘이 맞는지만 봅니다.
   업체 책임자는 계정이 없으므로 로그인은 받지 않습니다.
   ============================================================ */

(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const no = q.get("no") || "";
  const key = q.get("k") || "";

  const state = $("[data-state]");
  const say = (msg) => {
    state.textContent = msg;
    state.hidden = false;
  };

  if (!no || !key) {
    say("링크가 올바르지 않습니다. 받은 문자의 링크를 다시 눌러 주세요.");
    return;
  }

  const pad = SIG.pad($("[data-sig]"));
  $("[data-sig-clear]").addEventListener("click", pad.clear);

  const day = (v) => String(v || "").slice(0, 10);

  function show(p) {
    const rows = [
      ["기업", p.companyName],
      ["허가번호", p.no],
      ["공사명", p.project],
      ["업체명", p.vendor],
      ["안전/작업 책임자", p.chief],
      ["작업 종류", String(p.kinds || "").replace("기타", p.kindEtc ? "기타(" + p.kindEtc + ")" : "기타")],
      ["작업 기간", day(p.from) + " ~ " + day(p.to)],
      ["작업 장소", p.place],
      ["작업 내용", p.content],
      ["기계·기구·장비", p.equip],
    ].filter((r) => r[1]);
    $("[data-dl]").innerHTML = rows
      .map((r) => "<dt>" + escapeHtml(r[0]) + "</dt><dd>" + escapeHtml(r[1]) + "</dd>")
      .join("");

    // 시트에는 "[화기 작업] 소화기 비치" 꼴로 한 줄씩 들어 있습니다.
    const checks = String(p.checks || "").split("\n").filter(Boolean);
    $("[data-checks]").innerHTML = checks.map((c) => "<li>" + escapeHtml(c) + "</li>").join("");
    $("[data-checks-wrap]").hidden = !checks.length;

    $("[data-body]").hidden = false;
    state.hidden = true;

    if (p.signed) return done("이미 서명하셨습니다. (" + day(p.signedAt) + ") 감사합니다.");
    if (!p.open) return done("이미 안전관리자 검토가 끝났거나 반려된 허가서라 서명할 수 없습니다. 담당자에게 문의해 주세요.");
  }

  // 서명이 끝났거나 받을 수 없으면 서명 칸을 치우고 안내만 남깁니다.
  function done(msg) {
    $("[data-form]").hidden = true;
    say(msg);
    $("[data-body]").appendChild(state);
  }

  AUTH.call(
    { action: "chiefview", no: no, key: key },
    (res) => (res.ok ? show(res.permit) : say(res.error || "불러오지 못했습니다.")),
    (msg) => say(msg)
  );

  const submit = $("[data-submit]");
  $("[data-form]").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!$("[data-agree]").checked) return toast("내용을 확인했다는 칸에 체크해 주세요.");
    const sig = pad.text();
    const problem = SIG.problem(sig);
    if (problem) return toast(problem);

    submit.disabled = true;
    submit.textContent = "보내는 중…";
    const back = () => {
      submit.disabled = false;
      submit.textContent = "서명 제출";
    };
    AUTH.call(
      { action: "chiefsign", no: no, key: key, sig: sig },
      (res) => {
        back();
        if (!res.ok) return toast(res.error || "서명을 보내지 못했습니다.");
        done("서명이 접수되었습니다. 감사합니다. 이 창은 닫으셔도 됩니다.");
      },
      (msg) => {
        back();
        toast("서명을 보내지 못했습니다. " + msg);
      }
    );
  });
})();
