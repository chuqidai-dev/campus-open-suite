/**
 * 校园趣味问答挑战（Drop-In Gameplay Plugin 最小可运行范本）
 *
 * 接入规范：
 * 1. 无需修改主站或社区任何核心文件，只需把插件放进 `packages/minigames-system/plugins/<id>/`；
 * 2. 通过 `@campus-suite/contracts` 的 `defineCommunityPlugin` 导出 `createPlugin()`；
 * 3. `mountUI(container, bridge, auth)` 必须返回彻底清理 DOM 与事件监听的 `cleanup()` 函数；
 * 4. 严禁使用 `innerHTML` 拼接用户输入、严禁外链 CDN/网络请求、严禁暴力元素或真实隐私数据。
 */
import { defineCommunityPlugin } from '../../../contracts/src/community-plugin.js';

const QUESTIONS = [
  { q: 'Campus Open Suite 的建筑屋顶遵循哪条硬红线？', opts: ['屋顶零杂物设备（无外机/水箱）', '随机摆满空调外机'], ans: 0 },
  { q: '想贡献一套 128×128 像素校服，需要放进哪个目录？', opts: ['改写 character.js 核心文件', 'packages/avatar-studio/outfits/*.json'], ans: 1 },
  { q: '开源共创中，实拍参考照片应该怎么处理？', opts: ['仅留存贡献者本地电脑，严禁上传', '直接打包进 GitHub 仓库'], ans: 0 },
];

export function createPlugin() {
  return defineCommunityPlugin({
    id: 'starter-campus-quiz',
    name: '校园趣味问答挑战',
    version: '1.0.0',

    registerWorldLoader(/* mapRegistry */) {
      // 如玩法需要额外挂载 3D 互动点位/道具，可在此通过 mapRegistry 注册钩子（纯 UI 玩法可留空）
    },

    mountUI(container, bridge) {
      if (!container || typeof document === 'undefined') return () => {};
      let idx = 0;
      let score = 0;

      const panel = document.createElement('section');
      panel.className = 'cos-plugin-card';
      panel.style.cssText = 'max-width:420px;padding:16px 18px;border-radius:12px;background:rgba(15,29,46,.94);color:#e9f3fc;border:1px solid rgba(126,200,242,.28);font-family:system-ui,sans-serif;';

      const title = document.createElement('h3');
      title.style.cssText = 'margin:0 0 8px;font-size:16px;';
      const campusId = typeof bridge?.getActiveCampus === 'function' ? bridge.getActiveCampus() : 'starter-template';
      title.textContent = `校园趣味问答 · ${campusId}`;

      const body = document.createElement('div');
      body.style.cssText = 'font-size:13.5px;line-height:1.6;';
      panel.append(title, body);
      container.appendChild(panel);

      const render = () => {
        body.textContent = '';
        if (idx >= QUESTIONS.length) {
          const done = document.createElement('p');
          done.textContent = `挑战完成！答对 ${score} / ${QUESTIONS.length} 题。`;
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.textContent = '再来一局';
          retry.style.cssText = 'margin-top:8px;padding:6px 12px;border-radius:7px;border:0;background:#38bdf8;color:#082032;font-weight:700;cursor:pointer;';
          retry.onclick = () => { idx = 0; score = 0; render(); };
          body.append(done, retry);
          return;
        }
        const cur = QUESTIONS[idx];
        const qEl = document.createElement('p');
        qEl.style.margin = '0 0 10px';
        qEl.textContent = `(${idx + 1}/${QUESTIONS.length}) ${cur.q}`;
        body.appendChild(qEl);
        cur.opts.forEach((txt, oi) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = txt;
          btn.style.cssText = 'display:block;width:100%;text-align:left;margin:6px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(126,200,242,.26);background:rgba(82,200,242,.12);color:#e9f3fc;cursor:pointer;';
          btn.onclick = () => {
            if (oi === cur.ans) score++;
            idx++;
            render();
          };
          body.appendChild(btn);
        });
      };

      render();
      return () => {
        if (panel.parentNode) panel.parentNode.removeChild(panel);
      };
    },
  });
}

export default createPlugin;
