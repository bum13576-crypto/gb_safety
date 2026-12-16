/* ============================================================
   안전본부 — 안전작업허가 (permit.html)

   흐름  관리 부서 담당자 작성 → 안전관리자 허가 → 안전팀장 승인 → 게시
         검토·승인 단계에서 반려되면 작성자가 고쳐서 새로 올립니다.

   한 화면에 세 가지가 번갈아 나옵니다.
     목록   [data-list-view]   — 내가 처리할 것 + 기업 허가서 전체
     작성   [data-form-view]   — 안전신문고와 같은 순서형 폼
     출력   [data-print-view]  — 종이 양식과 같은 모양, 인쇄용

   ★ 체크 항목의 문구는 permit.html에만 있습니다. 시트에 적히는 글자와
     출력물이 전부 거기서 읽어 옵니다. 사전을 따로 만들지 마세요.
   ★ 누가 무엇을 볼 수 있고 누를 수 있는지는 구글 쪽(.gs)이 판정합니다.
     여기서 단추를 숨기는 것은 보기 좋게 하려는 것일 뿐입니다.
   ============================================================ */

(function () {
  "use strict";

  const me = AUTH.guard();
  if (!me) return;

  const $ = (s, root) => (root || document).querySelector(s);
  const $$ = (s, root) => Array.prototype.slice.call((root || document).querySelectorAll(s));

  const form = $("#permit-form");
  const views = {
    list: $("[data-list-view]"),
    form: $("[data-form-view]"),
    print: $("[data-print-view]"),
  };

  const S_SAFETY = "검토 대기"; // 안전관리자 차례
  const S_LEADER = "승인 대기"; // 안전팀장 차례
  const S_OK = "허가";
  const S_REJECT = "반려";
  const S_CLOSED = "종료";

  let rows = [];
  // 구글 답이 오기 전 첫 화면을 정하려고 미리 짐작합니다. 답이 오면 그 값으로 바뀝니다.
  let can = { write: !!me.company && me.role !== AUTH.ROLE.WORKER, safety: false, leader: false };
  // 왼쪽(내가 작성한)과 오른쪽(전체) 거르기는 따로 움직입니다.
  const filters = { mine: "", all: "" };

  function show(name) {
    Object.keys(views).forEach((k) => (views[k].hidden = k !== name));
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /* ============================================================
     목록
     ============================================================ */

  function load(after) {
    AUTH.callAuth(
      { action: "permits" },
      function (res) {
        if (!res.ok) {
          failed(res.error);
        } else {
          rows = res.rows || [];
          can = res.can || can;
          render();
        }
        if (after) after();
      },
      function (msg) {
        failed(msg);
        if (after) after();
      }
    );
  }

  function failed(msg) {
    $("[data-count]").textContent = msg || "불러오지 못했습니다.";
  }

  function day(v) {
    return String(v || "").slice(0, 10);
  }

  // 화면에 보일 상태와 뱃지 색. "허가"는 오늘 날짜에 따라 셋으로 나눠 보여 줍니다.
  function phase(r) {
    if (r.status === S_OK) {
      const t = todayISO();
      if (day(r.to) && t > day(r.to)) return ["기간 만료", "badge-a"];
      if (day(r.from) && t < day(r.from)) return ["허가 · 작업 전", "badge-c"];
      return ["허가 · 작업 중", "badge-c"];
    }
    // 업체 책임자 서명이 먼저입니다. 서명이 들어와야 안전관리자 차례가 됩니다.
    if (r.status === S_SAFETY && !r.chiefSig) return ["업체 서명 대기", "badge-b"];
    if (r.status === S_SAFETY) return ["안전관리자 검토 대기", "badge-b"];
    if (r.status === S_LEADER) return ["안전팀장 승인 대기", "badge-b"];
    if (r.status === S_REJECT) return ["반려", "badge-a"];
    if (r.status === S_CLOSED) return ["종료", "badge-neutral"];
    return [r.status || "-", "badge-neutral"];
  }

  function myTurn(r) {
    return (r.status === S_SAFETY && can.safety && !!r.chiefSig) || (r.status === S_LEADER && can.leader);
  }

  function matches(r, filter) {
    if (!filter) return true;
    if (filter === "wait") return r.status === S_SAFETY || r.status === S_LEADER;
    return r.status === filter;
  }

  /* 처음에는 몇 장만 보이고, 더보기를 누를 때마다 같은 수만큼 더 보입니다.
     위 "내가 처리할 허가서"는 2열 × 2줄 = 4장, 아래 두 칸은 3장씩. */
  const STEP = { todo: 4, mine: 3, all: 3 };
  const limits = { todo: 4, mine: 3, all: 3 };

  function fill(key, box, list) {
    box.innerHTML = list.slice(0, limits[key]).map(card).join("");
    const more = $('[data-more="' + key + '"]');
    const left = list.length - limits[key];
    more.hidden = left <= 0;
    more.textContent = "더보기 (" + left + "건 더 있음)";
  }

  $$("[data-more]").forEach((b) =>
    b.addEventListener("click", () => {
      limits[b.dataset.more] += STEP[b.dataset.more];
      render();
    })
  );

  function render() {
    /* 한 허가서는 한 곳에만 나옵니다.
       내가 쓴 것 → 왼쪽(내 차례여도 왼쪽 카드에 허가 단추가 붙습니다)
       남이 쓴 것 중 내 차례 → 위 "내가 처리할 허가서"
       나머지 → 오른쪽 */
    const mine = rows.filter((r) => r.authorUid === me.uid);
    const todo = rows.filter((r) => r.authorUid !== me.uid && myTurn(r));
    const others = rows.filter((r) => r.authorUid !== me.uid && !myTurn(r));

    $("[data-todo-wrap]").hidden = !todo.length;
    fill("todo", $("[data-todo]"), todo);

    $("[data-mine-wrap]").hidden = !can.write && !mine.length;
    const mineShown = mine.filter((r) => matches(r, filters.mine));
    fill("mine", $("[data-mine]"), mineShown);
    $("[data-mine-empty]").hidden = mineShown.length > 0;
    $("[data-mine-empty]").textContent = mine.length
      ? "해당하는 허가서가 없습니다."
      : "아직 작성한 허가서가 없습니다.";
    $("[data-mine-count]").textContent = mine.length + "건";

    const list = others.filter((r) => matches(r, filters.all));
    fill("all", $("[data-rows]"), list);
    $("[data-empty]").hidden = list.length > 0;

    const live = others.filter((r) => phase(r)[0] === "허가 · 작업 중").length;
    $("[data-count]").textContent =
      "모두 " + others.length + "건 · 오늘 작업 중 " + live + "건";

    // 메인 서버관리자는 소속 기업이 없어 어느 기업 허가서인지 정할 수 없습니다.
    $("[data-new]").hidden = !can.write;
  }

  function kindsLine(r) {
    return String(r.kinds || "").replace("기타", r.kindEtc ? "기타(" + r.kindEtc + ")" : "기타");
  }

  function card(r) {
    const tag = phase(r);
    const esc = escapeHtml;

    const acts = ['<button class="btn btn-secondary btn-sm" type="button" data-act="view">허가서 보기 · 인쇄</button>'];
    if (myTurn(r)) {
      const first = r.status === S_SAFETY;
      acts.push(
        '<button class="btn btn-primary btn-sm" type="button" data-act="' +
          (first ? "review" : "approve") + '">' + (first ? "허가" : "최종 승인") + "</button>",
        '<button class="btn btn-secondary btn-sm" type="button" data-act="reject">반려</button>'
      );
    }
    if (r.status === S_OK && (r.authorUid === me.uid || can.safety)) {
      acts.push('<button class="btn btn-secondary btn-sm" type="button" data-act="close">작업 종료</button>');
    }
    if (r.status === S_REJECT && r.authorUid === me.uid) {
      acts.push('<button class="btn btn-secondary btn-sm" type="button" data-act="redo">이 내용으로 다시 작성</button>');
    }
    // 결재 취소: 결재한 본인만, 다음 사람이 결재하기 전까지(팀장은 종료 전까지).
    if ((r.status === S_LEADER && r.safetyUid === me.uid) || (r.status === S_OK && r.leaderUid === me.uid)) {
      acts.push('<button class="btn btn-secondary btn-sm" type="button" data-act="cancel">결재 취소</button>');
    }
    // 수정·삭제는 안전관리자가 허가하기 전(검토 대기)까지, 작성자 본인만.
    if (r.status === S_SAFETY && r.authorUid === me.uid) {
      acts.push(
        '<button class="btn btn-secondary btn-sm" type="button" data-act="edit">수정</button>',
        '<button class="btn btn-secondary btn-sm" type="button" data-act="delete">삭제</button>'
      );
    }
    // 외부업체 책임자는 계정이 없어 작성자가 서명 링크를 문자로 보냅니다(sign.html).
    if (r.authorUid === me.uid && !r.chiefSig && [S_SAFETY, S_LEADER, S_OK].indexOf(r.status) !== -1) {
      acts.push('<button class="btn btn-secondary btn-sm" type="button" data-act="chieflink">업체 서명 받기</button>');
    }

    const sign = [
      r.chiefSig ? "업체 " + (r.chief || "책임자") + " 서명" : "",
      r.safetyName ? "안전관리자 " + r.safetyName + " " + day(r.safetyAt) : "",
      r.leaderName ? "안전팀장 " + r.leaderName + " " + day(r.leaderAt) : "",
    ].filter(Boolean).join(" · ");

    return (
      '<article class="history-item" data-no="' + esc(r.no) + '">' +
      '<div class="history-item-head">' +
      '<span class="history-no">' + esc(r.no) + "</span>" +
      '<span class="badge ' + tag[1] + '">' + esc(tag[0]) + "</span>" +
      "</div>" +
      '<p class="history-meta">' + esc(day(r.createdAt)) + " 작성 · " +
      esc(r.dept) + " " + esc(r.manager) +
      (me.role === AUTH.ROLE.OWNER ? " · " + esc(r.companyName || r.company) : "") +
      "</p>" +
      '<p class="permit-title">' + esc(r.project) + " <span>" + esc(r.vendor) + "</span></p>" +
      '<p class="history-where">' + esc(kindsLine(r)) + " · " +
      esc(day(r.from)) + " ~ " + esc(day(r.to)) + " · " + esc(r.place) + "</p>" +
      // 반려된 것은 결재 줄 대신 반려 사유만 보여 줍니다(카드 높이를 한 줄로 맞추려고). 결재 기록은 허가서 보기에 있습니다.
      (sign && r.status !== S_REJECT ? '<p class="history-done">' + esc(sign) + "</p>" : "") +
      (r.status === S_REJECT
        ? '<p class="permit-reject">반려 (' + esc(r.rejectName) + ") : " + esc(r.rejectReason) + "</p>"
        : "") +
      '<div class="btn-row permit-acts">' + acts.join("") + "</div>" +
      "</article>"
    );
  }

  $$("[data-pfilter]").forEach((b) =>
    b.addEventListener("click", () => {
      const group = b.closest("[data-fgroup]");
      filters[group.dataset.fgroup] = b.dataset.pfilter;
      limits[group.dataset.fgroup] = STEP[group.dataset.fgroup]; // 거르기를 바꾸면 다시 처음 몇 장부터
      $$("[data-pfilter]", group).forEach((x) => x.classList.toggle("on", x === b));
      render();
    })
  );

  /* ---------- 허가 · 승인 · 반려 · 종료 ---------- */

  const ASK = {
    review: "허가서를 허가하시겠습니까?\n안전팀장 승인 단계로 넘어갑니다.",
    approve: "허가서를 최종 승인하시겠습니까?\n승인하면 작업을 시작할 수 있습니다.",
    close: "작업이 끝났습니까?\n허가서를 종료로 바꿉니다.",
    delete: "허가서를 삭제하시겠습니까?\n지운 허가서는 되살릴 수 없습니다.",
    cancel: "결재를 취소하시겠습니까?\n내 서명이 빠지고 허가서가 바로 앞 단계로 돌아갑니다.",
  };
  const DONE = {
    review: "허가했습니다. 안전팀장 승인을 기다립니다.",
    approve: "최종 승인했습니다. 허가서를 인쇄해 입간판에 붙여 주세요.",
    reject: "반려했습니다. 작성자에게 사유가 전달됩니다.",
    close: "작업 종료로 바꿨습니다.",
    delete: "허가서를 삭제했습니다.",
    cancel: "결재를 취소했습니다.",
  };

  // 같은 허가서가 위(내가 처리할 것)와 아래(목록)에 같이 나오므로 한 곳에서 받습니다.
  views.list.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const no = btn.closest("[data-no]").dataset.no;
    const r = rows.filter((x) => x.no === no)[0];
    if (!r) return;

    const act = btn.dataset.act;
    if (act === "view") return openSheet(r);
    if (act === "redo") return openForm(r);
    if (act === "edit") return openForm(r, true);
    if (act === "chieflink") return chiefLink(r, btn);

    let reason = "";
    if (act === "reject") {
      reason = prompt("반려 사유를 적어 주세요. 작성자에게 그대로 전달됩니다.");
      if (reason === null) return;
      if (!reason.trim()) return toast("반려 사유를 적어 주세요.");
    } else if (!confirm("「" + r.project + "」 " + ASK[act])) {
      return;
    }

    btn.disabled = true;
    AUTH.callAuth(
      { action: "permitact", no: no, act: act, reason: reason.trim() },
      function (res) {
        btn.disabled = false;
        if (!res.ok) return toast("처리하지 못했습니다. " + (res.error || ""));
        if (res.deleted) {
          rows = rows.filter((x) => x !== r);
          render();
          return toast(DONE[act]);
        }
        Object.assign(r, res.row);
        render();
        toast(DONE[act]);
      },
      function (msg) {
        btn.disabled = false;
        toast("처리하지 못했습니다. " + msg);
      }
    );
  });

  /* ---------- 업체 책임자 서명 링크 ---------- */

  function chiefLink(r, btn) {
    btn.disabled = true;
    AUTH.callAuth(
      { action: "chieflink", no: r.no },
      function (res) {
        btn.disabled = false;
        if (!res.ok) return toast("링크를 만들지 못했습니다. " + (res.error || ""));
        const url =
          location.href.replace(/[^/]*([?#].*)?$/, "") +
          "sign.html?no=" + encodeURIComponent(r.no) + "&k=" + encodeURIComponent(res.key);
        const text = "[안전작업허가] 「" + r.project + "」 업체 책임자 서명을 부탁드립니다.";

        // 내 PC 파일로 연 주소는 업체 휴대폰에서 열리지 않습니다. 사이트를 인터넷에 올린 뒤에 됩니다.
        if (location.protocol === "file:") {
          return openLinkModal(
            url,
            "지금은 사이트가 이 PC의 파일로 열려 있어서, 업체 휴대폰에서는 이 링크가 열리지 않습니다. " +
              "사이트를 인터넷에 올린 뒤부터 동작합니다. (이 PC에서는 시험해 볼 수 있습니다)"
          );
        }
        // 휴대폰이면 문자·카톡 보내기 창이 바로 뜹니다.
        if (navigator.share) {
          navigator.share({ title: "업체 책임자 서명", text: text, url: url }).catch(() => {});
          return;
        }
        // PC면 복사해서 문자에 붙여 넣게 합니다.
        openLinkModal(url, "복사한 뒤 업체 책임자에게 문자로 붙여 넣어 보내 주세요.");
      },
      function (msg) {
        btn.disabled = false;
        toast("링크를 만들지 못했습니다. " + msg);
      }
    );
  }

  // 링크 창. 브라우저 기본 창(prompt)은 단추 글자를 바꿀 수 없어서 따로 만들었습니다.
  const linkModal = $("[data-link-modal]");
  const linkUrl = $("[data-link-url]");

  function openLinkModal(url, note) {
    $("[data-link-note]").textContent = note;
    linkUrl.value = url;
    linkModal.classList.add("open");
    linkUrl.select();
  }

  function closeLinkModal() {
    linkModal.classList.remove("open");
  }

  $("[data-link-close]").addEventListener("click", closeLinkModal);
  linkModal.addEventListener("click", (e) => {
    if (e.target === linkModal) closeLinkModal(); // 바깥 어두운 곳을 누르면 닫힘
  });

  $("[data-link-copy]").addEventListener("click", () => {
    const done = () => {
      closeLinkModal();
      toast("서명 링크를 복사했습니다. 업체 책임자에게 문자로 붙여 넣어 보내 주세요.");
    };
    // 옛 방식(execCommand)은 클립보드 권한이 없을 때를 대비한 것입니다.
    const fallback = () => {
      linkUrl.select();
      if (document.execCommand("copy")) done();
      else toast("복사하지 못했습니다. 주소를 길게 눌러 직접 복사해 주세요.");
    };
    if (navigator.clipboard) navigator.clipboard.writeText(linkUrl.value).then(done, fallback);
    else fallback();
  });

  $("[data-new]").addEventListener("click", () => openForm(null));
  $("[data-to-list]").addEventListener("click", () => show("list"));

  /* ============================================================
     작성
     ============================================================ */

  function text(el) {
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function val(sel) {
    return $(sel, form).value.trim();
  }

  function pickedKinds() {
    return $$('input[name="kind"]:checked', form).map((i) => i.value);
  }

  function kindLabel(input) {
    return text(input.closest("label"));
  }

  function groupTitle(g) {
    return text($(".checkgroup-title", g));
  }

  // 지금 화면에 나와 있는 체크 묶음 (고른 작업 + 공통)
  function shownGroups() {
    return $$("[data-group]", form).filter((g) => !g.hidden);
  }

  // 지금 화면에 나와 있는 제출 서류 묶음 (고른 작업 + 공통)
  function shownPapers() {
    return $$("[data-paper]", form).filter((g) => !g.hidden);
  }

  function syncKinds() {
    const picked = pickedKinds();
    $$("[data-when]", form).forEach((el) => {
      const on = el.dataset.when.split(" ").some((k) => picked.indexOf(k) !== -1);
      el.hidden = !on;
      if (!on) $$(".field-error.show", el).forEach((x) => x.classList.remove("show"));
    });
    updateSteps();
  }

  $$('input[name="kind"]', form).forEach((el) =>
    el.addEventListener("change", () => {
      clearGroupError("kind");
      syncKinds();
    })
  );

  // 묶음 안에서 하나라도 체크하면 그 묶음의 오류 문구를 지웁니다.
  $$("[data-group]", form).forEach((g) =>
    g.addEventListener("change", () => clearGroupError("g-" + g.dataset.group))
  );

  $$(".input, .textarea", form).forEach((el) => {
    el.addEventListener("input", () => clearError(el));
    el.addEventListener("change", () => clearError(el));
  });

  /* ---------- 작성 순서 표시 (입력됨 / 미입력 두 가지뿐) ---------- */

  function blockDone(n) {
    if (n === 0) {
      const k = pickedKinds();
      return k.length > 0 && (k.indexOf("etc") === -1 || !!val("#kind-etc"));
    }
    if (n === 1) return !!val("#project") && !!val("#vendor");
    if (n === 2) return !!val("#from") && !!val("#to") && !!val("#place") && !!val("#content");
    if (n === 3) return shownGroups().every((g) => $$("input:checked", g).length > 0);
    if (n === 4) return shownPapers().some((g) => $$("input:checked", g).length > 0) || !!val("#paper-etc");
    if (n === 5) return !!val("#dept") && !!val("#manager");
    return false;
  }

  function updateSteps() {
    $$("[data-steps] li").forEach((li) =>
      li.classList.toggle("done", blockDone(Number(li.dataset.step)))
    );
  }

  form.addEventListener("change", updateSteps);
  form.addEventListener("input", updateSteps);

  /* ---------- 검증 ---------- */

  function setGroupError(name, message) {
    $$('[data-error-for="' + name + '"]', form).forEach((box) => {
      box.textContent = message;
      box.classList.add("show");
    });
  }

  function clearGroupError(name) {
    $$('[data-error-for="' + name + '"]', form).forEach((box) => box.classList.remove("show"));
  }

  function markError(input, message) {
    input.setAttribute("aria-invalid", "true");
    const box = input.closest(".field") && input.closest(".field").querySelector(".field-error");
    if (box) {
      box.textContent = message;
      box.classList.add("show");
    }
  }

  function validate() {
    const problems = [];
    const need = (sel, msg) => {
      const el = $(sel, form);
      if (!el.value.trim()) {
        markError(el, msg);
        problems.push(el);
      }
    };

    const kinds = pickedKinds();
    if (!kinds.length) {
      setGroupError("kind", "해당하는 작업을 한 가지 이상 고르세요.");
      problems.push($(".choice-grid", form));
    }
    if (kinds.indexOf("etc") !== -1) need("#kind-etc", "어떤 작업인지 적어 주세요.");

    need("#project", "공사명을 적어 주세요.");
    need("#vendor", "업체명을 적어 주세요.");
    need("#from", "작업 시작일을 골라 주세요.");
    need("#to", "작업 종료일을 골라 주세요.");
    if (val("#from") && val("#to") && val("#to") < val("#from")) {
      markError($("#to", form), "시작일보다 앞설 수 없습니다.");
      problems.push($("#to", form));
    }
    need("#place", "작업 장소를 적어 주세요.");
    need("#content", "작업 내용을 적어 주세요.");

    // 사용자 지정: 화면에 나온 묶음마다 하나 이상 체크해야 합니다.
    shownGroups().forEach((g) => {
      if (!$$("input:checked", g).length) {
        setGroupError("g-" + g.dataset.group, groupTitle(g) + " 항목을 한 가지 이상 체크하세요.");
        problems.push(g);
      }
    });

    need("#dept", "관리 부서를 적어 주세요.");
    need("#manager", "담당자를 적어 주세요.");
    return problems;
  }

  /* ---------- 시트로 보낼 내용 ---------- */

  /* 체크 항목은 한 줄에 하나씩 "[화기 작업] 소화기 비치" 꼴로 적습니다.
     시트에서 사람이 읽을 수 있고, 출력할 때도 이 글자로 다시 맞춰 봅니다. */
  function checksText() {
    const out = [];
    shownGroups().forEach((g) => {
      const title = groupTitle(g);
      $$("input:checked", g).forEach((i) => out.push("[" + title + "] " + kindLabel(i)));
    });
    return out.join("\n");
  }

  // 제출 서류도 체크 항목과 같은 꼴로 한 줄에 하나씩 적습니다. "[중장비] 작업계획서"
  const PAPER_ETC = "[그 밖의 서류] ";

  function papersText() {
    const out = [];
    shownPapers().forEach((g) => {
      const title = groupTitle(g);
      $$("input:checked", g).forEach((i) => out.push("[" + title + "] " + kindLabel(i)));
    });
    if (val("#paper-etc")) out.push(PAPER_ETC + val("#paper-etc"));
    return out.join("\n");
  }

  // 출력물 아래쪽에 한 줄로 적을 때는 묶음 이름을 떼고 겹치는 것을 하나로 칩니다.
  function papersShort(r) {
    const names = String(r.papers || "")
      .split("\n")
      .map((l) => l.replace(/^\[[^\]]*\]\s*/, "").trim())
      .filter(Boolean);
    return names.filter((n, i) => names.indexOf(n) === i).join(", ");
  }

  // 접수번호와 같은 생김새입니다.  YH1-PW-2026-1215-4712
  function nextNo() {
    const d = new Date();
    const seq =
      pad(Math.floor((d.getHours() * 60 + d.getMinutes()) / 15)) +
      pad(Math.floor(Math.random() * 100));
    return me.company + "-PW-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + seq;
  }

  // 고치는 중인 허가서. 새로 쓸 때는 null입니다.
  let editing = null;

  function payload() {
    const kinds = $$('input[name="kind"]:checked', form).map(kindLabel);
    return {
      kind: "permit",
      token: AUTH.token(),
      no: editing ? editing.no : nextNo(),
      edit: editing ? 1 : 0,
      kinds: kinds.join(", "),
      kindEtc: pickedKinds().indexOf("etc") !== -1 ? val("#kind-etc") : "",
      project: val("#project"),
      vendor: val("#vendor"),
      vendorCeo: val("#vendor-ceo"),
      chief: val("#chief"),
      chiefTel: val("#chief-tel"),
      workers: val("#workers"),
      from: val("#from"),
      to: val("#to"),
      place: val("#place"),
      content: val("#content"),
      equip: val("#equip"),
      checks: checksText(),
      papers: papersText(),
      dept: val("#dept"),
      manager: val("#manager"),
      managerTel: val("#manager-tel"),
    };
  }

  /* ---------- 제출 ---------- */

  const submitBtn = $("[data-submit]", form);

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    $$("[aria-invalid]", form).forEach((el) => el.removeAttribute("aria-invalid"));
    $$(".field-error.show", form).forEach((el) => el.classList.remove("show"));

    const problems = validate();
    if (problems.length) {
      problems[0].scrollIntoView({ block: "center", behavior: "smooth" });
      toast("입력하지 않은 항목이 " + problems.length + "개 있습니다.");
      return;
    }

    const data = payload();
    submitBtn.disabled = true;
    submitBtn.textContent = "보내는 중…";
    const done = () => {
      submitBtn.disabled = false;
      submitBtn.textContent = submitBtn.dataset.label || "제출하기";
    };

    /* 체크 항목이 많아 주소에 다 실을 수 없으므로 숨은 양식으로 보냅니다.
       그 방식은 구글의 답을 읽지 못해서, 목록을 다시 받아 실제로 들어갔는지 봅니다. */
    sendToSheet(data, function (sent) {
      if (sent === null) {
        done();
        return toast("연결 주소가 비어 있어 보낼 수 없습니다.");
      }
      const before = editing ? editing.editedAt || "" : null;
      load(function () {
        done();
        // 수정은 같은 번호라 있는지만으로는 모릅니다. 수정일시가 바뀌었는지 봅니다.
        const saved = rows.filter((r) => r.no === data.no)[0];
        if (saved && (before === null || saved.editedAt !== before)) {
          show("list");
          toast(before === null ? "허가서를 올렸습니다. [업체 서명 받기]로 업체 책임자 서명을 받아 주세요." : "허가서를 고쳤습니다.");
        } else {
          toast(
            before === null
              ? "허가서가 접수되지 않았습니다. 인터넷 연결을 확인하고 다시 제출해 주세요."
              : "수정이 반영되지 않았습니다. 그사이 검토가 시작됐거나 연결이 끊겼을 수 있습니다."
          );
        }
      });
    });
  });

  $("[data-cancel]", form).addEventListener("click", () => {
    if (confirm("작성 중인 내용을 버리고 목록으로 돌아가시겠습니까?")) show("list");
  });

  /* ---------- 새로 쓰기 / 반려된 것 다시 쓰기 ---------- */

  function openForm(from, edit) {
    editing = edit ? from : null;
    $("[data-form-title]").textContent = edit ? "허가서 수정" : "안전작업허가";
    submitBtn.dataset.label = edit ? "수정 저장" : "제출하기";
    submitBtn.textContent = submitBtn.dataset.label;
    form.reset();
    $$("[aria-invalid]", form).forEach((el) => el.removeAttribute("aria-invalid"));
    $$(".field-error.show", form).forEach((el) => el.classList.remove("show"));

    $("#from", form).value = todayISO();
    $("#to", form).value = todayISO();
    $("#manager", form).value = me.name || "";
    $("#manager-tel", form).value = me.tel || "";

    if (from) fillFrom(from);
    syncKinds();
    show("form");
  }

  // 반려된 허가서 내용을 그대로 채웁니다. 새 허가번호로 다시 올라갑니다.
  function fillFrom(r) {
    const map = {
      "#kind-etc": r.kindEtc, "#project": r.project, "#vendor": r.vendor,
      "#vendor-ceo": r.vendorCeo, "#chief": r.chief, "#chief-tel": r.chiefTel,
      "#workers": r.workers, "#from": day(r.from), "#to": day(r.to),
      "#place": r.place, "#content": r.content, "#equip": r.equip,
      "#dept": r.dept, "#manager": r.manager, "#manager-tel": r.managerTel,
    };
    Object.keys(map).forEach((sel) => ($(sel, form).value = map[sel] || ""));

    const kinds = String(r.kinds || "").split(", ");
    $$('input[name="kind"]', form).forEach((i) => (i.checked = kinds.indexOf(kindLabel(i)) !== -1));

    const lines = String(r.checks || "").split("\n");
    $$("[data-group]", form).forEach((g) => {
      const title = groupTitle(g);
      $$("input", g).forEach((i) => (i.checked = lines.indexOf("[" + title + "] " + kindLabel(i)) !== -1));
    });

    const papers = String(r.papers || "").split("\n");
    $$("[data-paper]", form).forEach((g) => {
      const title = groupTitle(g);
      $$("input", g).forEach((i) => (i.checked = papers.indexOf("[" + title + "] " + kindLabel(i)) !== -1));
    });
    const etc = papers.filter((l) => l.indexOf(PAPER_ETC) === 0)[0];
    $("#paper-etc", form).value = etc ? etc.slice(PAPER_ETC.length) : "";
  }

  /* ============================================================
     출력 — 종이 양식(안전작업 계획(허가)서)과 같은 배치
     ============================================================ */

  const WEEK = "일월화수목금토";

  function dateParts(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return { y: m[1], m: Number(m[2]), d: Number(m[3]), w: WEEK.charAt(d.getDay()) };
  }

  function shortDate(iso) {
    const p = dateParts(iso);
    return p ? p.y.slice(2) + "." + pad(p.m) + "." + pad(p.d) + "(" + p.w + ")" : "";
  }

  function longDate(iso) {
    const p = dateParts(iso);
    return p
      ? p.y + " 년 " + p.m + " 월 " + p.d + " 일 (" + p.w + ")"
      : "&nbsp;&nbsp;&nbsp;&nbsp; 년 &nbsp;&nbsp; 월 &nbsp;&nbsp; 일";
  }

  function openSheet(r) {
    $("[data-sheet]").innerHTML = sheetHtml(r);
    show("print");
  }

  function sheetHtml(r) {
    const esc = escapeHtml;
    const box = (on) => '<span class="pw-box' + (on ? " on" : "") + '">' + (on ? "✓" : "") + "</span>";

    const kinds = String(r.kinds || "").split(", ");
    const kindCells = $$('input[name="kind"]', form)
      .map((i) => {
        const label = kindLabel(i);
        const shown = label === "기타" ? "기타( " + esc(r.kindEtc || "") + " )" : esc(label);
        return '<span class="pw-chk">' + box(kinds.indexOf(label) !== -1) + "<span>" + shown + "</span></span>";
      })
      .join("");

    const lines = String(r.checks || "").split("\n");
    const groups = $$("[data-group]", form)
      .map((g) => {
        const title = groupTitle(g);
        const items = $$("input", g)
          .map((i, n) => {
            const label = kindLabel(i);
            const on = lines.indexOf("[" + title + "] " + label) !== -1;
            return "<li><span>" + (n + 1) + ". " + esc(label) + "</span>" + box(on) + "</li>";
          })
          .join("");
        return '<div class="pw-group"><p>[ ' + esc(title) + " ]</p><ol>" + items + "</ol></div>";
      })
      .join("");

    const extra = $$("[data-extra] li", form).map((li) => "▶" + esc(text(li)));

    // 결재 칸 하나: 직함 / 서명(서명이 없는 옛 계정은 이름). 날짜는 넣지 않습니다(사용자 지정).
    const sign = (label, name, sig) =>
      '<td class="pw-sign"><span>' + label + "</span><b>" + (SIG.svg(sig) || esc(name || "")) + "</b></td>";

    // 엑셀 양식처럼 이름은 칸 가운데, (인)은 오른쪽 끝. 서명은 (인) 위에 겹쳐 찍습니다.
    const seal = (name, sig) =>
      '<div class="pw-seal"><span>' + esc(name || "") + '</span><span class="pw-in">(인)' + SIG.svg(sig) + "</span></div>";

    // 제출 서류 네 가지. 작성 화면의 체크 목록을 그대로 읽어 옵니다.
    const paperLines = String(r.papers || "").split("\n");
    const paperNames = papersShort(r).split(", ");
    const paperEtc = (paperLines.filter((l) => l.indexOf(PAPER_ETC) === 0)[0] || "").slice(PAPER_ETC.length);
    const paperLabels = $$("[data-paper] input", form).map(kindLabel);
    const paper = (n) => {
      const label = paperLabels[n] || "";
      return '<td class="pw-paper">' + (label ? '<span class="pw-chk">' + box(paperNames.indexOf(label) !== -1) + "<span>" + esc(label) + "</span></span>" : "") + "</td>";
    };

    const stamp =
      r.status === S_OK || r.status === S_CLOSED
        ? ""
        : '<p class="pw-stamp">아직 허가되지 않은 허가서입니다 · 현재 상태: ' + esc(phase(r)[0]) + "</p>";

    return (
      stamp +
      '<div class="pw-sheet">' +
      '<table class="pw-t pw-head"><colgroup><col /><col style="width:5%" />' +
      '<col style="width:13%" /><col style="width:13%" /><col style="width:13%" /></colgroup>' +
      '<tr><th class="pw-title">안전작업 계획(허가)서</th>' +
      '<td class="pw-sign-h">결<br />재</td>' +
      sign("작성자", r.authorName || r.manager, r.authorSig) +
      sign("안전관리자", r.safetyName, r.safetySig) +
      sign("안전팀장", r.leaderName, r.leaderSig) +
      "</tr></table>" +

      '<div class="pw-kinds">' + kindCells + "</div>" +

      '<table class="pw-t pw-center"><colgroup><col style="width:17%" /><col style="width:35%" /><col style="width:17%" /><col /></colgroup>' +
      "<tr><th>관리 부서</th><td>" + esc(r.dept || "") + "</td>" +
      '<th rowspan="2">안전관리자</th><td rowspan="2">' +
      seal(r.safetyAt ? r.safetyName : "", r.safetyAt ? r.safetySig : "") + "</td></tr>" +
      "<tr><th>담당자 / 연락처</th><td>" + esc(r.manager || "") + " &nbsp;/&nbsp; " + esc(r.managerTel || "") + "</td></tr></table>" +

      '<table class="pw-t pw-center"><colgroup><col style="width:17%" /><col style="width:35%" /><col style="width:17%" /><col /></colgroup>' +
      "<tr><th>공 사 명</th><td>" + esc(r.project || "") + "</td><th>업체 대표</th><td>" + esc(r.vendorCeo || "") + "</td></tr>" +
      '<tr class="pw-dash"><th rowspan="2">업 체 명</th><td rowspan="2">' + esc(r.vendor || "") + "</td>" +
      // 업체 책임자는 서명 링크(sign.html)로 서명합니다. 아직 안 했으면 인쇄한 뒤 (인)에 직접 서명합니다.
      "<th>안전/작업 책임자</th><td>" + seal(r.chief, r.chiefSig) + "</td></tr>" +
      "<tr><th>연락처</th><td>" + esc(r.chiefTel || "") + "</td></tr>" +
      "<tr><th>작 업 기 간</th><td>" + esc(shortDate(r.from)) + " &nbsp;~&nbsp; " + esc(shortDate(r.to)) + "</td>" +
      '<th>작 업 인 원</th><td>' + esc(r.workers || "") + " 명</td></tr></table>" +

      // 엑셀 양식처럼 오른쪽에 제출 서류 칸을 둡니다 (작업 내용이 세 줄을 차지).
      '<table class="pw-t"><colgroup><col style="width:17%" /><col /><col style="width:30%" /></colgroup>' +
      '<tr><th colspan="2" class="pw-sec">작업장소 및 반입장비</th><th class="pw-sec">제출 서류</th></tr>' +
      '<tr><td class="pw-sub">[ 작업 장소 ]</td><td>' + esc(r.place || "") + "</td>" + paper(0) + "</tr>" +
      '<tr><td class="pw-sub" rowspan="3">[ 작업 내용 ]</td><td rowspan="3" class="pw-content">' + esc(r.content || "") + "</td>" + paper(1) + "</tr>" +
      "<tr>" + paper(2) + "</tr><tr>" + paper(3) + "</tr>" +
      '<tr><td class="pw-sub">[ 기계·기구,장비 ]</td><td>' + esc(r.equip || "") + "</td>" +
      '<td class="pw-paper-note">※ 해당 서류는 작업 전 허가서와 함께 제출</td></tr></table>' +

      '<div class="pw-checkwrap"><p class="pw-sec">안전조치 이행 계획사항</p>' +
      '<div class="pw-checks">' + groups + "</div></div>" +

      '<table class="pw-t pw-mid"><colgroup><col style="width:17%" /><col /><col /></colgroup>' +
      '<tr><td class="pw-sub" rowspan="2">기타 안전작업<br />확인 사항</td><td>' + (extra[0] || "") + "</td><td>" + (extra[1] || "") + "</td></tr>" +
      "<tr><td>" + (extra[2] || "") + "</td><td>" + (extra[3] || "") + "</td></tr></table>" +

      '<table class="pw-t pw-end"><colgroup><col /><col style="width:34%" /></colgroup>' +
      '<tr><td class="pw-ok"><strong>상기 작업을 허가(승인)합니다.</strong>' +
      "<p>※ 작업계획서는 작업 전 시공업체 대표가 직접 작성 후, 작업 해당팀장 확인 날인 후 주관부서에서 최종 점검결과에 대하여 작업을 허가하는 절차입니다.</p>" +
      "<p>※ 작업 허가서를 공사장 입구 입간판에 공지 후 진행하시기 바랍니다.</p></td>" +
      '<td class="pw-date">' + longDate(r.leaderAt) + "</td></tr></table>" +

      '<p class="pw-foot"><span>' + esc(r.no || "") + " · " + esc(r.companyName || "") +
      (paperEtc ? " · 그 밖의 서류: " + esc(paperEtc) : "") + "</span>" +
      '<img src="assets/logo-yh.png" alt="YEONG HWA METAL CO., LTD." /></p>' +
      "</div>"
    );
  }

  $("[data-print-back]").addEventListener("click", () => show("list"));
  $("[data-print-go]").addEventListener("click", () => window.print());

  /* 인쇄 직전에 A4 한 장(여백 10mm 안쪽 190×275mm)에 들어가는지 재고, 넘치면 그만큼 줄입니다.
     작업 내용이 길면 세로가 늘어나기 때문입니다. Ctrl+P로 인쇄해도 같이 돕니다. */
  const MM = 96 / 25.4; // 화면 1mm = 3.78px
  window.addEventListener("beforeprint", () => {
    const sheet = $(".pw-sheet");
    if (!sheet || views.print.hidden) return;
    sheet.style.zoom = "";
    sheet.classList.add("pw-printing");
    const stamp = $(".pw-stamp");
    const room = 275 * MM - (stamp ? stamp.offsetHeight + 12 : 0);
    const scale = Math.min(1, (190 * MM) / sheet.scrollWidth, room / sheet.offsetHeight);
    if (scale < 1) sheet.style.zoom = String(Math.floor(scale * 1000) / 1000);
  });
  window.addEventListener("afterprint", () => {
    const sheet = $(".pw-sheet");
    if (!sheet) return;
    sheet.classList.remove("pw-printing");
    sheet.style.zoom = "";
  });

  /* ---------- 시작 ---------- */

  // 안전신문고처럼 들어오면 바로 작성 화면. 쓸 수 없는 계정(근로자·메인)은 목록으로.
  if (can.write) openForm(null);
  else show("list");
  load();
})();
