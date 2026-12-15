/* ============================================================
   안전본부 — 로그인 · 출입증 · 구글 통신 공통

   이 파일이 하는 일
   1) 비밀번호를 브라우저에서 한 번 뭉갭니다 (원문이 인터넷에 안 나갑니다)
   2) 구글 Apps Script를 부릅니다 (JSONP — file:// 에서도 됩니다)
   3) 로그인 상태(출입증)를 이 브라우저에 보관합니다

   ★ 비밀 값은 여기에 두지 않습니다.
     출입증에 도장을 찍는 글자(TOKEN_SECRET)는 구글 쪽에만 있습니다.
   ============================================================ */

const AUTH = (function () {
  "use strict";

  const KEY = {
    token: "ab-token", // 출입증
    me: "ab-me", // 내 정보 (이름·기업·권한)
    company: "ab-company", // 첫 화면에서 고른 기업
    codes: "ab-codes", // 통과한 접속코드 (기업+구분 별로)
  };

  /* ---------- 저장소 (사생활 보호 모드에서도 안 죽게) ---------- */

  function get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function put(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function drop(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  /* ============================================================
     비밀번호 뭉개기 (SHA-256)

     왜 직접 만들었나: 브라우저가 기본으로 주는 crypto.subtle은
     https 주소에서만 동작합니다. 이 사이트는 파일을 두 번 눌러
     여는(file://) 방식도 지원해야 해서 쓸 수 없습니다.
     ============================================================ */

  const K256 = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  // 한글도 구글 쪽과 똑같이 세도록 UTF-8 바이트로 바꿉니다.
  function utf8Bytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(i + 1);
        const cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 63),
          0x80 | ((cp >> 6) & 63),
          0x80 | (cp & 63)
        );
        i++;
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    return out;
  }

  function sha256(text) {
    const bytes = utf8Bytes(String(text));
    const bitLen = bytes.length * 8;

    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push(0, 0, 0, 0); // 길이 상위 32비트 (비밀번호는 짧아서 항상 0)
    bytes.push(
      (bitLen >>> 24) & 255,
      (bitLen >>> 16) & 255,
      (bitLen >>> 8) & 255,
      bitLen & 255
    );

    let h = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
      0x1f83d9ab, 0x5be0cd19,
    ];
    const w = new Array(64);

    for (let i = 0; i < bytes.length; i += 64) {
      for (let t = 0; t < 16; t++) {
        const p = i + t * 4;
        w[t] =
          (bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3];
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }

      let a = h[0], b = h[1], c = h[2], d = h[3];
      let e = h[4], f = h[5], g = h[6], hh = h[7];

      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K256[t] + w[t]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;

        hh = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }

      h = [
        (h[0] + a) | 0, (h[1] + b) | 0, (h[2] + c) | 0, (h[3] + d) | 0,
        (h[4] + e) | 0, (h[5] + f) | 0, (h[6] + g) | 0, (h[7] + hh) | 0,
      ];
    }

    return h
      .map((x) => ("0000000" + (x >>> 0).toString(16)).slice(-8))
      .join("");
  }

  /* ============================================================
     구글 부르기 (JSONP)

     왜 fetch가 아닌가: 파일을 두 번 눌러 여는(file://) 방식에서는
     브라우저가 fetch를 막습니다. <script> 태그로 부르는 건 막지 않습니다.
     이 방식을 fetch로 바꾸면 파일로 여는 방식이 통째로 깨집니다.
     ============================================================ */

  let seq = 0;

  function call(params, done, fail) {
    if (!SHEET_API) {
      fail && fail("연결 주소가 비어 있습니다. assets/config.js를 확인하세요.");
      return;
    }

    const name = "__ab" + ++seq + "_" + Date.now();
    const parts = [];

    Object.keys(params).forEach((k) => {
      const v = params[k];
      if (v === undefined || v === null || v === "") return;
      parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v));
    });
    parts.push("callback=" + name);

    const tag = document.createElement("script");
    let finished = false;

    const timer = setTimeout(() => {
      end();
      fail && fail("구글에서 답이 없습니다. 인터넷 연결을 확인해 주세요.");
    }, 25000);

    function end() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        delete window[name];
      } catch (e) {
        window[name] = undefined;
      }
      if (tag.parentNode) tag.parentNode.removeChild(tag);
    }

    window[name] = function (result) {
      end();
      done && done(result || {});
    };

    tag.onerror = function () {
      end();
      fail && fail("구글에 닿지 못했습니다. 배포가 되어 있는지 확인해 주세요.");
    };

    tag.src = SHEET_API + "?" + parts.join("&");
    document.head.appendChild(tag);
  }

  // 출입증을 자동으로 붙여서 부릅니다.
  function callAuth(params, done, fail) {
    const p = Object.assign({}, params, { token: token() });
    call(p, function (res) {
      // 출입증이 만료됐으면 조용히 로그아웃시키고 첫 화면으로 보냅니다.
      if (res && res.ok === false && res.error === "로그인이 필요합니다.") {
        signOut(true);
        return;
      }
      done && done(res);
    }, fail);
  }

  /* ---------- 출입증 ---------- */

  function token() {
    return get(KEY.token, "");
  }

  function me() {
    return get(KEY.me, null);
  }

  function signIn(tk, who) {
    put(KEY.token, tk);
    put(KEY.me, who);
  }

  function signOut(silent) {
    drop(KEY.token);
    drop(KEY.me);
    if (!silent) return;
    location.href = GATE_PAGE;
  }

  // 예전 방식으로 이 PC에 남아 있던 "통과한 기업" 기록을 지웁니다.
  drop("ab-code-ok");

  /* ---------- 접속코드 기억 ----------

     한 번 통과한 접속코드를 이 PC에 남겨 둡니다. 다음부터는 화면 뒤에서
     구글에 한 번 물어보고, 아직 맞으면 묻지 않고 넘어갑니다.
     관리자가 접속코드를 바꾸면 그 확인이 실패하므로 곧바로 다시 묻습니다.

     기억하는 단위는 "기업"이 아니라 "기업 + 구분"입니다.
     근로자로 통과했다고 관리자 입구까지 열어주면 안 됩니다. */

  function codeKey(company, mode) {
    return String(company) + "|" + String(mode);
  }

  function savedCode(company, mode) {
    const all = get(KEY.codes, {});
    return all[codeKey(company, mode)] || "";
  }

  function rememberCode(company, mode, code) {
    const all = get(KEY.codes, {});
    all[codeKey(company, mode)] = code;
    put(KEY.codes, all);
  }

  function forgetCode(company, mode) {
    const all = get(KEY.codes, {});
    delete all[codeKey(company, mode)];
    put(KEY.codes, all);
  }

  /* ---------- 고른 기업 ---------- */

  function company() {
    return get(KEY.company, null); // { code, name }
  }

  function setCompany(c) {
    put(KEY.company, c);
  }

  /* ---------- 페이지 잠그기 ---------- */

  /* 로그인이 필요한 화면 맨 위에서 부릅니다.
     roles를 주면 그 권한만 들어옵니다. 예) AUTH.guard(["메인"]) */
  function guard(roles) {
    const who = me();
    if (!token() || !who) {
      location.replace(GATE_PAGE);
      return null;
    }
    if (roles && roles.indexOf(who.role) === -1) {
      location.replace(GATE_PAGE);
      return null;
    }
    return who;
  }

  return {
    sha256: sha256,
    call: call,
    callAuth: callAuth,
    token: token,
    me: me,
    signIn: signIn,
    signOut: signOut,
    company: company,
    setCompany: setCompany,
    savedCode: savedCode,
    rememberCode: rememberCode,
    forgetCode: forgetCode,
    guard: guard,
    ROLE: { OWNER: "메인", ADMIN: "서브", MANAGER: "관리자", WORKER: "근로자" },
  };
})();
