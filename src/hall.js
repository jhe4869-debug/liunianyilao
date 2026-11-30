/**
 * 模块 D：百晓阁 · 天下舆图书卷 (src/hall.js)
 * 严格按照用户整理的《天下舆图》层级与《详细介绍》原文呈现，不删改、不杜撰。
 * 保留「十九开局」一键切线与世界书自动联动。
 */

import { BAIXIAOGE_ATLAS } from './baixiaoge-data.js';

export const OPENINGS = [
    { idx: 1, name: '开始游戏', desc: '系统随机投放出生点，开启未知江湖。', cat: 'fun', mode: 'player' },
    { idx: 2, name: '霜原镖行', desc: '和几个玩家队友护镖北行，准备从神都启程。', cat: 'drama', mode: 'player' },
    { idx: 3, name: '雨夜逢杀', desc: '雨夜巷口，几道皂衣人影正围攻快剑李十三。', cat: 'drama', mode: 'player' },
    { idx: 4, name: '榜下逢君', desc: '西城门悬赏令下，听见身侧青衣人语带讥讽。', cat: 'drama', mode: 'player' },
    { idx: 5, name: '七日之约', desc: '踏入江湖已一年，西南七绝门山谷修罗场。', cat: 'drama', mode: 'player' },
    { idx: 6, name: '雷雨和血', desc: '躲避雷雨踏入荒废道观，遇见筋骨尽断的黑衣少年。', cat: 'drama', mode: 'player' },
    { idx: 7, name: '盲眼入局', desc: '视觉完全丧失，只能靠玩家直播弹幕当你的眼睛。', cat: 'fun', mode: 'player' },
    { idx: 8, name: '黄沙客栈', desc: '黄昏步入西域无名客栈，厨房传出规律的剁肉声。', cat: 'drama', mode: 'player' },
    { idx: 9, name: '无需代劳', desc: 'Bug 致系统托管两周后上线，救下专属饲养员小莲。', cat: 'fun', mode: 'player' },
    { idx: 10, name: '画舫围杀', desc: '与夜雨迟误听密谋，连环杀阵中的生死交托。', cat: 'drama', mode: 'player' },
    { idx: 11, name: '阳春素面', desc: '秦淮河畔吃一碗最平常的阳春面，邻桌少年暗藏恨意。', cat: 'drama', mode: 'player' },
    { idx: 12, name: '将军在此', desc: '戴上武生花脸面具，是为了成为真正的自己。', cat: 'drama', mode: 'player' },
    { idx: 13, name: '北境断后', desc: '望霜镇废墟雪夜死战狼山骑，听雪楼谢清寒驰援。', cat: 'drama', mode: 'player' },
    { idx: 14, name: '风起青萍', desc: '醉仙居月下屋檐与凌风道别，水无定，花有尽。', cat: 'drama', mode: 'player' },
    { idx: 15, name: '凡躯入世', desc: '土著模式：关闭外挂与复活，以凡躯直面江湖。', cat: 'native', mode: 'native', wiNote: '自动切土著世界书' },
    { idx: 16, name: '神都追风', desc: '与楚歌行夜巡神都撞上雅贼甩锅，屋顶狂飙躲捕快。', cat: 'fun', mode: 'player', wiSpecial: 'yazei', wiNote: '自动开雅贼条目' },
    { idx: 17, name: '疫镇孤灯', desc: '喜提六扇门编制发配西南疫区，竹林旧屋遇陆知微。', cat: 'drama', mode: 'player' },
    { idx: 18, name: '灵魂深潜', desc: '扮演一位世界书中的既有角色（可指定/可随机）。', cat: 'native', mode: 'native', wiNote: '自动切土著世界书' },
    { idx: 19, name: '智力归零', desc: '智力滑块拉到 0，开启离谱「辅助决策模式」。', cat: 'fun', mode: 'player', wiSpecial: 'fool', wiNote: '自动开傻子模式' },
];

const WI_KEYS = {
    playerWorld: '[A选一]玩家user·世界观',
    nativeWorld: '[A选一]土著user·世界观',
    yazei: '楚歌行线:雅贼规则',
    fool: '傻子模式',
};

async function getWorldInfoApi(context) {
    if (typeof context?.loadWorldInfo === 'function') {
        return { loadWorldInfo: context.loadWorldInfo, saveWorldInfo: context.saveWorldInfo };
    }
    for (const path of ['/scripts/world-info.js', '../../../../world-info.js']) {
        try {
            const mod = await import(path);
            if (mod?.loadWorldInfo) return mod;
        } catch (_) {}
    }
    return null;
}

async function syncWorldInfoForOpening(context, opening) {
    try {
        const charObj = context.characters?.[context.characterId];
        const worldName = charObj?.data?.extensions?.world || '-3.03 碎影江湖 世界书';
        const wiApi = await getWorldInfoApi(context);
        if (!wiApi?.loadWorldInfo || !wiApi?.saveWorldInfo) return false;

        const data = await wiApi.loadWorldInfo(worldName);
        if (!data || !data.entries) return false;

        const isNative = opening.mode === 'native';
        let changed = 0;

        Object.values(data.entries).forEach(entry => {
            const comment = entry.comment || '';
            if (comment.includes(WI_KEYS.playerWorld)) {
                entry.disable = isNative;
                changed++;
            } else if (comment.includes(WI_KEYS.nativeWorld)) {
                entry.disable = !isNative;
                changed++;
            } else if (comment.includes(WI_KEYS.yazei)) {
                entry.disable = opening.wiSpecial !== 'yazei';
                changed++;
            } else if (comment.includes(WI_KEYS.fool)) {
                entry.disable = opening.wiSpecial !== 'fool';
                changed++;
            }
        });

        if (changed > 0) {
            await wiApi.saveWorldInfo(worldName, data, true);
            return true;
        }
    } catch (err) {
        console.warn('[百晓阁] 自动同步世界书条目失败（可手动核对）：', err);
    }
    return false;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function previewText(text, max = 68) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function countRegionStats(reg) {
    let nodes = reg.locations.length;
    let chars = 0;
    reg.locations.forEach(l => {
        nodes += (l.sublocations || []).length;
        chars += (l.characters || []).length;
        (l.sublocations || []).forEach(s => {
            chars += (s.characters || []).length;
        });
    });
    return { nodes, chars };
}

/**
 * 展开《百晓阁》天下舆图书卷
 * @param {object} context - SillyTavern.getContext()
 */
export function openBaixiaoge(context) {
    const existing = document.getElementById('suiying-baixiao-overlay');
    if (existing) existing.remove();

    const state = {
        view: 'map', // map | region | location | sublocation | detail | openings
        regionId: null,
        locationId: null,
        sublocationId: null,
        activeItem: null,
        openingCat: 'all',
        search: '',
    };

    const overlay = document.createElement('div');
    overlay.id = 'suiying-baixiao-overlay';
    overlay.innerHTML = `
        <div class="sy-scroll-stage">
            <div class="sy-scroll-roller sy-scroll-roller-left" aria-hidden="true">
                <span class="sy-roller-cap sy-roller-cap-top"></span>
                <span class="sy-roller-body"></span>
                <span class="sy-roller-cap sy-roller-cap-bottom"></span>
            </div>

            <div class="sy-scroll-paper">
                <aside class="sy-bx-cover">
                    <div class="sy-bx-cover-art"></div>
                    <div class="sy-bx-cover-fade"></div>
                    <div class="sy-bx-cover-inner">
                        <div class="sy-bx-seal">百晓阁</div>
                    </div>
                </aside>

                <section class="sy-bx-main">
                    <header class="sy-bx-header">
                        <div class="sy-bx-header-titles">
                            <div class="sy-bx-title">百晓阁</div>
                        </div>
                        <div class="sy-bx-header-right">
                            <input type="text" class="sy-bx-search" id="sy-bx-search" placeholder="寻踪…" />
                            <button type="button" class="sy-bx-mode-btn" id="sy-bx-openings-btn">十九开局</button>
                            <button type="button" class="sy-bx-close">合卷</button>
                        </div>
                    </header>

                    <nav class="sy-bx-breadcrumb" id="sy-bx-breadcrumb"></nav>

                    <div class="sy-bx-body" id="sy-bx-body"></div>
                </section>
            </div>

            <div class="sy-scroll-roller sy-scroll-roller-right" aria-hidden="true">
                <span class="sy-roller-cap sy-roller-cap-top"></span>
                <span class="sy-roller-body"></span>
                <span class="sy-roller-cap sy-roller-cap-bottom"></span>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('is-open')));

    const closeScroll = () => {
        if (overlay.classList.contains('is-closing')) return;
        overlay.classList.remove('is-open');
        overlay.classList.add('is-closing');
        setTimeout(() => overlay.remove(), 380);
    };

    overlay.querySelector('.sy-bx-close').addEventListener('click', closeScroll);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeScroll();
    });

    const bodyEl = overlay.querySelector('#sy-bx-body');
    const crumbEl = overlay.querySelector('#sy-bx-breadcrumb');
    const searchInput = overlay.querySelector('#sy-bx-search');
    const openingsBtn = overlay.querySelector('#sy-bx-openings-btn');

    const getRegion = () => BAIXIAOGE_ATLAS.find(r => r.id === state.regionId) || null;
    const getLocation = () => getRegion()?.locations.find(l => l.id === state.locationId) || null;
    const getSublocation = () => getLocation()?.sublocations?.find(s => s.id === state.sublocationId) || null;

    function renderBreadcrumb() {
        const parts = [{
            label: '天下舆图',
            active: state.view === 'map',
            onClick: () => {
                state.view = 'map';
                state.regionId = null;
                state.locationId = null;
                state.sublocationId = null;
                state.activeItem = null;
                render();
            },
        }];

        const reg = getRegion();
        const loc = getLocation();
        const sub = getSublocation();

        if (state.view === 'openings') {
            parts.push({ label: '十九线开局导引', active: true });
        } else {
            if (reg) {
                parts.push({
                    label: reg.name,
                    active: state.view === 'region',
                    onClick: () => {
                        state.view = 'region';
                        state.locationId = null;
                        state.sublocationId = null;
                        state.activeItem = null;
                        render();
                    },
                });
            }
            if (loc) {
                parts.push({
                    label: loc.name,
                    active: state.view === 'location',
                    onClick: () => {
                        state.view = 'location';
                        state.sublocationId = null;
                        state.activeItem = null;
                        render();
                    },
                });
            }
            if (sub) {
                parts.push({
                    label: sub.name,
                    active: state.view === 'sublocation',
                    onClick: () => {
                        state.view = 'sublocation';
                        state.activeItem = null;
                        render();
                    },
                });
            }
            if (state.view === 'detail' && state.activeItem) {
                parts.push({ label: state.activeItem.name, active: true });
            }
        }

        crumbEl.innerHTML = parts.map((p, i) => `
            ${i > 0 ? '<span class="sy-crumb-sep">›</span>' : ''}
            <button type="button" class="sy-crumb-btn ${p.active ? 'active' : ''}">${escapeHtml(p.label)}</button>
        `).join('');

        crumbEl.querySelectorAll('.sy-crumb-btn').forEach((btn, i) => {
            if (parts[i]?.onClick && !parts[i].active) {
                btn.addEventListener('click', parts[i].onClick);
            }
        });

        openingsBtn.classList.toggle('active', state.view === 'openings');
    }

    function renderMap() {
        const regCoords = {
            beijing: { x: 49, y: 20 },
            zhongyuan: { x: 56, y: 47 },
            jiangnan: { x: 78, y: 74 },
            xinan: { x: 22, y: 74 },
            xiyu: { x: 18, y: 36 },
        };

        const defaultReg = BAIXIAOGE_ATLAS.find(r => r.id === 'zhongyuan') || BAIXIAOGE_ATLAS[0];

        bodyEl.innerHTML = `
            <div class="sy-map-wrap">
                <div class="sy-map-ink-bg"></div>
                <div class="sy-map-grid-frame"></div>

                ${BAIXIAOGE_ATLAS.map(reg => {
                    const pos = regCoords[reg.id] || reg.mapPos;
                    return `
                        <button type="button" class="sy-map-node" data-reg="${reg.id}" style="left:${pos.x}%;top:${pos.y}%;">
                            <span class="sy-map-seal">${reg.seal}</span>
                            <span class="sy-map-node-name">${escapeHtml(reg.name)}</span>
                        </button>
                    `;
                }).join('')}
            </div>

            <div class="sy-map-lore-bar" id="sy-map-lore-bar">
                <div class="sy-map-lore-head">
                    <span class="sy-map-lore-title" id="sy-map-lore-title">${escapeHtml(defaultReg.subtitle)}</span>
                </div>
                <div class="sy-map-lore-desc" id="sy-map-lore-desc">${escapeHtml(defaultReg.desc)}</div>
            </div>
        `;

        const loreTitle = bodyEl.querySelector('#sy-map-lore-title');
        const loreDesc = bodyEl.querySelector('#sy-map-lore-desc');

        bodyEl.querySelectorAll('.sy-map-node').forEach(btn => {
            const reg = BAIXIAOGE_ATLAS.find(r => r.id === btn.dataset.reg);
            btn.addEventListener('mouseenter', () => {
                if (!reg) return;
                if (loreTitle) loreTitle.textContent = reg.subtitle;
                if (loreDesc) loreDesc.textContent = reg.desc;
            });
            btn.addEventListener('click', () => {
                state.regionId = btn.dataset.reg;
                state.view = 'region';
                render();
            });
        });
    }

    function renderRegion() {
        const reg = getRegion();
        if (!reg) { state.view = 'map'; render(); return; }

        bodyEl.innerHTML = `
            <div class="sy-bx-banner-card">
                <div class="sy-bx-banner-seal">${reg.seal}</div>
                <div>
                    <div class="sy-bx-banner-title">${escapeHtml(reg.name)} <small>${escapeHtml(reg.subtitle)}</small></div>
                    <div class="sy-bx-verbatim-inline">${escapeHtml(reg.desc)}</div>
                </div>
            </div>

            <div class="sy-bx-grid">
                ${reg.locations.map(loc => `
                    <article class="sy-bx-card" data-loc="${loc.id}">
                        <div class="sy-bx-card-head">
                            <span class="sy-bx-card-title">${escapeHtml(loc.name)}</span>
                        </div>
                        ${loc.tag ? `<div class="sy-bx-tags"><span class="sy-bx-tag">${escapeHtml(loc.tag)}</span></div>` : ''}
                        <div class="sy-bx-card-desc">${escapeHtml(previewText(loc.desc))}</div>
                    </article>
                `).join('')}
            </div>
        `;

        bodyEl.querySelectorAll('[data-loc]').forEach(el => {
            el.addEventListener('click', () => {
                state.locationId = el.dataset.loc;
                state.view = 'location';
                render();
            });
        });
    }

    function renderLocation() {
        const reg = getRegion();
        const loc = getLocation();
        if (!reg || !loc) { state.view = 'region'; render(); return; }

        const subs = loc.sublocations || [];
        const chars = loc.characters || [];

        bodyEl.innerHTML = `
            <div class="sy-bx-banner-card">
                <div class="sy-bx-banner-seal">地</div>
                <div>
                    <div class="sy-bx-banner-title">${escapeHtml(loc.name)} ${loc.tag ? `<small>${escapeHtml(loc.tag)}</small>` : ''}</div>
                    <div class="sy-bx-verbatim-inline">${escapeHtml(loc.desc)}</div>
                </div>
            </div>

            ${subs.length ? `
                <div class="sy-bx-grid">
                    ${subs.map(s => `
                        <article class="sy-bx-card" data-sub="${s.id}">
                            <div class="sy-bx-card-head">
                                <span class="sy-bx-card-title">${escapeHtml(s.name)}</span>
                            </div>
                            ${s.tag ? `<div class="sy-bx-tags"><span class="sy-bx-tag">${escapeHtml(s.tag)}</span></div>` : ''}
                            <div class="sy-bx-card-desc">${escapeHtml(previewText(s.desc))}</div>
                        </article>
                    `).join('')}
                </div>
            ` : ''}

            ${chars.length ? `
                <div class="sy-bx-section-title">人物</div>
                <div class="sy-bx-grid">
                    ${chars.map((c, i) => `
                        <article class="sy-bx-card" data-char-idx="${i}">
                            <div class="sy-bx-card-head">
                                <span class="sy-bx-card-title">${escapeHtml(c.name)}</span>
                            </div>
                            ${c.title ? `<div class="sy-bx-tags"><span class="sy-bx-tag">${escapeHtml(c.title)}</span></div>` : ''}
                            <div class="sy-bx-card-desc">${escapeHtml(previewText(c.desc))}</div>
                        </article>
                    `).join('')}
                </div>
            ` : ''}
        `;

        bodyEl.querySelectorAll('[data-sub]').forEach(el => {
            el.addEventListener('click', () => {
                state.sublocationId = el.dataset.sub;
                state.view = 'sublocation';
                render();
            });
        });

        bodyEl.querySelectorAll('[data-char-idx]').forEach(el => {
            el.addEventListener('click', () => {
                const c = chars[Number(el.dataset.charIdx)];
                if (c) {
                    state.activeItem = c;
                    state.view = 'detail';
                    render();
                }
            });
        });
    }

    function renderSublocation() {
        const loc = getLocation();
        const sub = getSublocation();
        if (!loc || !sub) { state.view = 'location'; render(); return; }

        const chars = sub.characters || [];
        bodyEl.innerHTML = `
            <div class="sy-bx-banner-card">
                <div class="sy-bx-banner-seal">坊</div>
                <div>
                    <div class="sy-bx-banner-title">${escapeHtml(sub.name)} ${sub.tag ? `<small>${escapeHtml(sub.tag)}</small>` : ''}</div>
                    <div class="sy-bx-verbatim-inline">${escapeHtml(sub.desc)}</div>
                </div>
            </div>

            ${chars.length ? `
                <div class="sy-bx-grid">
                    ${chars.map((c, i) => `
                        <article class="sy-bx-card" data-sub-char="${i}">
                            <div class="sy-bx-card-head">
                                <span class="sy-bx-card-title">${escapeHtml(c.name)}</span>
                            </div>
                            ${c.title ? `<div class="sy-bx-tags"><span class="sy-bx-tag">${escapeHtml(c.title)}</span></div>` : ''}
                            <div class="sy-bx-card-desc">${escapeHtml(previewText(c.desc))}</div>
                        </article>
                    `).join('')}
                </div>
            ` : ''}
        `;

        bodyEl.querySelectorAll('[data-sub-char]').forEach(el => {
            el.addEventListener('click', () => {
                const c = chars[Number(el.dataset.subChar)];
                if (c) {
                    state.activeItem = c;
                    state.view = 'detail';
                    render();
                }
            });
        });
    }

    function renderDetail() {
        const item = state.activeItem;
        if (!item) { state.view = 'map'; render(); return; }

        bodyEl.innerHTML = `
            <div class="sy-bx-detail">
                <div class="sy-bx-detail-top">
                    <button type="button" class="sy-bx-back">← 返回</button>
                </div>
                <h3 class="sy-bx-detail-title">${escapeHtml(item.name)}</h3>
                ${item.title ? `<div class="sy-bx-tags"><span class="sy-bx-tag">${escapeHtml(item.title)}</span></div>` : ''}
                <pre class="sy-bx-detail-verbatim">${escapeHtml(item.desc || '')}</pre>
            </div>
        `;
        bodyEl.querySelector('.sy-bx-back').addEventListener('click', () => {
            state.activeItem = null;
            if (state.sublocationId) state.view = 'sublocation';
            else if (state.locationId) state.view = 'location';
            else if (state.regionId) state.view = 'region';
            else state.view = 'map';
            render();
        });
    }

    function renderSearch(query) {
        const q = query.trim().toLowerCase();
        const hits = [];

        BAIXIAOGE_ATLAS.forEach(reg => {
            reg.locations.forEach(loc => {
                if (`${loc.name} ${loc.tag || ''} ${loc.desc}`.toLowerCase().includes(q)) {
                    hits.push({
                        type: '地点/势力',
                        path: reg.name,
                        name: loc.name,
                        desc: loc.desc,
                        open: () => {
                            state.regionId = reg.id;
                            state.locationId = loc.id;
                            state.sublocationId = null;
                            state.activeItem = null;
                            state.view = 'location';
                            state.search = '';
                            searchInput.value = '';
                            render();
                        },
                    });
                }
                (loc.characters || []).forEach(c => {
                    if (`${c.name} ${c.title || ''} ${c.desc}`.toLowerCase().includes(q)) {
                        hits.push({
                            type: '人物',
                            path: `${reg.name} › ${loc.name}`,
                            name: c.name,
                            desc: c.desc,
                            open: () => {
                                state.regionId = reg.id;
                                state.locationId = loc.id;
                                state.sublocationId = null;
                                state.activeItem = c;
                                state.view = 'detail';
                                state.search = '';
                                searchInput.value = '';
                                render();
                            },
                        });
                    }
                });
                (loc.sublocations || []).forEach(sub => {
                    if (`${sub.name} ${sub.tag || ''} ${sub.desc}`.toLowerCase().includes(q)) {
                        hits.push({
                            type: '二级地点',
                            path: `${reg.name} › ${loc.name}`,
                            name: sub.name,
                            desc: sub.desc,
                            open: () => {
                                state.regionId = reg.id;
                                state.locationId = loc.id;
                                state.sublocationId = sub.id;
                                state.activeItem = null;
                                state.view = 'sublocation';
                                state.search = '';
                                searchInput.value = '';
                                render();
                            },
                        });
                    }
                    (sub.characters || []).forEach(c => {
                        if (`${c.name} ${c.title || ''} ${c.desc}`.toLowerCase().includes(q)) {
                            hits.push({
                                type: '人物',
                                path: `${reg.name} › ${loc.name} › ${sub.name}`,
                                name: c.name,
                                desc: c.desc,
                                open: () => {
                                    state.regionId = reg.id;
                                    state.locationId = loc.id;
                                    state.sublocationId = sub.id;
                                    state.activeItem = c;
                                    state.view = 'detail';
                                    state.search = '';
                                    searchInput.value = '';
                                    render();
                                },
                            });
                        }
                    });
                });
            });
        });

        if (hits.length === 0) {
            bodyEl.innerHTML = `<div class="sy-bx-empty">百晓阁卷中未觅得与「${escapeHtml(query)}」相关的记载。</div>`;
            return;
        }

        bodyEl.innerHTML = `
            <div class="sy-bx-grid">
                ${hits.map((h, i) => `
                    <article class="sy-bx-card" data-hit="${i}">
                        <div class="sy-bx-card-head">
                            <span class="sy-bx-card-title">${escapeHtml(h.name)}</span>
                        </div>
                        <div class="sy-bx-tags"><span class="sy-bx-tag">${escapeHtml(h.path)}</span></div>
                        <div class="sy-bx-card-desc">${escapeHtml(previewText(h.desc))}</div>
                    </article>
                `).join('')}
            </div>
        `;

        bodyEl.querySelectorAll('[data-hit]').forEach(el => {
            el.addEventListener('click', () => hits[Number(el.dataset.hit)]?.open());
        });
    }

    function renderOpenings() {
        const items = OPENINGS.filter(o => {
            if (state.openingCat === 'wi') return Boolean(o.wiNote);
            if (state.openingCat !== 'all') return o.cat === state.openingCat;
            return true;
        });

        bodyEl.innerHTML = `
            <div class="sy-bx-subfilters">
                <button type="button" class="sy-filter-btn ${state.openingCat === 'all' ? 'active' : ''}" data-cat="all">全部十九线</button>
                <button type="button" class="sy-filter-btn ${state.openingCat === 'drama' ? 'active' : ''}" data-cat="drama">正剧 / 江湖</button>
                <button type="button" class="sy-filter-btn ${state.openingCat === 'fun' ? 'active' : ''}" data-cat="fun">乐子 / 第四天灾</button>
                <button type="button" class="sy-filter-btn ${state.openingCat === 'native' ? 'active' : ''}" data-cat="native">土著专属</button>
                <button type="button" class="sy-filter-btn ${state.openingCat === 'wi' ? 'active' : ''}" data-cat="wi">自动联动世界书</button>
            </div>
            <div class="sy-bx-grid">
                ${items.map(o => `
                    <div class="sy-bx-card sy-op-item" data-idx="${o.idx}">
                        <div class="sy-op-top">
                            <span>卷 ${String(o.idx).padStart(2, '0')}</span>
                            ${o.wiNote ? `<span class="sy-op-warn">${o.wiNote}</span>` : ''}
                        </div>
                        <div class="sy-bx-card-title">${escapeHtml(o.name)}</div>
                        <div class="sy-bx-card-desc">${escapeHtml(o.desc)}</div>
                    </div>
                `).join('')}
            </div>
        `;

        bodyEl.querySelectorAll('.sy-filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                state.openingCat = btn.dataset.cat;
                renderOpenings();
            });
        });

        bodyEl.querySelectorAll('.sy-op-item').forEach(el => {
            el.addEventListener('click', async () => {
                const idx = Number(el.dataset.idx);
                const item = OPENINGS.find(x => x.idx === idx);
                if (!item) return;

                const firstMsg = context?.chat?.[0];
                if (!firstMsg || !Array.isArray(firstMsg.swipes) || firstMsg.swipes.length <= idx) {
                    if (window.toastr) window.toastr.warning(`未找到第 ${idx} 条开场白，请确认当前在《碎影江湖》开局楼层。`);
                    return;
                }

                const wiSynced = await syncWorldInfoForOpening(context, item);
                firstMsg.swipe_id = idx;
                firstMsg.mes = firstMsg.swipes[idx];

                if (typeof context.saveChat === 'function') await context.saveChat();
                if (typeof context.reloadCurrentChat === 'function') await context.reloadCurrentChat();

                if (window.toastr) {
                    const tip = wiSynced ? '（已自动同步对应世界书条目）' : '';
                    window.toastr.success(`已启程：${String(idx).padStart(2, '0')}「${item.name}」${tip}`);
                }
                closeScroll();
            });
        });
    }

    function render() {
        renderBreadcrumb();
        bodyEl.scrollTop = 0;

        if (state.search.trim()) { renderSearch(state.search); return; }
        if (state.view === 'openings') { renderOpenings(); return; }
        if (state.view === 'region') { renderRegion(); return; }
        if (state.view === 'location') { renderLocation(); return; }
        if (state.view === 'sublocation') { renderSublocation(); return; }
        if (state.view === 'detail') { renderDetail(); return; }
        renderMap();
    }

    openingsBtn.addEventListener('click', () => {
        state.search = '';
        if (searchInput) searchInput.value = '';
        state.view = state.view === 'openings' ? 'map' : 'openings';
        render();
    });

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            state.search = searchInput.value;
            render();
        });
    }

    render();
}

export const openBaixiaosheng = openBaixiaoge;
export const openOpeningHall = openBaixiaoge;
