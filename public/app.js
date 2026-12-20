(function () {
  "use strict";

  var WELFARE_ITEMS = [
    { id: "bucheon_1223", title: "12/23(화) 14:00 · 부천페이 퀴즈 당첨 확인", desc: "자동 알림 예약됨", badge: "예약됨", badgeCls: "tag-green" },
    { id: "pension_1224", title: "12/24(수) · 기초연금 조기 입금 확인", desc: "성탄절 연휴로 하루 앞당겨 입금 예정", badge: "입금예정", badgeCls: "tag-green" },
    { id: "energy_1231", title: "12/31(목) 마감 · 에너지바우처 295,200원 사용", desc: "연말까지 남은 금액 꼭 사용하기", badge: "마감임박", badgeCls: "tag-red" },
    { id: "health_1231", title: "12/31(목) 마감 · 58년생 국가건강검진 받기", desc: "올해 놓치면 과태료·다음 해 이월 번거로움", badge: "마감임박", badgeCls: "tag-red" },
    { id: "newstart_1231", title: "12/31(목) · 새출발기금(1660-1378) & 국민연금 퀴즈 확인", desc: "현행 기한 마감일", badge: "마감임박", badgeCls: "tag-amber" },
    { id: "bill_discount", title: "고지서 '복지할인' 적용 확인 (통신 1523 · 전기 123 · 가스)", desc: "소급이 안 되므로 이번 달 고지서 꼭 확인", badge: "확인필요", badgeCls: "tag-amber" },
    { id: "nhis_installment", title: "건보료 미납 4,260,480원 분할납부 전화 (1577-1000)", desc: "공단 규정상 본인 직접 통화 필요", badge: "직접통화", badgeCls: "tag-amber" },
    { id: "forest_0120", title: "2027-01-20 · 산림복지서비스이용권 당첨 확인", desc: "신청 완료 · 자동 알림 예약됨", badge: "내년1월", badgeCls: "tag-green" }
  ];

  var currentType = "in";
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  var tabBtns = document.querySelectorAll(".tab");
  var panels = {
    income: $("panel-income"),
    welfare: $("panel-welfare"),
    ledger: $("panel-ledger")
  };

  function switchTab(name) {
    tabBtns.forEach(function (b) {
      var on = b.dataset.tab === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    Object.keys(panels).forEach(function (k) {
      panels[k].classList.toggle("hidden", k !== name);
    });
    try { sessionStorage.setItem("active_tab", name); } catch (e) {}
  }

  tabBtns.forEach(function (b) {
    b.addEventListener("click", function () { switchTab(b.dataset.tab); });
  });
  $("goLedgerBtn").addEventListener("click", function () {
    switchTab("ledger");
    var input = $("itemName");
    if (input) input.focus();
  });

  try {
    var savedTab = sessionStorage.getItem("active_tab");
    if (savedTab && panels[savedTab]) switchTab(savedTab);
  } catch (e) {}

  function toast(msg) {
    var el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }

  /* ── 복지·마감 일정 ── */
  function renderWelfare() {
    var box = $("welfareList");
    box.innerHTML = "";
    var urgentLeft = 0;
    WELFARE_ITEMS.forEach(function (item) {
      var done = localStorage.getItem("w_" + item.id) === "1";
      if (!done && (item.id === "energy_1231" || item.id === "health_1231" || item.id === "newstart_1231")) {
        urgentLeft++;
      }
      var row = document.createElement("label");
      row.className = "check-row" + (done ? " done" : "");

      var chk = document.createElement("input");
      chk.type = "checkbox";
      chk.className = "chk";
      chk.checked = done;
      chk.setAttribute("aria-label", item.title);
      chk.addEventListener("change", function () {
        try { localStorage.setItem("w_" + item.id, chk.checked ? "1" : "0"); } catch (e) {}
        renderWelfare();
      });

      var main = document.createElement("div");
      main.className = "row-main";

      var title = document.createElement("div");
      title.className = "row-title";
      title.appendChild(document.createTextNode(item.title + " "));
      var tag = document.createElement("span");
      tag.className = "tag " + item.badgeCls;
      tag.textContent = item.badge;
      title.appendChild(tag);

      var desc = document.createElement("div");
      desc.className = "row-desc";
      desc.textContent = item.desc;

      main.appendChild(title);
      main.appendChild(desc);
      row.appendChild(chk);
      row.appendChild(main);
      box.appendChild(row);
    });
    $("welfareLeftCount").textContent = urgentLeft + "건";
  }

  /* ── 수입·출금 장부 ── */
  function getLedgerEntries() {
    var list = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf("tx_") === 0) {
          try {
            var obj = JSON.parse(localStorage.getItem(k));
            if (obj && obj.name && typeof obj.amt === "number") {
              obj.key = k;
              list.push(obj);
            }
          } catch (e) {}
        }
      }
    } catch (e) {}
    list.sort(function (a, b) {
      return (b.date || "").localeCompare(a.date || "") || (b.ts || 0) - (a.ts || 0);
    });
    return list;
  }

  function formatWon(n) {
    return Number(n).toLocaleString("ko-KR");
  }

  function buildTrashIcon() {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "glyph");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", "M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6");
    svg.appendChild(p);
    return svg;
  }

  function renderLedger() {
    var entries = getLedgerEntries();
    var box = $("ledgerList");
    box.innerHTML = "";
    var totalIn = 0;
    var totalOut = 0;
    entries.forEach(function (e) {
      if (e.type === "out") totalOut += e.amt;
      else totalIn += e.amt;

      var row = document.createElement("div");
      row.className = "row";

      var main = document.createElement("div");
      main.className = "row-main";

      var title = document.createElement("div");
      title.className = "row-title";
      title.appendChild(document.createTextNode(e.name + " "));
      var tag = document.createElement("span");
      var sign = e.type === "out" ? "-" : "+";
      tag.className = "tag " + (e.type === "out" ? "tag-red" : "tag-green");
      tag.textContent = sign + formatWon(e.amt) + "원";
      title.appendChild(tag);

      var desc = document.createElement("div");
      desc.className = "row-desc";
      desc.textContent = e.date || "";

      main.appendChild(title);
      main.appendChild(desc);

      var del = document.createElement("button");
      del.type = "button";
      del.className = "del-btn";
      del.title = "삭제";
      del.setAttribute("aria-label", "삭제");
      del.appendChild(buildTrashIcon());
      del.addEventListener("click", function () {
        try { localStorage.removeItem(e.key); } catch (err) {}
        renderLedger();
        toast("기록을 삭제했어요");
      });

      row.appendChild(main);
      row.appendChild(del);
      box.appendChild(row);
    });
    if (entries.length === 0) {
      var empty = document.createElement("div");
      empty.className = "row";
      var emptyDesc = document.createElement("div");
      emptyDesc.className = "row-desc";
      emptyDesc.textContent = "아직 기록된 내역이 없어요. 왼쪽에서 수입이나 지출을 바로 적어 보세요.";
      empty.appendChild(emptyDesc);
      box.appendChild(empty);
    }

    var net = totalIn - totalOut;
    var heroNet = $("heroNet");
    heroNet.innerHTML = "";
    heroNet.appendChild(document.createTextNode((net < 0 ? "-" : "") + formatWon(Math.abs(net))));
    var unit = document.createElement("span");
    unit.className = "unit";
    unit.textContent = "원";
    heroNet.appendChild(unit);

    $("ledgerSummary").textContent = entries.length + "건 · 순수입 " + formatWon(net) + "원";
  }

  $("typeIn").addEventListener("click", function () {
    currentType = "in";
    $("typeIn").classList.add("active");
    $("typeOut").classList.remove("active");
  });
  $("typeOut").addEventListener("click", function () {
    currentType = "out";
    $("typeOut").classList.add("active");
    $("typeIn").classList.remove("active");
  });

  document.querySelectorAll(".preset").forEach(function (p) {
    p.addEventListener("click", function () {
      $("itemName").value = p.dataset.name;
      currentType = p.dataset.type || "in";
      $("typeIn").classList.toggle("active", currentType === "in");
      $("typeOut").classList.toggle("active", currentType === "out");
      $("itemAmt").focus();
    });
  });

  function pad2(n) { return String(n).padStart(2, "0"); }

  var today = new Date();
  var yyyy = today.getFullYear();
  var mm = pad2(today.getMonth() + 1);
  var dd = pad2(today.getDate());
  $("itemDate").value = yyyy + "-" + mm + "-" + dd;
  $("heroMonth").textContent = yyyy + "년 " + (today.getMonth() + 1) + "월";

  $("ledgerForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("itemName").value.trim();
    var amt = parseInt($("itemAmt").value, 10);
    var date = $("itemDate").value;
    if (!name || !amt || amt <= 0) {
      toast("내용과 금액을 확인해 주세요");
      return;
    }
    var key = "tx_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    try {
      localStorage.setItem(key, JSON.stringify({
        name: name,
        amt: amt,
        type: currentType,
        date: date,
        ts: Date.now()
      }));
    } catch (e) {
      toast("저장에 실패했어요. 브라우저 저장 공간을 확인해 주세요");
      return;
    }
    $("itemName").value = "";
    $("itemAmt").value = "";
    renderLedger();
    toast(currentType === "out" ? "지출을 장부에 저장했어요" : "수입을 장부에 저장했어요");
  });

  /* ── 장부 내역 CSV 백업 ── */
  function csvCell(v) {
    return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  }

  function downloadLedgerCsv() {
    var entries = getLedgerEntries().slice().sort(function (a, b) {
      return (a.date || "").localeCompare(b.date || "") || (a.ts || 0) - (b.ts || 0);
    });
    if (entries.length === 0) {
      toast("아직 백업할 장부 내역이 없어요");
      return;
    }
    var rows = [["날짜", "구분", "내용", "금액(원)"]];
    entries.forEach(function (e) {
      rows.push([e.date || "", e.type === "out" ? "지출" : "수입", e.name, String(e.amt)]);
    });
    var csv = "\uFEFF" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "오주머니_장부_" + today.getFullYear() + mm + dd + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast(entries.length + "건을 CSV 파일로 내려받았어요");
  }

  $("csvDownloadBtn").addEventListener("click", downloadLedgerCsv);

  /* ── 홈 화면에 앱 설치 (Android Chrome) ── */
  var deferredInstall = null;
  var installBtn = $("installBtn");
  var isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredInstall = e;
    if (installBtn && !isStandalone) installBtn.classList.remove("hidden");
  });

  if (installBtn) {
    installBtn.addEventListener("click", function () {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function (choice) {
        if (choice && choice.outcome === "accepted") {
          toast("홈 화면에 오주 머니를 추가했어요");
        }
        deferredInstall = null;
        installBtn.classList.add("hidden");
      }).catch(function () {
        deferredInstall = null;
      });
    });
  }

  window.addEventListener("appinstalled", function () {
    deferredInstall = null;
    if (installBtn) installBtn.classList.add("hidden");
  });

  /* ── 서비스 워커 (오프라인·앱 설치 조건) ── */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    });
  }

  renderWelfare();
  renderLedger();
})();
