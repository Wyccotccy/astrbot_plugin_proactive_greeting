/* 主动陪伴面板 · 浅色 · 列表/详情分层 · PC 抽屉 & 手机全屏 */
const bridge = window.AstrBotPluginPage;
const $ = (id) => document.getElementById(id);
const usersEl = $("users"), emptyEl = $("empty"), warnEl = $("master-warning");
const drawerEl = $("drawer"), drawerMask = $("drawer-mask");
const drawerBody = $("drawer-body"), drawerTitle = $("drawer-title");

let CURRENT = [];   // 用户数据缓存
const isMobile = () => window.matchMedia("(max-width: 880px)").matches;

/* ---------- 工具 ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function fmt(n) {
  n = Number(n || 0);
  if (n >= 10000) return (n / 10000).toFixed(1) + "万";
  return String(n);
}
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  $("toast-box").appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

/* ---------- 列表加载 ---------- */
async function load() {
  try {
    const data = await bridge.apiGet("overview");
    warnEl.classList.toggle("hidden", !!data.master_switch);
    CURRENT = data.users || [];
    renderTokenStrip(data.token_stats || {});
    renderList();
  } catch (e) {
    toast("加载失败: " + e);
  }
}

function renderTokenStrip(tk) {
  if (!tk || !tk.total) {
    $("token-strip").textContent = "";
    $("stat-line").textContent = `共 ${CURRENT.length} 位用户`;
    return;
  }
  $("token-strip").innerHTML =
    `总 Token <b>${fmt(tk.total)}</b>` +
    `<span class="tk-sep"></span>输入 ${fmt(tk.input)} · 输出 ${fmt(tk.output)}` +
    `<span class="tk-sep"></span>总结 ${fmt(tk.summarize)} · 文案 ${fmt(tk.craft)} · 闸门 ${fmt(tk.gate)}`;
  const on = CURRENT.filter((u) => u.enabled).length;
  $("stat-line").textContent = `共 ${CURRENT.length} 位用户 · ${on} 位启用`;
}

function renderList() {
  usersEl.innerHTML = "";
  emptyEl.classList.toggle("hidden", CURRENT.length > 0);
  // 启用的排前面，再按最近活跃排序
  const sorted = [...CURRENT].sort((a, b) => (b.enabled - a.enabled) || 0);
  for (const u of sorted) usersEl.appendChild(renderRow(u));
}

function renderRow(u) {
  const row = document.createElement("div");
  row.className = "user-row";
  const name = u.name || u.umo.split(":").pop();
  const badges = [];
  badges.push(u.enabled ? `<span class="badge on">启用</span>` : `<span class="badge off">停用</span>`);
  if (u.jealous_pending) badges.push(`<span class="badge warn">吃醋</span>`);
  if (u.pending_sync_count > 0) badges.push(`<span class="badge info">待同步${u.pending_sync_count}</span>`);
  const tk = u.token_stats || {};
  row.innerHTML = `
    <div class="avatar">${esc(name.slice(0, 2))}</div>
    <div class="row-main">
      <div class="row-name">${esc(name)} ${badges.join("")} <span class="row-qq">${esc(u.umo.split(":").pop())}</span></div>
      <div class="row-meta">
        <span>一天${u.daily_max}次</span>
        <span>未回 ${u.streak} 天</span>
        <span>总结 ${u.summaries_count}</span>
        <span>待总结 ${u.buffer_count}/${u.min_summarize_messages}</span>
        <span>${esc(u.last_activity)}</span>
      </div>
    </div>
    <div class="row-side">
      <div class="row-token">Token <b>${fmt(tk.total)}</b></div>
    </div>`;
  row.addEventListener("click", () => openDrawer(u));
  return row;
}

/* ---------- 详情抽屉 ---------- */
function openDrawer(u) {
  drawerTitle.textContent = u.name || u.umo.split(":").pop();
  drawerBody.innerHTML = renderDetail(u);
  bindDetail(u);
  drawerEl.classList.remove("hidden");
  drawerMask.classList.remove("hidden");
  drawerBody.scrollTop = 0;
}
function closeDrawer() {
  drawerEl.classList.add("hidden");
  drawerMask.classList.add("hidden");
}
$("drawer-close").addEventListener("click", closeDrawer);
drawerMask.addEventListener("click", closeDrawer);

function renderDetail(u) {
  const tk = u.token_stats || {};
  const plans = u.plans || [];
  const slots = u.slots_today || [];
  const summaries = u.recent_summaries || [];
  const forgot = u.forgot || [];
  const logs = u.ai_logs || [];
  const offTxt = { main_ai: "主AI关闭", user_cmd: "用户关闭", webui: "面板关闭", sub_ai: "子AI关闭" }[u.off_by] || "";
  return `
  <div class="d-block">
    <div class="d-badges">
      ${u.enabled ? `<span class="badge on">启用</span>` : `<span class="badge off">停用${offTxt ? " · " + esc(offTxt) : ""}</span>`}
      <span class="badge info">频率 一天${u.daily_max}次</span>
      ${u.jealous_pending ? `<span class="badge warn">醋意待注入</span>` : ""}
      ${u.pending_sync_count > 0 ? `<span class="badge warn">待同步历史 ${u.pending_sync_count}</span>` : ""}
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="k">连续未回</div><div class="v">${u.streak} 天</div></div>
      <div class="stat"><div class="k">今日已发</div><div class="v">${u.asks_sent_today} 条</div></div>
      <div class="stat"><div class="k">上次主动</div><div class="v">${esc(u.last_ask)}</div></div>
      <div class="stat"><div class="k">上次总结</div><div class="v">${esc(u.last_summary || "从未")}</div></div>
      <div class="stat"><div class="k">待总结</div><div class="v">${u.buffer_count}/${u.min_summarize_messages} 条</div></div>
      <div class="stat"><div class="k">会话总结</div><div class="v">${u.summaries_count} 条</div></div>
      <div class="stat"><div class="k">Token 累计</div><div class="v">${fmt(tk.total)}</div></div>
      <div class="stat"><div class="k">Token 输入 / 输出</div><div class="v">${fmt(tk.input)} / ${fmt(tk.output)}</div></div>
      <div class="stat"><div class="k">最近活跃</div><div class="v">${esc(u.last_activity)}</div></div>
    </div>
    <div class="d-actions">
      <button class="btn small ${u.daily_max === 1 ? "primary" : ""}" data-act="freq1">一天一次</button>
      <button class="btn small ${u.daily_max === 3 ? "primary" : ""}" data-act="freq3">一天三次</button>
      <button class="btn small" data-act="toggle">${u.enabled ? "停用" : "启用"}</button>
      <button class="btn small" data-act="test">测试发送</button>
      <button class="btn small danger" data-act="clear">清除数据</button>
    </div>
  </div>

  <div class="d-block">
    <div class="d-title">今日问候计划</div>
    ${slots.length ? `<div class="chips">${slots.map((s) => {
      const cls = s.status === "已发" ? "good" : s.status === "跳过" ? "bad" : "gray";
      return `<span class="chip ${cls}">${esc(s.slot)} ${esc(s.time)} · ${esc(s.status)}</span>`;
    }).join("")}</div>` : `<div class="notes dimmed">无</div>`}
    <div class="d-title">关心话题</div>
    ${(u.topics || []).length ? `<div class="chips">${u.topics.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>` : `<div class="notes dimmed">无</div>`}
    <div class="d-title">兴趣</div>
    ${(u.interests || []).length ? `<div class="chips">${u.interests.map((t) => `<span class="chip gray">${esc(t)}</span>`).join("")}</div>` : `<div class="notes dimmed">无</div>`}
  </div>

  ${plans.length ? `
  <details class="sec" open>
    <summary>待触发计划 · ${plans.length} 条（上限 3）</summary>
    <div class="sec-body">${renderPlans(u, plans)}</div>
  </details>` : `
  <details class="sec"><summary>待触发计划 · 暂无</summary>
    <div class="sec-body notes dimmed">主AI 用心流工具安排、或子AI 在总结里创建计划后会出现在这里（每人最多同时 3 条）</div>
  </details>`}

  ${summaries.length ? `
  <details class="sec"><summary>最近总结（${summaries.length}）</summary>
    <div class="sec-body notes">${esc(summaries.map((s, i) => `${i + 1}. ${s}`).join("\n"))}</div>
  </details>` : ""}

  ${forgot.length ? `
  <details class="sec"><summary>被闸门拦下（${forgot.length}）</summary>
    <div class="sec-body notes">${esc(forgot.map((f) =>
      `[${esc(f.window)}] 分数${f.score ?? "-"} 「${esc(f.content)}」——${esc(f.reason || "")}${f.synced ? "（已提醒主AI）" : ""}`
    ).join("\n"))}</div>
  </details>` : ""}

  <details class="sec"><summary>心流留言</summary>
    <div class="sec-body notes dimmed">${esc((u.heart_notes || []).slice(-8).join("\n")) || "无"}</div>
  </details>

  <details class="sec"><summary>聊天记录 / NapCat 连通性</summary>
    <div class="sec-body">
      <div class="chat-bar">
        <button class="btn small" data-chat="load">加载最近 20 条</button>
        <span class="dim" id="chat-status-${esc(u.umo.slice(-8))}">用于判断 NapCat 是否连通</span>
      </div>
      <div class="chat-box hidden"></div>
    </div>
  </details>

  <details class="sec"><summary>子AI 调用记录（${logs.length}）</summary>
    <div class="sec-body">${logs.length ? renderLogs(logs) : `<div class="notes dimmed">暂无</div>`}</div>
  </details>`;
}

function renderPlans(u, plans) {
  const rows = plans.map((p) => `
    <tr data-pid="${esc(p.id)}">
      <td>${esc(p.id)}</td>
      <td>${esc(p.window)}</td>
      <td><input class="w-time2" placeholder="新时间 HH:MM" /></td>
      <td><input class="wide w-note" value="${esc(p.note)}" /></td>
      <td><input class="w-search" value="${esc(p.search_query || "")}" placeholder="留空=不搜索" /></td>
      <td>${p.source === "sub_ai" ? "子AI" : "主AI"}${p.skip ? "（跳过）" : ""}</td>
      <td>
        <button class="btn small" data-plan="save">存</button>
        <button class="btn small danger" data-plan="del">删</button>
      </td>
    </tr>`).join("");
  return `<table>
    <tr><th>ID</th><th>窗口</th><th>新时间</th><th>内容</th><th>搜索词</th><th>来源</th><th></th></tr>
    ${rows}</table>`;
}

function renderLogs(logs) {
  return logs.slice().reverse().map((a) => {
    const extra = a.extra && Object.keys(a.extra).length
      ? Object.entries(a.extra).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(" ")
      : "";
    return `
    <details class="log">
      <summary>[${esc(a.ts)}] ${esc(a.kind || "调用")}${extra ? ` <span class="dim">${esc(extra)}</span>` : ""}</summary>
      ${a.output ? `<div class="log-line"><b>输出</b>${esc(a.output)}</div>` : ""}
      ${a.thinking ? `<div class="log-line"><b>思考</b>${esc(a.thinking)}</div>` : `<div class="log-line dim">（该模型未返回思考内容）</div>`}
      ${a.input ? `<div class="log-line dim"><b>输入末段</b>${esc(a.input)}</div>` : ""}
    </details>`;
  }).join("");
}

/* ---------- 详情里的操作 ---------- */
function bindDetail(u) {
  drawerBody.querySelectorAll("button[data-act]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const act = btn.dataset.act;
      btn.disabled = true;
      try {
        if (act === "freq1" || act === "freq3") {
          const n = act === "freq1" ? 1 : 3;
          if (u.daily_max !== n) {
            await bridge.apiPost("user/freq", { umo: u.umo, daily_max: n });
            toast("已设为一天" + (n === 1 ? "一" : "三") + "次");
          }
        } else if (act === "toggle") {
          await bridge.apiPost("user/toggle", { umo: u.umo });
          toast(u.enabled ? "已停用" : "已启用");
        } else if (act === "test") {
          await bridge.apiPost("user/test", { umo: u.umo });
          toast("已提交测试，稍后收到消息");
        } else if (act === "clear") {
          if (!confirm("确定清除该用户全部数据？")) { btn.disabled = false; return; }
          await bridge.apiPost("user/clear", { umo: u.umo });
          toast("已清除");
          closeDrawer();
        }
        await load();
        if (act !== "clear") {
          const nu = CURRENT.find((x) => x.umo === u.umo);
          if (nu) openDrawer(nu);
        }
      } catch (e) {
        toast("操作失败: " + e);
      }
      btn.disabled = false;
    });
  });
  drawerBody.querySelectorAll("button[data-chat]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const box = drawerBody.querySelector(".chat-box");
      const status = drawerBody.querySelector(".chat-bar .dim");
      btn.disabled = true;
      box.classList.remove("hidden");
      box.textContent = "正在连接 NapCat 拉取…";
      try {
        const res = await bridge.apiPost("chat/history", { umo: u.umo, count: 20 });
        if (res && res.message) {
          box.innerHTML = `<span class="chat-err">连接失败：${esc(res.message)}</span>`;
          if (status) status.textContent = "状态：未连通";
        } else {
          const lines = (res.messages || []).map((m) =>
            `<div class="chat-line ${m.role}">` +
            `<span class="chat-time">${esc(m.time)}</span>` +
            `<span class="chat-role">${m.role === "bot" ? "AI" : "用户"}</span>` +
            `${esc(m.text)}</div>`
          ).join("");
          box.innerHTML = lines
            ? lines + `<div class="dim chat-ok">连通正常，共 ${res.count} 条（机器人 QQ ${esc(res.bot_qq)}）</div>`
            : `<span class="chat-err">连通正常，但该会话没有可显示的消息</span>`;
          if (status) status.textContent = "状态：已连通";
        }
      } catch (e) {
        box.innerHTML = `<span class="chat-err">请求异常：${esc(String(e))}</span>`;
        if (status) status.textContent = "状态：请求异常";
      }
      btn.disabled = false;
    });
  });
  drawerBody.querySelectorAll("button[data-plan]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tr = btn.closest("tr");
      const plan_id = tr.dataset.pid;
      try {
        if (btn.dataset.plan === "del") {
          await bridge.apiPost("plan/delete", { umo: u.umo, plan_id });
          toast("已删除");
        } else {
          const payload = {
            umo: u.umo, plan_id,
            note: tr.querySelector(".w-note").value.trim(),
            search_query: tr.querySelector(".w-search").value.trim(),
          };
          const tt = tr.querySelector(".w-time2").value.trim();
          if (tt) payload.trigger_time = tt;
          const res = await bridge.apiPost("plan/update", payload);
          if (res && res.message) return toast("失败: " + res.message);
          toast("已保存");
        }
        await load();
        const nu = CURRENT.find((x) => x.umo === u.umo);
        if (nu) openDrawer(nu);
      } catch (e) {
        toast("操作失败: " + e);
      }
    });
  });
}

/* ---------- 搜索测试 ---------- */
$("search-btn").addEventListener("click", () => $("search-panel").classList.toggle("hidden"));
$("search-close").addEventListener("click", () => $("search-panel").classList.add("hidden"));
$("search-go").addEventListener("click", async () => {
  const q = $("search-input").value.trim();
  if (!q) return;
  const box = $("search-result");
  box.classList.remove("hidden");
  box.textContent = "搜索中…";
  const res = await bridge.apiPost("search/test", { query: q });
  box.textContent = (res && res.result) || JSON.stringify(res);
});

$("refresh-btn").addEventListener("click", load);

/* ---------- 启动 ---------- */
await bridge.ready();
load();
