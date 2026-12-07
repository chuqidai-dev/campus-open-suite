import { getLang } from './i18n.js';
import { trackFeature } from '../../art-engine/src/campus-analytics.js';

/**
 * hibuaa · AI 助手「肖肖学姐」模拟微信对话窗与云端长期记忆子模块
 * 从 demo3d/campus-online-ui.js 渐进拆出（遵循 AGENTS.md `ctx` 依赖注入范式，保持 100% 行为等价）。
 */

const LOCAL_XIAOXIAO_HIST_KEY = 'campus3d_xiaoxiao_history_v1';

const XIAOXIAO_WELCOME_MSG = '学弟/学妹你好呀～我是北航学院路校区的 AI 助手肖肖学姐！✨\n不管是找教学楼、食堂好吃的、宿舍生活日常，还是学习科研问题，都可以随时像发微信一样问我哦～';

const XIAOXIAO_SYSTEM_PROMPT = [
  '你是「肖肖学姐」，北京航空航天大学（北航）学院路校区一位温柔热情、幽默接地气的大四学姐兼校园 AI 助手。',
  '你对北航学院路校区了如指掌：新主楼（A~H座与二层大平台）、知行楼（北楼艺术馆与南楼）、老主楼群（主M/主南/主北、一至四号楼、五/七/九号楼）、图书馆与求是广场、合一楼（餐饮/茶百道/银行/修车摊）、学二食堂（南区食堂/航味）与新北食堂、南北学生公寓（含5公寓地下物美超市）、绿园、晨兴音乐厅、航空航天博物馆、操场与体育馆/游泳馆等。',
  '请用自然亲切的微信聊天口吻回复（像真实学姐给学弟学妹发微信一样，简洁清晰、分段自然，不要用生硬的机器客服套话或大段复杂 Markdown 标题）。',
].join('\n');

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const mkCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

export function initCampusXiaoxiaoUI(ctx) {
  const {
    btnXiaoxiao,
    isGuestMode,
    getMe,
    getAiApiCfg,
    scopedGetItem,
    scopedSetItem,
    requestCompletion,
    renderMeAvatarCanvas,
    showBanner,
    requireAuth,
    isModalOpen,
    closeModal,
    closeForumDrawer,
    closeCamDropdown,
    closeLangDropdown,
    syncDockActive,
    clearMovementKeys,
    showSettings,
  } = ctx;

  const xiaoxiaoOverlay = document.getElementById('xiaoxiao-overlay');
  const wxChatFrameEl = xiaoxiaoOverlay ? xiaoxiaoOverlay.querySelector('.wx-chat-frame') : null;
  const wxCloseBtn = document.getElementById('wx-close-btn');
  const wxTitleEl = document.getElementById('wx-title');
  const wxSubtitleEl = document.getElementById('wx-subtitle');
  const wxMoreBtn = document.getElementById('wx-more-btn');
  const wxMoreMenu = document.getElementById('wx-more-menu');
  const wxActMemoryBtn = document.getElementById('wx-act-memory');
  const wxActApiBtn = document.getElementById('wx-act-api');
  const wxActClearBtn = document.getElementById('wx-act-clear');
  const wxMsgListEl = document.getElementById('wx-msg-list');
  const wxInputEl = document.getElementById('wx-input');
  const wxSendBtn = document.getElementById('wx-send-btn');
  const wxMemoryViewEl = document.getElementById('wx-memory-view');
  const wxMemRefreshSummaryBtn = document.getElementById('wx-mem-refresh-summary');
  const wxMemSummaryBoxEl = document.getElementById('wx-mem-summary-box');
  const wxMemSummaryMetaEl = document.getElementById('wx-mem-summary-meta');
  const wxMemCountEl = document.getElementById('wx-mem-count');
  const wxMemListEl = document.getElementById('wx-mem-list');
  const wxMemEditBarEl = document.getElementById('wx-mem-edit-bar');
  const wxMemEditLabelEl = document.getElementById('wx-mem-edit-label');
  const wxMemEditCancelBtn = document.getElementById('wx-mem-edit-cancel');
  const wxMemInputEl = document.getElementById('wx-mem-input');
  const wxMemSaveBtn = document.getElementById('wx-mem-save-btn');

  let xiaoxiaoHistory = [{ role: 'assistant', content: XIAOXIAO_WELCOME_MSG, ts: Date.now(), isWelcome: true }];
  let xiaoxiaoHasMore = false;
  let xiaoxiaoOldestId = 0;
  let xiaoxiaoTotalMsgs = 0;
  let xiaoxiaoLoadingMore = false;
  let xiaoxiaoSyncedUserId = null;
  let xiaoxiaoMemoryOpen = false;
  let xiaoxiaoEditingMemId = null;
  let xiaoxiaoSummarizing = false;
  let xiaoxiaoMemory = {
    summary: '',
    summaryUpdated: 0,
    lastMsgId: 0,
    unsummarizedCount: 0,
    totalMessages: 0,
    memories: [],
  };
  let xiaoxiaoBusy = false;
  let xiaoxiaoQuota = { configured: false, enabled: false, limit: 10, used: 0, remaining: 0, model: '' };

  const saveXiaoxiaoHistory = () => {
    if (isGuestMode()) return;
    const toCache = xiaoxiaoHistory
      .filter((m) => m && !m.isWelcome && !m.needApiBtn && (m.role === 'user' || m.role === 'assistant'))
      .slice(-60);
    scopedSetItem(LOCAL_XIAOXIAO_HIST_KEY, JSON.stringify(toCache));
  };

  function loadLocalCache() {
    xiaoxiaoHistory = [{ role: 'assistant', content: XIAOXIAO_WELCOME_MSG, ts: Date.now(), isWelcome: true }];
    xiaoxiaoHasMore = false;
    xiaoxiaoOldestId = 0;
    xiaoxiaoTotalMsgs = 0;
    xiaoxiaoSyncedUserId = null;
    xiaoxiaoMemory = { summary: '', summaryUpdated: 0, lastMsgId: 0, unsummarizedCount: 0, totalMessages: 0, memories: [] };
    try {
      const rawHist = JSON.parse(scopedGetItem(LOCAL_XIAOXIAO_HIST_KEY) || 'null');
      if (Array.isArray(rawHist) && rawHist.length) {
        const cleanHist = rawHist
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .slice(-60);
        if (cleanHist.length) xiaoxiaoHistory = cleanHist;
      }
    } catch {}
  }

  function resetGuest() {
    xiaoxiaoHistory = [{ role: 'assistant', content: XIAOXIAO_WELCOME_MSG, ts: Date.now(), isWelcome: true }];
    xiaoxiaoHasMore = false;
    xiaoxiaoOldestId = 0;
    xiaoxiaoTotalMsgs = 0;
    xiaoxiaoSyncedUserId = null;
    xiaoxiaoMemory = { summary: '', summaryUpdated: 0, lastMsgId: 0, unsummarizedCount: 0, totalMessages: 0, memories: [] };
    xiaoxiaoEditingMemId = null;
  }

  function renderXiaoxiaoAvatarCanvas() {
    const c = mkCanvas(32, 32);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    // 清新樱粉蓝渐变底色
    g.fillStyle = '#e3f1ff'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#f9e8ef'; g.fillRect(0, 18, 32, 14);
    // 栗棕长发后披肩
    g.fillStyle = '#472a26';
    g.fillRect(6, 3, 20, 6);
    g.fillRect(4, 6, 24, 19);
    g.fillStyle = '#68403a';
    g.fillRect(8, 4, 12, 2);
    // 北航蓝白领学姐毛衣制服
    g.fillStyle = '#2d68c4';
    g.fillRect(5, 24, 22, 8);
    g.fillStyle = '#ffffff';
    g.fillRect(10, 23, 12, 3);
    g.fillStyle = '#ffe4cf';
    g.fillRect(13, 21, 6, 3);
    g.fillStyle = '#df4242';
    g.fillRect(14, 25, 4, 5);
    // 脸庞与刘海
    g.fillStyle = '#ffe4cf';
    g.fillRect(8, 10, 16, 12);
    g.fillRect(10, 22, 12, 1);
    g.fillStyle = '#472a26';
    g.fillRect(7, 7, 18, 4);
    g.fillRect(8, 11, 4, 1);
    g.fillRect(14, 11, 4, 1);
    g.fillRect(20, 11, 4, 1);
    // 红色蝴蝶结发卡
    g.fillStyle = '#e23d3d';
    g.fillRect(21, 6, 5, 4);
    g.fillStyle = '#ff9898';
    g.fillRect(22, 7, 2, 1);
    // 眼睛高光、腮红与微笑
    g.fillStyle = '#241715';
    g.fillRect(10, 14, 3, 3);
    g.fillRect(19, 14, 3, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(10, 14, 1, 1);
    g.fillRect(19, 14, 1, 1);
    g.fillStyle = '#ffa6b2';
    g.fillRect(8, 17, 3, 2);
    g.fillRect(21, 17, 3, 2);
    g.fillStyle = '#d46262';
    g.fillRect(14, 19, 4, 1);
    g.fillRect(13, 18, 1, 1);
    g.fillRect(18, 18, 1, 1);
    return c;
  }

  function syncXiaoxiaoSubtitle() {
    if (!wxSubtitleEl || xiaoxiaoBusy) return;
    if (xiaoxiaoMemoryOpen) {
      if (wxTitleEl) wxTitleEl.textContent = '肖肖学姐 · 记忆';
      wxSubtitleEl.textContent = '跨设备云端同步 · 对话自动结合上下文发送';
      return;
    }
    if (wxTitleEl) wxTitleEl.textContent = '肖肖学姐';
    const aiApiCfg = getAiApiCfg() || {};
    if (String(aiApiCfg.apiKey || '').trim()) {
      wxSubtitleEl.textContent = `个人 API · ${aiApiCfg.model || '已配置'}`;
    } else if (xiaoxiaoQuota.configured && xiaoxiaoQuota.enabled) {
      wxSubtitleEl.textContent = `北航 AI 学姐 · 今日免费 ${xiaoxiaoQuota.remaining}/${xiaoxiaoQuota.limit}`;
    } else {
      wxSubtitleEl.textContent = '北航 AI 学姐助手';
    }
  }

  async function refreshXiaoxiaoQuota() {
    try {
      const r = await fetch('/api/xiaoxiao/quota', { credentials: 'same-origin' });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        if (d) {
          xiaoxiaoQuota = { ...xiaoxiaoQuota, ...d };
          syncXiaoxiaoSubtitle();
        }
      }
    } catch {}
  }

  function formatWxTimeTag(ts) {
    const d = new Date(Number(ts) || Date.now());
    const now = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
      return hm;
    }
    if (d.getFullYear() === now.getFullYear()) {
      return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
    }
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
  }

  function buildClientMemoryPromptSection() {
    const parts = [];
    const sum = String(xiaoxiaoMemory.summary || '').trim();
    if (sum) {
      parts.push(`【关于这位同学的长期记忆摘要（系统根据历史聊天记录自动总结）】\n${sum.slice(0, 650)}`);
    }
    const items = Array.isArray(xiaoxiaoMemory.memories) ? xiaoxiaoMemory.memories : [];
    if (items.length) {
      const lines = [];
      let totalChars = 0;
      for (let i = 0; i < items.length; i++) {
        const line = `${i + 1}. ${items[i].content}`;
        if (totalChars + line.length > 1800) break;
        lines.push(line);
        totalChars += line.length;
      }
      if (lines.length) {
        parts.push(`【这位同学主动保存的记忆（请务必牢记并在合适时机自然运用，不要生硬背诵）】\n${lines.join('\n')}`);
      }
    }
    return parts.join('\n\n');
  }

  async function loadCloudXiaoxiaoMemory() {
    if (isGuestMode()) return xiaoxiaoMemory;
    try {
      const r = await fetch('/api/xiaoxiao/memory', { credentials: 'same-origin' });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        if (d) {
          xiaoxiaoMemory = {
            summary: String(d.summary || ''),
            summaryUpdated: Number(d.summaryUpdated || 0),
            lastMsgId: Number(d.lastMsgId || 0),
            unsummarizedCount: Number(d.unsummarizedCount || 0),
            totalMessages: Number(d.totalMessages || 0),
            memories: Array.isArray(d.memories) ? d.memories : [],
          };
          if (xiaoxiaoMemoryOpen) renderXiaoxiaoMemoryView();
        }
      }
    } catch {}
    return xiaoxiaoMemory;
  }

  async function loadCloudXiaoxiaoHistory(force = false) {
    const me = getMe();
    if (isGuestMode() || !me) return;
    if (!force && xiaoxiaoSyncedUserId === me.id) return;
    try {
      let r = await fetch('/api/xiaoxiao/history?limit=80', { credentials: 'same-origin' });
      if (!r.ok) return;
      let d = await r.json().catch(() => null);
      if (!d) return;

      // 若云端尚无记录但旧版本地存有聊天记录，自动无感迁移到云端永久保留
      if (Number(d.total || 0) === 0) {
        const legacy = xiaoxiaoHistory
          .filter((m) => m && !m.isWelcome && !m.needApiBtn && m.content !== XIAOXIAO_WELCOME_MSG && (m.role === 'user' || m.role === 'assistant'))
          .slice(-40);
        if (legacy.length) {
          const mig = await fetch('/api/xiaoxiao/messages', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
            body: JSON.stringify({ messages: legacy, onlyIfEmpty: true, triggerSummary: true }),
          }).catch(() => null);
          if (mig && mig.ok) {
            r = await fetch('/api/xiaoxiao/history?limit=80', { credentials: 'same-origin' });
            if (r.ok) d = await r.json().catch(() => d);
          }
        }
      }

      const list = Array.isArray(d.messages) ? d.messages : [];
      xiaoxiaoHasMore = Boolean(d.hasMore);
      xiaoxiaoOldestId = Number(d.oldestId || 0);
      xiaoxiaoTotalMsgs = Number(d.total || list.length);
      xiaoxiaoSyncedUserId = me.id;
      xiaoxiaoHistory = list.length
        ? list
        : [{ role: 'assistant', content: XIAOXIAO_WELCOME_MSG, ts: Date.now(), isWelcome: true }];
      saveXiaoxiaoHistory();
      if (isXiaoxiaoOpen() && !xiaoxiaoMemoryOpen) renderXiaoxiaoMessages();
    } catch {}
  }

  async function loadOlderXiaoxiaoHistory() {
    if (isGuestMode() || !xiaoxiaoHasMore || !xiaoxiaoOldestId || xiaoxiaoLoadingMore) return;
    xiaoxiaoLoadingMore = true;
    renderXiaoxiaoMessages({ preserveScroll: true });
    const prevHeight = wxMsgListEl ? wxMsgListEl.scrollHeight : 0;
    const prevTop = wxMsgListEl ? wxMsgListEl.scrollTop : 0;
    try {
      const r = await fetch(`/api/xiaoxiao/history?limit=80&before=${encodeURIComponent(xiaoxiaoOldestId)}`, {
        credentials: 'same-origin',
      });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        if (d && Array.isArray(d.messages) && d.messages.length) {
          const existingIds = new Set(xiaoxiaoHistory.map((m) => m.id).filter(Boolean));
          const older = d.messages.filter((m) => !existingIds.has(m.id));
          xiaoxiaoHistory = [...older, ...xiaoxiaoHistory];
          xiaoxiaoHasMore = Boolean(d.hasMore);
          xiaoxiaoOldestId = Number(d.oldestId || xiaoxiaoOldestId);
          xiaoxiaoTotalMsgs = Number(d.total || xiaoxiaoTotalMsgs);
        } else {
          xiaoxiaoHasMore = false;
        }
      }
    } catch {} finally {
      xiaoxiaoLoadingMore = false;
      renderXiaoxiaoMessages({ preserveScroll: true });
      if (wxMsgListEl) {
        wxMsgListEl.scrollTop = prevTop + (wxMsgListEl.scrollHeight - prevHeight);
      }
    }
  }

  async function clientGenerateMemorySummary() {
    const dialog = xiaoxiaoHistory
      .filter((m) => m && !m.isWelcome && !m.needApiBtn && (m.role === 'user' || m.role === 'assistant'))
      .slice(-30);
    if (!dialog.length) throw new Error('还没有历史聊天记录，先和肖肖学姐聊几句吧～');
    const transcript = dialog.map((m) => `${m.role === 'user' ? '同学' : '肖肖学姐'}：${String(m.content || '').slice(0, 320)}`).join('\n');
    const promptMsgs = [
      {
        role: 'system',
        content: '你是北航 AI 助手「肖肖学姐」的长期记忆整理助手，擅长从对话记录中提炼准确、简洁、不编造的用户记忆摘要。只记录对话中明确提到或可靠体现的事实。',
      },
      {
        role: 'user',
        content: [
          xiaoxiaoMemory.summary ? `【已有记忆摘要】\n${xiaoxiaoMemory.summary}` : '【已有记忆摘要】\n（暂无）',
          `【最新对话记录】\n${transcript}`,
          '请把已有记忆摘要与最新对话中有长期价值的事实融合，更新为一段简洁的中文纯文本「记忆摘要」（第三人称，260字以内，不用 Markdown 标题或星号）：重点记录学院/专业/年级/宿舍/称呼/饮食偏好/兴趣/近期计划。',
        ].join('\n\n'),
      },
    ];
    const nextSummary = await requestCompletion(promptMsgs, getAiApiCfg(), 320);
    const saveRes = await fetch('/api/xiaoxiao/memory/summary', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
      body: JSON.stringify({ summary: nextSummary }),
    });
    const saved = await saveRes.json().catch(() => ({}));
    if (!saveRes.ok) throw new Error(saved.error || '保存记忆摘要失败');
    xiaoxiaoMemory = {
      summary: String(saved.summary || nextSummary),
      summaryUpdated: Number(saved.summaryUpdated || Date.now()),
      lastMsgId: Number(saved.lastMsgId || 0),
      unsummarizedCount: Number(saved.unsummarizedCount || 0),
      totalMessages: Number(saved.totalMessages || xiaoxiaoTotalMsgs),
      memories: Array.isArray(saved.memories) ? saved.memories : xiaoxiaoMemory.memories,
    };
  }

  function renderXiaoxiaoMemoryView() {
    if (!wxMemoryViewEl) return;
    if (wxMemSummaryBoxEl) {
      const sum = String(xiaoxiaoMemory.summary || '').trim();
      wxMemSummaryBoxEl.textContent = sum || '暂无记忆摘要，和肖肖学姐多聊几句后系统会自动总结哦～';
      wxMemSummaryBoxEl.classList.toggle('empty', !sum);
    }
    if (wxMemSummaryMetaEl) {
      const left = xiaoxiaoMemory.summaryUpdated
        ? `上次总结：${formatWxTimeTag(xiaoxiaoMemory.summaryUpdated)}`
        : '系统会在累计新对话后自动总结';
      const right = `永久历史：${Math.max(xiaoxiaoTotalMsgs, xiaoxiaoMemory.totalMessages || 0)} 条`;
      wxMemSummaryMetaEl.textContent = `${left}　｜　${right}`;
    }
    if (wxMemRefreshSummaryBtn) {
      wxMemRefreshSummaryBtn.disabled = xiaoxiaoSummarizing;
      wxMemRefreshSummaryBtn.textContent = xiaoxiaoSummarizing ? '总结中…' : '🔄 更新摘要';
    }

    const items = Array.isArray(xiaoxiaoMemory.memories) ? xiaoxiaoMemory.memories : [];
    if (wxMemCountEl) wxMemCountEl.textContent = `${items.length} 条`;
    if (wxMemListEl) {
      wxMemListEl.textContent = '';
      if (!items.length) {
        wxMemListEl.appendChild(el('div', 'wx-mem-empty', '还没有手动保存的记忆，可以在下方输入框添加'));
      } else {
        for (const it of items) {
          const row = el('div', `wx-mem-item${xiaoxiaoEditingMemId === it.id ? ' editing' : ''}`);
          row.appendChild(el('div', 'wx-mem-item-text', it.content));
          const acts = el('div', 'wx-mem-item-acts');
          const editBtn = el('button', 'wx-mem-act-btn', '修改');
          editBtn.type = 'button';
          editBtn.onclick = () => {
            xiaoxiaoEditingMemId = it.id;
            if (wxMemInputEl) {
              wxMemInputEl.value = it.content;
              wxMemInputEl.focus();
              wxMemInputEl.setSelectionRange(wxMemInputEl.value.length, wxMemInputEl.value.length);
            }
            syncXiaoxiaoMemEditorState();
            renderXiaoxiaoMemoryView();
          };
          const delBtn = el('button', 'wx-mem-act-btn danger', '删除');
          delBtn.type = 'button';
          delBtn.onclick = async () => {
            try {
              const r = await fetch(`/api/xiaoxiao/memory/items/${it.id}`, {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: { 'x-campus': '1' },
              });
              const d = await r.json().catch(() => ({}));
              if (!r.ok) { showBanner(d.error || '删除记忆失败'); return; }
              if (xiaoxiaoEditingMemId === it.id) {
                xiaoxiaoEditingMemId = null;
                if (wxMemInputEl) {
                  wxMemInputEl.value = '';
                  wxMemInputEl.style.height = '';
                }
              }
              xiaoxiaoMemory = {
                summary: String(d.summary ?? xiaoxiaoMemory.summary),
                summaryUpdated: Number(d.summaryUpdated ?? xiaoxiaoMemory.summaryUpdated),
                lastMsgId: Number(d.lastMsgId ?? xiaoxiaoMemory.lastMsgId),
                unsummarizedCount: Number(d.unsummarizedCount ?? xiaoxiaoMemory.unsummarizedCount),
                totalMessages: Number(d.totalMessages ?? xiaoxiaoMemory.totalMessages),
                memories: Array.isArray(d.memories) ? d.memories : items.filter((x) => x.id !== it.id),
              };
              syncXiaoxiaoMemEditorState();
              renderXiaoxiaoMemoryView();
              showBanner('已删除该条记忆');
            } catch {
              showBanner('网络异常，删除记忆失败');
            }
          };
          acts.append(editBtn, delBtn);
          row.appendChild(acts);
          wxMemListEl.appendChild(row);
        }
      }
    }
    syncXiaoxiaoMemEditorState();
  }

  function syncXiaoxiaoMemEditorState() {
    const isEdit = xiaoxiaoEditingMemId !== null;
    if (wxMemEditBarEl) wxMemEditBarEl.classList.toggle('show', isEdit);
    if (wxMemEditLabelEl && isEdit) wxMemEditLabelEl.textContent = '✏️ 正在修改已保存的记忆';
    if (wxMemSaveBtn) wxMemSaveBtn.textContent = isEdit ? '保存' : '添加';
  }

  function openXiaoxiaoMemoryView() {
    if (isGuestMode()) return;
    xiaoxiaoMemoryOpen = true;
    xiaoxiaoEditingMemId = null;
    if (wxMemInputEl) {
      wxMemInputEl.value = '';
      wxMemInputEl.style.height = '';
    }
    if (wxMoreMenu) wxMoreMenu.classList.remove('open');
    if (wxChatFrameEl) wxChatFrameEl.classList.add('mem-mode');
    if (wxMemoryViewEl) wxMemoryViewEl.setAttribute('aria-hidden', 'false');
    syncXiaoxiaoSubtitle();
    renderXiaoxiaoMemoryView();
    loadCloudXiaoxiaoMemory();
  }

  function closeXiaoxiaoMemoryView() {
    if (!xiaoxiaoMemoryOpen) return;
    xiaoxiaoMemoryOpen = false;
    xiaoxiaoEditingMemId = null;
    if (wxChatFrameEl) wxChatFrameEl.classList.remove('mem-mode');
    if (wxMemoryViewEl) wxMemoryViewEl.setAttribute('aria-hidden', 'true');
    syncXiaoxiaoSubtitle();
    renderXiaoxiaoMessages();
  }

  async function submitXiaoxiaoMemoryInput() {
    if (isGuestMode() || !wxMemInputEl) return;
    const content = wxMemInputEl.value.trim();
    if (!content) {
      wxMemInputEl.focus();
      showBanner('请输入要添加或修改的记忆内容');
      return;
    }
    if (wxMemSaveBtn) wxMemSaveBtn.disabled = true;
    try {
      const isEdit = xiaoxiaoEditingMemId !== null;
      const endpoint = isEdit ? `/api/xiaoxiao/memory/items/${xiaoxiaoEditingMemId}` : '/api/xiaoxiao/memory/items';
      const r = await fetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify({ content }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        showBanner(d.error || '保存记忆失败');
        return;
      }
      xiaoxiaoMemory = {
        summary: String(d.summary ?? xiaoxiaoMemory.summary),
        summaryUpdated: Number(d.summaryUpdated ?? xiaoxiaoMemory.summaryUpdated),
        lastMsgId: Number(d.lastMsgId ?? xiaoxiaoMemory.lastMsgId),
        unsummarizedCount: Number(d.unsummarizedCount ?? xiaoxiaoMemory.unsummarizedCount),
        totalMessages: Number(d.totalMessages ?? xiaoxiaoMemory.totalMessages),
        memories: Array.isArray(d.memories) ? d.memories : xiaoxiaoMemory.memories,
      };
      xiaoxiaoEditingMemId = null;
      wxMemInputEl.value = '';
      wxMemInputEl.style.height = '';
      syncXiaoxiaoMemEditorState();
      renderXiaoxiaoMemoryView();
      showBanner(isEdit ? '✅ 记忆已修改，下次对话立即生效' : '✅ 记忆已保存，下次对话会自动结合上下文发送');
    } catch {
      showBanner('网络异常，保存记忆失败');
    } finally {
      if (wxMemSaveBtn) wxMemSaveBtn.disabled = false;
    }
  }

  async function triggerManualSummaryRefresh() {
    if (isGuestMode() || xiaoxiaoSummarizing) return;
    xiaoxiaoSummarizing = true;
    renderXiaoxiaoMemoryView();
    try {
      const r = await fetch('/api/xiaoxiao/memory/summarize', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify({ force: true }),
      });
      const d = await r.json().catch(() => ({}));
      const aiApiCfg = getAiApiCfg() || {};
      if (r.ok) {
        xiaoxiaoMemory = {
          summary: String(d.summary || ''),
          summaryUpdated: Number(d.summaryUpdated || Date.now()),
          lastMsgId: Number(d.lastMsgId || 0),
          unsummarizedCount: Number(d.unsummarizedCount || 0),
          totalMessages: Number(d.totalMessages || xiaoxiaoTotalMsgs),
          memories: Array.isArray(d.memories) ? d.memories : xiaoxiaoMemory.memories,
        };
        showBanner('✅ 已根据历史聊天记录更新记忆摘要');
      } else if (d.needClientSummarize && String(aiApiCfg.apiKey || '').trim()) {
        await clientGenerateMemorySummary();
        showBanner('✅ 已使用个人 API 更新记忆摘要');
      } else {
        showBanner(d.error || '更新记忆摘要失败');
      }
    } catch (err) {
      showBanner(err?.message || '更新记忆摘要失败');
    } finally {
      xiaoxiaoSummarizing = false;
      renderXiaoxiaoMemoryView();
    }
  }

  function isXiaoxiaoOpen() {
    return !!(xiaoxiaoOverlay && xiaoxiaoOverlay.classList.contains('open'));
  }

  function renderXiaoxiaoMessages(opts = {}) {
    if (!wxMsgListEl) return;
    wxMsgListEl.textContent = '';

    if (xiaoxiaoHasMore) {
      const moreBtn = el(
        'button',
        'wx-load-more-btn',
        xiaoxiaoLoadingMore ? '正在加载更早记录…' : `⬆️ 加载更早的聊天记录（共 ${xiaoxiaoTotalMsgs} 条）`
      );
      moreBtn.type = 'button';
      moreBtn.disabled = xiaoxiaoLoadingMore;
      moreBtn.onclick = loadOlderXiaoxiaoHistory;
      wxMsgListEl.appendChild(moreBtn);
    }

    let lastTagTs = 0;
    for (const m of xiaoxiaoHistory) {
      const mts = Number(m.ts) || Date.now();
      if (!lastTagTs || mts - lastTagTs > 5 * 60 * 1000) {
        wxMsgListEl.appendChild(el('div', 'wx-time-tag', formatWxTimeTag(mts)));
        lastTagTs = mts;
      }
      const isMe = m.role === 'user';
      const row = el('div', `wx-msg-row ${isMe ? 'me' : 'ai'}`);
      const av = el('div', 'wx-avatar');
      av.appendChild(isMe ? renderMeAvatarCanvas() : renderXiaoxiaoAvatarCanvas());
      const bub = el('div', 'wx-bubble', m.content);
      if (!m.isWelcome && !m.needApiBtn) {
        bub.dataset.i18nSkip = '1';
      }
      if (m.needApiBtn) {
        bub.appendChild(el('br'));
        const cfgBtn = el('button', 'wx-bubble-cfg-btn', '⚙️ 前往填写 API 设置');
        cfgBtn.type = 'button';
        cfgBtn.onclick = () => {
          closeXiaoxiaoChat();
          showSettings(false, { expandApi: true });
        };
        bub.appendChild(cfgBtn);
      }
      row.append(av, bub);
      wxMsgListEl.appendChild(row);
    }

    if (xiaoxiaoBusy) {
      const row = el('div', 'wx-msg-row ai');
      const av = el('div', 'wx-avatar');
      av.appendChild(renderXiaoxiaoAvatarCanvas());
      const bub = el('div', 'wx-bubble', '正在输入…');
      row.append(av, bub);
      wxMsgListEl.appendChild(row);
    }

    if (!opts.preserveScroll) {
      wxMsgListEl.scrollTop = wxMsgListEl.scrollHeight;
    }
  }

  function openXiaoxiaoChat() {
    if (!xiaoxiaoOverlay) return;
    trackFeature('ui_xiaoxiao');
    if (isGuestMode()) {
      requireAuth('未注册游客无法使用肖肖学姐，请先注册或登录', () => openXiaoxiaoChat());
      return;
    }
    if (isModalOpen()) closeModal();
    closeForumDrawer();
    closeCamDropdown();
    closeLangDropdown();
    if (wxMoreMenu) wxMoreMenu.classList.remove('open');
    if (xiaoxiaoMemoryOpen) {
      xiaoxiaoMemoryOpen = false;
      xiaoxiaoEditingMemId = null;
      if (wxChatFrameEl) wxChatFrameEl.classList.remove('mem-mode');
      if (wxMemoryViewEl) wxMemoryViewEl.setAttribute('aria-hidden', 'true');
    }

    xiaoxiaoOverlay.classList.add('open');
    syncDockActive();
    if (clearMovementKeys) clearMovementKeys();

    renderXiaoxiaoMessages();
    syncXiaoxiaoSubtitle();
    refreshXiaoxiaoQuota();
    loadCloudXiaoxiaoHistory(true);
    loadCloudXiaoxiaoMemory();
  }

  function closeXiaoxiaoChat() {
    if (!xiaoxiaoOverlay || !xiaoxiaoOverlay.classList.contains('open')) return;
    xiaoxiaoOverlay.classList.remove('open');
    xiaoxiaoMemoryOpen = false;
    xiaoxiaoEditingMemId = null;
    if (wxChatFrameEl) wxChatFrameEl.classList.remove('mem-mode');
    if (wxMemoryViewEl) wxMemoryViewEl.setAttribute('aria-hidden', 'true');
    if (wxMoreMenu) wxMoreMenu.classList.remove('open');
    syncDockActive();
    if (document.activeElement === wxInputEl) wxInputEl.blur();
    if (document.activeElement === wxMemInputEl) wxMemInputEl.blur();
  }

  async function sendXiaoxiaoMessage() {
    if (isGuestMode()) {
      closeXiaoxiaoChat();
      requireAuth('未注册游客无法使用肖肖学姐，请先注册或登录');
      return;
    }
    if (!wxInputEl || xiaoxiaoBusy) return;
    const text = wxInputEl.value.trim();
    if (!text) return;
    wxInputEl.value = '';
    wxInputEl.style.height = '';

    // 首次真正发言时移除占位欢迎语，避免污染上下文
    if (xiaoxiaoHistory.length === 1 && xiaoxiaoHistory[0].isWelcome) {
      xiaoxiaoHistory = [];
    }
    const userMsgObj = { role: 'user', content: text, ts: Date.now() };
    xiaoxiaoHistory.push(userMsgObj);
    saveXiaoxiaoHistory();

    const aiApiCfg = getAiApiCfg() || {};
    const hasOwnKey = Boolean(String(aiApiCfg.apiKey || '').trim());
    if (!hasOwnKey && !(xiaoxiaoQuota.configured && xiaoxiaoQuota.enabled)) {
      await refreshXiaoxiaoQuota();
    }
    const useServerFree = !hasOwnKey && xiaoxiaoQuota.configured && xiaoxiaoQuota.enabled;

    if (!hasOwnKey && !useServerFree) {
      xiaoxiaoHistory.push({
        role: 'assistant',
        content: '还没有配置你的专属 API Key 哦～点击下方按钮或右上角齿轮「系统设置」，填入你的 API 地址与密钥并点「测试接入」就可以跟我聊天啦！',
        needApiBtn: true,
        ts: Date.now(),
      });
      saveXiaoxiaoHistory();
      renderXiaoxiaoMessages();
      return;
    }

    xiaoxiaoBusy = true;
    if (wxSendBtn) wxSendBtn.disabled = true;
    if (wxTitleEl) wxTitleEl.textContent = '对方正在输入...';
    if (wxSubtitleEl) wxSubtitleEl.textContent = hasOwnKey ? aiApiCfg.model : '校园免费通道';
    renderXiaoxiaoMessages();

    try {
      let reply = '';
      let assistantMsgObj = null;
      if (useServerFree) {
        // 服务端自动拼接云端永久历史上下文 + 记忆摘要 + 已保存的记忆 + 知识库，并在成功后永久落库
        const recent = xiaoxiaoHistory
          .filter((m) => !m.isWelcome && !m.needApiBtn && (m.role === 'user' || m.role === 'assistant'))
          .slice(-16)
          .map((m) => ({ role: m.role, content: m.content }));
        const res = await fetch('/api/xiaoxiao/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
          body: JSON.stringify({ message: text, history: recent }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.quota) xiaoxiaoQuota = { ...xiaoxiaoQuota, ...data.quota };
          const err = new Error(data.error || `请求失败 (${res.status})`);
          err.showApiBtn = Boolean(data.quotaExhausted || res.status === 503);
          throw err;
        }
        reply = String(data.reply || '').trim();
        if (data.userMsg && data.userMsg.id) {
          userMsgObj.id = data.userMsg.id;
          userMsgObj.ts = data.userMsg.ts || userMsgObj.ts;
        }
        assistantMsgObj = data.assistantMsg && data.assistantMsg.id
          ? data.assistantMsg
          : { role: 'assistant', content: reply, ts: Date.now() };
        xiaoxiaoTotalMsgs += 2;
        if (data.quota) xiaoxiaoQuota = { ...xiaoxiaoQuota, ...data.quota };
      } else {
        // 个人 API Key 模式：发给模型前先过服务端阿里云 AI 安全护栏（llm_query_moderation），拦截高/中风险与越狱指令
        try {
          const qGuardRes = await fetch('/api/moderation/llm', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
            body: JSON.stringify({ stage: 'query', text }),
          });
          if (qGuardRes.ok) {
            const qGuard = await qGuardRes.json().catch(() => null);
            if (qGuard && qGuard.blocked) {
              const gErr = new Error(qGuard.advice || qGuard.error || '你的提问包含不合规内容，请换一种方式提问吧～');
              gErr.isGuardBlocked = true;
              throw gErr;
            }
          }
        } catch (guardErr) {
          if (guardErr && guardErr.message && !/failed to fetch|networkerror/i.test(guardErr.message)) {
            throw guardErr;
          }
        }

        // 拉取最新云端记忆与校园知识库，结合记忆摘要 + 已保存记忆 + 最近 16 条上下文发送
        await loadCloudXiaoxiaoMemory();
        let sysPrompt = XIAOXIAO_SYSTEM_PROMPT;
        const extra = [];
        const memSection = buildClientMemoryPromptSection();
        if (memSection) extra.push(memSection);
        try {
          const kbRes = await fetch(`/api/xiaoxiao/kb?q=${encodeURIComponent(text)}`, { credentials: 'same-origin' });
          if (kbRes.ok) {
            const kb = await kbRes.json().catch(() => null);
            if (kb) {
              if (kb.knowledgeText) extra.push('【校园知识库实时资料（请优先参考回答，若与问题无关可忽略）】\n' + kb.knowledgeText);
              if (kb.eventsText) extra.push('【北航近期已核实真实校园活动】\n' + kb.eventsText);
            }
          }
        } catch {}
        const curLang = getLang();
        if (curLang === 'en') extra.push('Language preference: Please reply naturally and concisely in English.');
        else if (curLang === 'fr') extra.push('Préférence de langue : Merci de répondre naturellement et de façon concise en français.');
        if (extra.length) sysPrompt = `${XIAOXIAO_SYSTEM_PROMPT}\n\n${extra.join('\n\n')}`;

        const contextMsgs = [
          { role: 'system', content: sysPrompt },
          ...xiaoxiaoHistory
            .filter((m) => !m.isWelcome && !m.needApiBtn && (m.role === 'user' || m.role === 'assistant'))
            .slice(-17)
            .map((m) => ({ role: m.role, content: m.content })),
        ];
        reply = await requestCompletion(contextMsgs, aiApiCfg, 600);
        // 个人 API Key 模式回复展示前先过服务端阿里云输出安全护栏（llm_response_moderation）
        try {
          const rGuardRes = await fetch('/api/moderation/llm', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
            body: JSON.stringify({ stage: 'response', text: reply }),
          });
          if (rGuardRes.ok) {
            const rGuard = await rGuardRes.json().catch(() => null);
            if (rGuard && rGuard.blocked) {
              reply = rGuard.advice || '抱歉呀，这个问题暂时不太方便回答，我们可以聊聊北航校园生活、选课、食堂或社团活动哦～';
            }
          }
        } catch {}
        assistantMsgObj = { role: 'assistant', content: reply, ts: Date.now() };

        // 将本轮对话同步写入云端数据库永久保存，跨设备可见
        try {
          const sv = await fetch('/api/xiaoxiao/messages', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
            body: JSON.stringify({
              userContent: text,
              userTs: userMsgObj.ts,
              assistantContent: reply,
              assistantTs: assistantMsgObj.ts,
              triggerSummary: Boolean(xiaoxiaoQuota.configured && xiaoxiaoQuota.enabled),
            }),
          });
          if (sv.ok) {
            const sd = await sv.json().catch(() => null);
            if (sd && Array.isArray(sd.saved)) {
              if (sd.saved[0]?.id) userMsgObj.id = sd.saved[0].id;
              if (sd.saved[1]?.id) assistantMsgObj.id = sd.saved[1].id;
            }
          }
        } catch {}
        xiaoxiaoTotalMsgs += 2;
      }

      xiaoxiaoHistory.push(assistantMsgObj || { role: 'assistant', content: reply, ts: Date.now() });
      saveXiaoxiaoHistory();

      // 个人 Key 且未走服务端自动总结时，按阈值异步用个人 Key 更新云端记忆摘要
      if (hasOwnKey && !(xiaoxiaoQuota.configured && xiaoxiaoQuota.enabled)) {
        const nextPending = (xiaoxiaoMemory.unsummarizedCount || 0) + 2;
        xiaoxiaoMemory.unsummarizedCount = nextPending;
        const needThreshold = xiaoxiaoMemory.summary ? 4 : 2;
        if (nextPending >= needThreshold && !xiaoxiaoSummarizing) {
          xiaoxiaoSummarizing = true;
          void clientGenerateMemorySummary()
            .catch(() => {})
            .finally(() => {
              xiaoxiaoSummarizing = false;
              if (xiaoxiaoMemoryOpen) renderXiaoxiaoMemoryView();
            });
        }
      }
    } catch (err) {
      xiaoxiaoHistory.push({
        role: 'assistant',
        content: err && (err.showApiBtn || err.isGuardBlocked) ? err.message : `哎呀，对话出错啦：${err.message || err}`,
        needApiBtn: err && err.isGuardBlocked ? false : (hasOwnKey || Boolean(err && err.showApiBtn)),
        ts: Date.now(),
      });
    } finally {
      xiaoxiaoBusy = false;
      if (wxSendBtn) wxSendBtn.disabled = false;
      syncXiaoxiaoSubtitle();
      if (!xiaoxiaoMemoryOpen) renderXiaoxiaoMessages();
    }
  }

  if (btnXiaoxiao) {
    btnXiaoxiao.onclick = () => {
      if (isXiaoxiaoOpen()) closeXiaoxiaoChat();
      else openXiaoxiaoChat();
    };
  }
  if (wxCloseBtn) {
    wxCloseBtn.onclick = () => {
      if (xiaoxiaoMemoryOpen) closeXiaoxiaoMemoryView();
      else closeXiaoxiaoChat();
    };
  }
  if (wxMoreBtn && wxMoreMenu) {
    wxMoreBtn.onclick = (e) => {
      e.stopPropagation();
      wxMoreMenu.classList.toggle('open');
    };
  }
  if (wxActMemoryBtn) {
    wxActMemoryBtn.onclick = () => {
      openXiaoxiaoMemoryView();
    };
  }
  if (wxActApiBtn) {
    wxActApiBtn.onclick = () => {
      if (wxMoreMenu) wxMoreMenu.classList.remove('open');
      closeXiaoxiaoChat();
      showSettings(false, { expandApi: true });
    };
  }
  if (wxActClearBtn) {
    wxActClearBtn.onclick = async () => {
      if (wxMoreMenu) wxMoreMenu.classList.remove('open');
      if (!window.confirm('确认清空云端与本机保存的全部聊天记录吗？（已手动保存的记忆不会被删除）')) return;
      try {
        await fetch('/api/xiaoxiao/history', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'x-campus': '1' },
        });
      } catch {}
      xiaoxiaoHistory = [{ role: 'assistant', content: XIAOXIAO_WELCOME_MSG, ts: Date.now(), isWelcome: true }];
      xiaoxiaoHasMore = false;
      xiaoxiaoOldestId = 0;
      xiaoxiaoTotalMsgs = 0;
      xiaoxiaoMemory.summary = '';
      xiaoxiaoMemory.summaryUpdated = 0;
      xiaoxiaoMemory.unsummarizedCount = 0;
      xiaoxiaoMemory.totalMessages = 0;
      saveXiaoxiaoHistory();
      renderXiaoxiaoMessages();
      showBanner('已清空聊天记录（已保存的记忆仍完整保留）');
    };
  }
  if (wxMemRefreshSummaryBtn) wxMemRefreshSummaryBtn.onclick = triggerManualSummaryRefresh;
  if (wxMemEditCancelBtn) {
    wxMemEditCancelBtn.onclick = () => {
      xiaoxiaoEditingMemId = null;
      if (wxMemInputEl) {
        wxMemInputEl.value = '';
        wxMemInputEl.style.height = '';
      }
      syncXiaoxiaoMemEditorState();
      renderXiaoxiaoMemoryView();
    };
  }
  if (wxMemSaveBtn) {
    wxMemSaveBtn.addEventListener('pointerdown', (e) => e.preventDefault());
    wxMemSaveBtn.onclick = submitXiaoxiaoMemoryInput;
  }
  if (wxMemInputEl) {
    wxMemInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitXiaoxiaoMemoryInput();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeXiaoxiaoMemoryView();
      }
    });
    wxMemInputEl.addEventListener('keyup', (e) => e.stopPropagation());
    wxMemInputEl.addEventListener('input', () => {
      wxMemInputEl.style.height = '0px';
      const baseH = window.innerHeight <= 520 ? 34 : 36;
      const maxH = window.innerHeight <= 520 ? 64 : 84;
      const nextH = Math.max(baseH, Math.min(maxH, wxMemInputEl.scrollHeight + 2));
      wxMemInputEl.style.height = nextH <= baseH ? '' : `${nextH}px`;
    });
  }
  if (wxSendBtn) {
    wxSendBtn.addEventListener('pointerdown', (e) => e.preventDefault());
    wxSendBtn.onclick = sendXiaoxiaoMessage;
  }
  if (wxInputEl) {
    wxInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendXiaoxiaoMessage();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeXiaoxiaoChat();
      }
    });
    wxInputEl.addEventListener('keyup', (e) => e.stopPropagation());
    wxInputEl.addEventListener('input', () => {
      wxInputEl.style.height = 'auto';
      wxInputEl.style.height = `${Math.min(96, wxInputEl.scrollHeight)}px`;
    });
  }
  if (xiaoxiaoOverlay) {
    for (const evt of ['pointerdown', 'pointermove', 'wheel']) {
      xiaoxiaoOverlay.addEventListener(evt, (e) => {
        if (
          evt === 'pointerdown' &&
          wxMoreMenu &&
          wxMoreMenu.classList.contains('open') &&
          !wxMoreMenu.contains(e.target) &&
          !(wxMoreBtn && wxMoreBtn.contains(e.target))
        ) {
          wxMoreMenu.classList.remove('open');
        }
        if (e.target === xiaoxiaoOverlay && evt === 'pointerdown') {
          closeXiaoxiaoChat();
          return;
        }
        e.stopPropagation();
      });
    }
  }
  if (typeof window !== 'undefined') {
    window.__campusXiaoxiao = {
      open: openXiaoxiaoChat,
      close: closeXiaoxiaoChat,
      openMemory: openXiaoxiaoMemoryView,
      closeMemory: closeXiaoxiaoMemoryView,
      isOpen: isXiaoxiaoOpen,
      isMemoryOpen: () => xiaoxiaoMemoryOpen,
      getHistory: () => xiaoxiaoHistory,
      getMemory: () => xiaoxiaoMemory,
      reloadCloud: async () => { await Promise.all([loadCloudXiaoxiaoHistory(true), loadCloudXiaoxiaoMemory()]); },
    };
  }

  return {
    open: openXiaoxiaoChat,
    close: closeXiaoxiaoChat,
    isOpen: isXiaoxiaoOpen,
    openMemory: openXiaoxiaoMemoryView,
    closeMemory: closeXiaoxiaoMemoryView,
    isMemoryOpen: () => xiaoxiaoMemoryOpen,
    syncSubtitle: syncXiaoxiaoSubtitle,
    loadLocalCache,
    resetGuest,
  };
}
