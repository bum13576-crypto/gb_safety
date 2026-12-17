/* ============================================================
   안전본부 — 사업장 내부 안전교육 (edu.html)

   팀장 최종 승인이 난 허가서에서 안전관리자가 [교육 링크 보내기]로 만든 링크를
   업체 근로자들이 받아 들어옵니다. 주소에 허가번호(no)와 비밀 글자(k)가 있습니다.
   근로자는 계정이 없으므로 로그인은 받지 않습니다. 링크 하나로 여러 명이 각자 이수합니다.

   시청률 재는 법
   - 영상은 유튜브(일부 공개)를 이 화면 안에 넣어 틀고, 유튜브가 알려 주는 재생 위치를
     0.25초마다 읽어 "실제로 재생된 초"만 칸칸이 체크합니다.
   - 건너뛰기(재생 위치가 흐른 시간보다 많이 움직임)와 배속 재생은 세지 않습니다.
   - 체크한 초는 이 휴대폰에 적어 두어, 창을 닫았다 열어도 이어서 봅니다(사용자 지정).
   - 90% 이상이면 동의·이름·연락처·서명 칸이 열립니다.
   ============================================================ */

(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const no = q.get("no") || "";
  const key = q.get("k") || "";
  const NEED = 90; // 이만큼(%) 봐야 서명이 열립니다

  const state = $("[data-state]");
  const say = (msg) => {
    state.textContent = msg;
    state.hidden = false;
  };

  if (!no || !key) {
    say("링크가 올바르지 않습니다. 받은 링크를 다시 눌러 주세요.");
    return;
  }

  const pad = SIG.pad($("[data-sig]"));
  $("[data-sig-clear]").addEventListener("click", pad.clear);
  const day = (v) => String(v || "").slice(0, 10);

  /* ---------- 본 곳 기억하기 (이 휴대폰에만) ---------- */

  const STORE = "edu:" + no;
  let seen = {}; // 재생된 초 → 1
  let pos = 0; // 마지막으로 보던 위치(초)
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || "{}");
    (s.seen || []).forEach((n) => (seen[n] = 1));
    pos = Number(s.pos) || 0;
  } catch (e) {
    /* 기억이 깨졌으면 처음부터 */
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ seen: Object.keys(seen).map(Number), pos: Math.floor(pos) }));
    } catch (e) {
      /* 저장이 막힌 브라우저(사생활 보호 모드)면 이어 보기만 안 됩니다 */
    }
  }

  /* ---------- 시청률 ---------- */

  let player = null;
  let total = 0; // 영상 길이(초)
  let unlocked = false;

  function percent() {
    if (!total) return 0;
    return Math.min(100, Math.floor((Object.keys(seen).length / total) * 100));
  }

  function paint() {
    const p = percent();
    $("[data-bar]").style.width = p + "%";
    $("[data-pct]").textContent =
      "시청 " + p + "%" + (p >= NEED ? " · 서명칸이 열렸습니다" : " · " + NEED + "% 이상 보면 서명칸이 열립니다");
    if (p >= NEED) unlock();
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    $("[data-fields]").disabled = false;
    $("[data-lock]").textContent = "시청을 마쳤습니다. 아래에 체크하고 이름·연락처를 적은 뒤 서명해 주세요.";
    $("[data-lock]").classList.add("on");
  }

  function videoId(u) {
    const m = /(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([\w-]{11})/.exec(u) || /^([\w-]{11})$/.exec(u);
    return m ? m[1] : "";
  }

  let prev = -1;
  let prevAt = 0;

  function tick() {
    if (!player || !player.getCurrentTime) return;
    if (!total) total = Math.floor(player.getDuration() || 0);
    const t = player.getCurrentTime() || 0;
    const now = Date.now();
    const playing = player.getPlayerState() === YT.PlayerState.PLAYING;
    // 재생 위치가 흐른 시간만큼만 움직였을 때만 셉니다. 건너뛰기·배속은 이보다 많이 움직입니다.
    const moved = t - prev;
    const real = (now - prevAt) / 1000;
    if (playing && prev >= 0 && player.getPlaybackRate() === 1 && moved >= 0 && moved <= real * 1.1 + 0.3) {
      const before = Object.keys(seen).length;
      for (let s = Math.floor(prev); s <= Math.floor(t); s++) seen[s] = 1;
      pos = t;
      if (Object.keys(seen).length !== before) {
        save();
        paint();
      }
    }
    prev = t;
    prevAt = now;
  }

  function startPlayer() {
    const id = videoId(String(typeof EDU_VIDEO === "string" ? EDU_VIDEO : "").trim());
    if (!id) {
      $("[data-pct]").textContent = "교육 영상 준비 중입니다. 담당자에게 문의해 주세요.";
      return;
    }
    const make = () => {
      player = new YT.Player("edu-player", {
        videoId: id,
        // start: 보던 곳부터 이어서. playsinline: 아이폰에서 전체화면으로 튀지 않게.
        playerVars: { start: Math.floor(pos), rel: 0, playsinline: 1 },
        events: {
          onReady: () => {
            total = Math.floor(player.getDuration() || 0);
            paint();
            setInterval(tick, 250);
          },
          // 사용자 지정: 1배속으로만. 바꾸면 바로 되돌립니다.
          onPlaybackRateChange: (e) => {
            if (e.data !== 1) {
              player.setPlaybackRate(1);
              toast("교육 영상은 1배속으로만 볼 수 있습니다.");
            }
          },
          onError: (e) => {
            $("[data-pct]").textContent =
              "영상을 불러오지 못했습니다(오류 " + e.data + "). 담당자에게 문의해 주세요.";
          },
        },
      });
    };
    if (window.YT && YT.Player) make();
    else window.onYouTubeIframeAPIReady = make;
  }

  /* ---------- 불러오기 ---------- */

  const fitThumb = () => PERMIT_SHEET.fit($("[data-thumb]"), $("[data-thumb-sheet]"));
  window.addEventListener("resize", fitThumb);

  function show(p, form) {
    if (form) {
      $("[data-thumb-sheet]").innerHTML = PERMIT_SHEET.html(p, form, "");
      $("[data-thumb]").hidden = false;
    } else {
      // 양식을 못 불러왔을 때(이 PC 파일로 연 경우 등) 글자로만 보여 줍니다.
      const rows = [
        ["기업", p.companyName],
        ["공사명", p.project],
        ["업체명", p.vendor],
        ["작업 장소", p.place],
        ["작업 기간", day(p.from) + " ~ " + day(p.to)],
      ].filter((r) => r[1]);
      $("[data-dl]").innerHTML = rows
        .map((r) => "<dt>" + escapeHtml(r[0]) + "</dt><dd>" + escapeHtml(r[1]) + "</dd>")
        .join("");
      $("[data-dl-wrap]").hidden = false;
    }
    $("[data-body]").hidden = false;
    state.hidden = true;
    fitThumb(); // 화면에 나온 뒤에야 폭을 잴 수 있습니다

    if (!p.open) {
      $(".edu-block").hidden = true;
      return done("작업이 끝났거나 허가가 취소된 공사라 교육을 받을 수 없습니다. 담당자에게 문의해 주세요.");
    }
    paint();
    startPlayer();
  }

  // 이수가 끝났거나 받을 수 없으면 서명 칸을 치우고 안내만 남깁니다.
  function done(msg) {
    $("[data-form]").hidden = true;
    say(msg);
    $("[data-body]").insertBefore(state, $("[data-next]"));
  }

  const formReady = PERMIT_SHEET.loadForm();
  AUTH.call(
    { action: "eduview", no: no, key: key },
    (res) => {
      if (!res.ok) return say(res.error || "불러오지 못했습니다.");
      formReady.then((form) => show(res.permit, form));
    },
    (msg) => say(msg)
  );

  /* ---------- 이수 보내기 ---------- */

  const submit = $("[data-submit]");
  $("[data-form]").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!unlocked) return toast("영상을 " + NEED + "% 이상 시청해 주세요.");
    if (!$("[data-agree]").checked) return toast("안전수칙을 지키겠다는 칸에 체크해 주세요.");
    const name = $("[data-name]").value.trim();
    const tel = $("[data-tel]").value.trim();
    if (!name) return toast("이름을 적어 주세요.");
    if (!/^\d{2,4}-\d{3,4}-\d{4}$/.test(tel)) return toast("연락처를 확인해 주세요. 예) 010-1234-5678");
    const sig = pad.text();
    const problem = SIG.problem(sig);
    if (problem) return toast(problem);

    submit.disabled = true;
    submit.textContent = "보내는 중…";
    const back = () => {
      submit.disabled = false;
      submit.textContent = "이수 완료";
    };
    AUTH.call(
      { action: "edudone", no: no, key: key, name: name, tel: tel, sig: sig, agree: 1, pct: percent() },
      (res) => {
        back();
        if (!res.ok) return toast(res.error || "이수를 보내지 못했습니다.");
        if (player && player.pauseVideo) player.pauseVideo();
        // 다음 사람이 이 휴대폰을 쓰면 처음부터 봐야 하므로 본 기록을 지웁니다.
        try {
          localStorage.removeItem(STORE);
        } catch (err) {
          /* 지우지 못해도 이수는 이미 들어갔습니다 */
        }
        $(".edu-block").hidden = true;
        $("[data-next]").hidden = false;
        done(name + "님, 교육 이수가 완료되었습니다. 안전하게 작업해 주세요.");
      },
      (msg) => {
        back();
        toast("이수를 보내지 못했습니다. " + msg);
      }
    );
  });

  // 본 기록은 이미 지웠으니 새로 열면 처음부터입니다.
  $("[data-again]").addEventListener("click", () => location.reload());
})();
