/**
 * 模块 C-1：原卡状态栏无痕融底渲染器
 * 原生 DOM 接管 <日期><时间><天气><地点><评语>（兼容成对闭合标签与无闭合单行标签）
 */

const POEMS = [
    '十年磨一剑，霜刃未曾试',
    '竹杖芒鞋轻胜马，一蓑烟雨任平生',
    '独立天地间，清风洒兰雪',
    '万里独吟迎雪去，平生一剑带霜携',
    '十步杀一人，千里不留行',
    '事了拂衣去，深藏身与名',
    '满堂花醉三千客，一剑霜寒十四州',
    '一笑出门去，千里落花风',
    '饮马渡秋水，水寒风似刀',
    '一箫一剑平生意，负尽狂名十五年',
    '满船明月从此去，本是江湖寂寞人',
];

const SKIN_META = {
    night: { t1: '花外潮回', t2: '剑边虹去，抚寒江千里', seal: '杀', motto: '忽有狂徒夜磨刀' },
    ivory: { t1: '剑债不还', t2: '情债也不还', seal: '侠', motto: '一笔勾销' },
    jade: { t1: '青门何有', t2: '几堆竹素，二顷梅花', seal: '隐', motto: '梦里依旧 明月天涯' },
};

const STATUS_REGEX = /<日期>([\s\S]*?)(?:<\/日期>|\n)[\s\S]*?<时间>([\s\S]*?)(?:<\/时间>|\n)[\s\S]*?<天气>([\s\S]*?)(?:<\/天气>|\n)[\s\S]*?<地点>([\s\S]*?)(?:<\/地点>|\n)[\s\S]*?<评语>([\s\S]*?)(?:<\/评语>|$)/i;

function escapeHtml(str) {
    return (str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * 彻底清理 DOM 中残留的原始状态栏文本（无论是否带闭合标签、是否被拆成多行或单段 <br>）
 */
function stripRawStatusNodes(mesText) {
    mesText.querySelectorAll('日期, 时间, 天气, 地点, 评语').forEach(el => el.remove());

    mesText.querySelectorAll('iframe').forEach(iframe => {
        const srcdoc = iframe.getAttribute('srcdoc') || '';
        if (srcdoc.includes('statusWrapper') || srcdoc.includes('posterBox')) {
            iframe.style.display = 'none';
        }
    });

    const pairedPatterns = [
        /(?:<|&lt;)日期(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/日期(?:>|&gt;)/gi,
        /(?:<|&lt;)时间(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/时间(?:>|&gt;)/gi,
        /(?:<|&lt;)天气(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/天气(?:>|&gt;)/gi,
        /(?:<|&lt;)地点(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/地点(?:>|&gt;)/gi,
        /(?:<|&lt;)评语(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/评语(?:>|&gt;)/gi,
    ];
    // 兼容无闭合标签或被浏览器吞掉闭合标签的裸行（如 &lt;日期&gt;玄昭十五年 夏至<br>）
    const linePattern = /(?:<|&lt;)(?:日期|时间|天气|地点|评语)(?:>|&gt;)[^\n<]*(?:<br\s*\/?>|\n|$)/gi;

    mesText.querySelectorAll('p, div, span, li').forEach(el => {
        if (el.closest('.sy-status-fold') || el.closest('.sy-vinyl-player') || el.closest('details')) return;
        // 跳过包含整个状态栏的父容器，只处理最内层段落
        if (el.querySelector('.sy-status-fold, .sy-vinyl-player')) return;
        const txt = el.textContent || '';
        if (!/(<日期>|<时间>|<天气>|<地点>|<评语>)/.test(txt)) return;

        let html = el.innerHTML;
        pairedPatterns.forEach(re => { html = html.replace(re, ''); });
        html = html.replace(linePattern, '');
        // 清理可能残留的孤立闭合标签
        html = html.replace(/(?:<|&lt;)\/(?:日期|时间|天气|地点|评语)(?:>|&gt;)/gi, '');

        const stripped = html.replace(/<br\s*\/?>/gi, '').replace(/&nbsp;/gi, '').trim();
        if (!stripped) {
            el.style.display = 'none';
        } else {
            el.innerHTML = html.replace(/(<br\s*\/?>\s*)+$/gi, '').trim();
        }
    });
}

export function renderStatusBarInMessage(mesEl, rawText, currentSkin, onCycleSkin) {
    if (!mesEl || !rawText) return;
    const match = rawText.match(STATUS_REGEX);
    if (!match) return;

    const mesText = mesEl.querySelector('.mes_text');
    if (!mesText) return;

    stripRawStatusNodes(mesText);

    const existing = mesText.querySelector('.sy-status-fold');
    if (existing) {
        updateStatusSkinMeta(existing, currentSkin);
        return;
    }

    const [, date, time, weather, location, comment] = match.map(s => (s || '').trim());
    const meta = SKIN_META[currentSkin] || SKIN_META.night;
    const poem = POEMS[Math.floor(Math.random() * POEMS.length)].replace(/[，。？]/g, '<br>');

    const wrapper = document.createElement('div');
    wrapper.className = 'sy-status-fold';
    wrapper.innerHTML = `
        <div class="sy-status-head">
            <div class="sy-status-head-left">
                <span class="sy-status-t1">${meta.t1}</span>
                <span class="sy-status-t2">${meta.t2}</span>
            </div>
            <button type="button" class="sy-seal-btn">${meta.seal}</button>
        </div>
        <div class="sy-status-body">
            <div class="sy-status-left">
                <div class="sy-st-top">${escapeHtml(date)} &nbsp;·&nbsp; ${escapeHtml(time)}</div>
                <div class="sy-st-row"><b>天气</b><span>${escapeHtml(weather)}</span></div>
                <div class="sy-st-row"><b>地点</b><span>${escapeHtml(location)}</span></div>
                <div class="sy-st-comment">
                    <span class="sy-st-comment-tag">【系统评语】</span>
                    <span>${comment}</span>
                </div>
                <div class="sy-st-motto">${meta.motto}</div>
            </div>
            <div class="sy-status-poem">${poem}</div>
        </div>
    `;

    wrapper.querySelector('.sy-status-head').addEventListener('click', (e) => {
        if (e.target.closest('.sy-seal-btn')) return;
        wrapper.classList.toggle('collapsed');
    });

    wrapper.querySelector('.sy-seal-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof onCycleSkin === 'function') onCycleSkin();
    });

    mesText.appendChild(wrapper);
}

export function updateStatusSkinMeta(foldEl, skin) {
    const meta = SKIN_META[skin] || SKIN_META.night;
    const t1 = foldEl.querySelector('.sy-status-t1');
    const t2 = foldEl.querySelector('.sy-status-t2');
    const seal = foldEl.querySelector('.sy-seal-btn');
    const motto = foldEl.querySelector('.sy-st-motto');
    if (t1) t1.textContent = meta.t1;
    if (t2) t2.textContent = meta.t2;
    if (seal) seal.textContent = meta.seal;
    if (motto) motto.textContent = meta.motto;
}

export function syncAllStatusBars(skin) {
    document.querySelectorAll('.sy-status-fold').forEach(el => updateStatusSkinMeta(el, skin));
}
