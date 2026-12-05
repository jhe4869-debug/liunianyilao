/**
 * 碎影江湖 · SillyTavern 画卷主题与沉浸插件主入口
 * 架构参考：SillyTavern-MoonlitEchoesTheme (GitHub 一键安装与自动更新)
 * 逻辑：全部角色卡与主页面全局古风画卷美化；仅进入《碎影江湖》时显示「百晓阁」天下舆图书卷
 */

import { WeatherEngine, detectWeatherFromText, WEATHER_LABELS } from './src/weather.js';
import { openBaixiaoge } from './src/hall.js';
import { initDynamicAssets, ensureCalligraphyAsset, detachDynamicAssets } from './src/assets.js';

const MODULE_NAME = 'suiying_jianghu_theme';
const CONFIG_VERSION = 4;
const SKINS = ['night', 'ivory', 'jade'];
const SKIN_LABELS = { night: '墨刃残梅', ivory: '素宣刃影', jade: '青玉烟雨' };
const SKIN_SEALS = { night: '杀', ivory: '侠', jade: '隐' };
const CALLIGRAPHIES = ['shaonian', 'pianai', 'aihen-red', 'aihen-ink', 'suiying'];
const WEATHER_ORDER = ['auto', 'rain', 'snow', 'sand', 'leaves', 'petals', 'mist', 'off'];
const PLUGIN_BASE_URL = new URL('./', import.meta.url).href;

const DEFAULT_SETTINGS = {
    configVersion: CONFIG_VERSION,
    enabled: true,
    onlyForSuiying: false,
    overrideNativeCss: true,
    customBgEnabled: true,
    skin: 'night',
    calligraphy: 'shaonian',
    textAlign: 'justify',
    weatherMode: 'auto',
    weatherDensity: 1,
    hallEnabled: true,
};

const weatherEngine = new WeatherEngine();

let settings = { ...DEFAULT_SETTINGS };
let floatBarEl = null;

function getContext() {
    if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
        return SillyTavern.getContext();
    }
    return null;
}

function loadSettings() {
    const context = getContext();
    if (!context?.extensionSettings) return;
    if (!context.extensionSettings[MODULE_NAME]) {
        context.extensionSettings[MODULE_NAME] = { ...DEFAULT_SETTINGS };
    }
    const saved = context.extensionSettings[MODULE_NAME];
    settings = Object.assign({}, DEFAULT_SETTINGS, saved);

    if (!saved.configVersion || saved.configVersion < CONFIG_VERSION) {
        settings.onlyForSuiying = false;
        if (!saved.configVersion || saved.configVersion < 3) {
            settings.calligraphy = 'shaonian';
        }
        settings.configVersion = CONFIG_VERSION;
        context.extensionSettings[MODULE_NAME] = settings;
        if (typeof context.saveSettingsDebounced === 'function') {
            context.saveSettingsDebounced();
        }
    } else {
        context.extensionSettings[MODULE_NAME] = settings;
    }
}

function saveSettings() {
    const context = getContext();
    if (!context?.extensionSettings) return;
    context.extensionSettings[MODULE_NAME] = settings;
    if (typeof context.saveSettingsDebounced === 'function') {
        context.saveSettingsDebounced();
    }
}

function isSuiyingCharacter() {
    const context = getContext();
    if (!context) return false;
    const charObj = context.characters?.[context.characterId];
    const charName = charObj?.name || context.name2 || '';
    const worldName = charObj?.data?.extensions?.world || '';
    return charName.includes('碎影江湖') || worldName.includes('碎影江湖');
}

function isHomePage() {
    const context = getContext();
    const hasWelcome = Boolean(document.querySelector('#chat .welcomePanel, #chat .recentChats'));
    const noActiveChar = !context || (context.characterId === undefined && !context.groupId);
    return hasWelcome || noActiveChar;
}

function isTauriTavern() {
    return Boolean(typeof window !== 'undefined' && window.__TAURITAVERN__);
}

function getEnvMode() {
    if (isTauriTavern()) return 'tt';
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        if (window.matchMedia('(hover: none), (pointer: coarse), (max-width: 768px)').matches) {
            return 'mobile';
        }
    }
    return 'pc';
}

function syncEnvClasses(active) {
    const env = active ? getEnvMode() : '';
    document.body.classList.toggle('suiying-env-pc', env === 'pc');
    document.body.classList.toggle('suiying-env-mobile', env === 'mobile');
    document.body.classList.toggle('suiying-env-tt', env === 'tt');
    document.body.classList.toggle('suiying-is-tt', env === 'tt');
}

function shouldActivate() {
    if (!settings.enabled) return false;
    if (!settings.onlyForSuiying) return true;
    return isSuiyingCharacter();
}

let isolationObserversBound = false;
let acuCompatBound = false;
let acuBodyObs = null;
let acuAttrObs = null;
let acuShellObs = null;
let acuObservedRoot = null;
let acuObservedShell = null;

const FONT_IMPORT_ALLOW_RE = /font|zeoseven|chinese-fonts|woff|ttf|otf|kinghwa|huiwen|lxgw|noto|serif|song|mincho/i;

function extractFontRulesFromCss(cssText) {
    if (!cssText) return '';
    const parts = [];
    const importMatches = cssText.match(/@import\s+(?:url\([^)]*\)|['"][^'"]*['"])[^;]*;/gi) || [];
    for (const rule of importMatches) {
        if (FONT_IMPORT_ALLOW_RE.test(rule)) parts.push(rule);
    }
    const fontFaceMatches = cssText.match(/@font-face\s*\{[\s\S]*?\}/gi) || [];
    for (const block of fontFaceMatches) {
        parts.push(block);
    }
    return parts.join('\n');
}

function syncPreservedCustomFonts(suppress, customStyle) {
    const preservedId = 'suiying-preserved-fonts';
    const existing = document.getElementById(preservedId);
    if (!suppress || !customStyle) {
        if (existing) existing.remove();
        return;
    }
    const extracted = extractFontRulesFromCss(customStyle.textContent || '');
    if (!extracted) {
        if (existing) existing.remove();
        return;
    }
    if (existing) {
        if (existing.textContent !== extracted) existing.textContent = extracted;
    } else if (document.head) {
        const styleEl = document.createElement('style');
        styleEl.id = preservedId;
        styleEl.textContent = extracted;
        document.head.appendChild(styleEl);
    }
}

function syncNativeCssOverride(active) {
    const shouldSuppress = Boolean(active && settings.overrideNativeCss);
    const customStyle = document.getElementById('custom-style');
    syncPreservedCustomFonts(shouldSuppress, customStyle);
    if (customStyle && customStyle.disabled !== shouldSuppress) {
        customStyle.disabled = shouldSuppress;
    }
}

function ensureThemeIsolationObservers() {
    if (isolationObserversBound) return;
    isolationObserversBound = true;

    // 仅盯住 #custom-style 的 disabled 属性，绝不篡改 <html> 内联主题变量，确保停用后原浅色美化无损恢复
    const bindCustomStyleWatch = () => {
        const customStyle = document.getElementById('custom-style');
        if (!customStyle || customStyle._syDisabledObs) return Boolean(customStyle);
        const csObs = new MutationObserver(() => {
            if (shouldActivate() && settings.overrideNativeCss && !customStyle.disabled) {
                customStyle.disabled = true;
            }
        });
        csObs.observe(customStyle, { attributes: true, attributeFilter: ['disabled'] });
        customStyle._syDisabledObs = csObs;
        return true;
    };
    if (!bindCustomStyleWatch() && document.head) {
        const headObs = new MutationObserver(() => {
            if (bindCustomStyleWatch()) {
                headObs.disconnect();
                syncNativeCssOverride(shouldActivate());
            }
        });
        headObs.observe(document.head, { childList: true });
    }
}

// 通用第三方全屏/高 z-index 插件弹窗避让白名单（后续适配新插件只需在此追加）
const THIRD_PARTY_MODAL_SELECTORS = [
    { root: '#acu-app-v2', panel: '.acu-v2-app__shell' }, // 龙血玄黄数据库 V2
    { root: '.acu-window' },                               // 龙血玄黄数据库旧版窗口
    { root: '#tavern_helper_modal' },                      // 酒馆助手全屏弹窗
    { root: '.memory-table-modal' },                       // 记忆表格全屏弹窗
];

function isThirdPartyModalOpen() {
    for (const entry of THIRD_PARTY_MODAL_SELECTORS) {
        const rootEl = document.querySelector(entry.root);
        if (!rootEl || rootEl.style.display === 'none') continue;
        const target = entry.panel ? rootEl.querySelector(entry.panel) : rootEl;
        if (!target || target.style.display === 'none') continue;
        const cs = window.getComputedStyle(target);
        if (cs.display !== 'none' && cs.visibility !== 'hidden') {
            return true;
        }
    }
    return false;
}

function bindAcuElementObservers() {
    const acuRoot = document.getElementById('acu-app-v2');
    if (acuRoot !== acuObservedRoot) {
        if (acuAttrObs) { try { acuAttrObs.disconnect(); } catch (_) {} acuAttrObs = null; }
        acuObservedRoot = acuRoot;
        if (acuRoot) {
            acuAttrObs = new MutationObserver(() => {
                bindAcuElementObservers();
                syncAcuCompatState();
            });
            acuAttrObs.observe(acuRoot, { attributes: true, attributeFilter: ['style', 'class'], childList: true });
        }
    }
    const shell = acuRoot?.querySelector('.acu-v2-app__shell') || null;
    if (shell !== acuObservedShell) {
        if (acuShellObs) { try { acuShellObs.disconnect(); } catch (_) {} acuShellObs = null; }
        acuObservedShell = shell;
        if (shell) {
            acuShellObs = new MutationObserver(() => syncAcuCompatState());
            acuShellObs.observe(shell, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    }
}

function syncAcuCompatState() {
    const active = shouldActivate();
    const open = Boolean(active && isThirdPartyModalOpen());
    const wasOpen = document.body.classList.contains('suiying-third-party-modal-open');
    document.body.classList.toggle('suiying-third-party-modal-open', open);
    document.body.classList.toggle('suiying-acu-open', open);
    if (open && !wasOpen) {
        weatherEngine.stop();
    } else if (!open && wasOpen && active) {
        refreshWeather();
    }
}

function ensureAcuCompatObserver() {
    if (acuCompatBound || !document.body) return;
    acuCompatBound = true;
    bindAcuElementObservers();
    syncAcuCompatState();
    acuBodyObs = new MutationObserver(() => {
        bindAcuElementObservers();
        syncAcuCompatState();
    });
    acuBodyObs.observe(document.body, { childList: true });
}

function syncInputPlaceholder(active) {
    const ta = document.getElementById('send_textarea');
    if (!ta) return;
    if (active) {
        const cur = ta.getAttribute('placeholder') || '';
        if (ta.dataset.syOrigPlaceholder === undefined && cur !== '天地风尘三尺剑') {
            ta.dataset.syOrigPlaceholder = cur;
        }
        if (cur !== '天地风尘三尺剑') {
            ta.setAttribute('placeholder', '天地风尘三尺剑');
        }
        // 防止酒馆中文语言包在启动后把占位符覆写回默认提示语
        if (!ta._syPlaceholderObs) {
            const obs = new MutationObserver(() => {
                if (shouldActivate() && ta.getAttribute('placeholder') !== '天地风尘三尺剑') {
                    ta.setAttribute('placeholder', '天地风尘三尺剑');
                }
            });
            obs.observe(ta, { attributes: true, attributeFilter: ['placeholder'] });
            ta._syPlaceholderObs = obs;
        }
    } else {
        if (ta._syPlaceholderObs) {
            try { ta._syPlaceholderObs.disconnect(); } catch (_) {}
            delete ta._syPlaceholderObs;
        }
        if (ta.dataset.syOrigPlaceholder !== undefined) {
            ta.setAttribute('placeholder', ta.dataset.syOrigPlaceholder);
        }
    }
}


/**
 * 全三套皮肤统一协调抽屉内第三方插件硬编码的白底胶囊、渐变条与杂色块
 */
function syncNightDrawerInlineFix(forceRescan = false) {
    if (!shouldActivate()) return;
    const skin = settings.skin || 'night';
    const isNight = skin === 'night';
    const panels = Array.from(document.querySelectorAll(
        '.drawer-content.openDrawer, dialog.popup[open], .popup'
    )).filter(p => window.getComputedStyle(p).display !== 'none');
    if (panels.length === 0) return;

    const candidates = [];
    panels.forEach(panel => {
        panel.querySelectorAll('div, li, header, section, summary, details').forEach(el => {
            if (!forceRescan && el.dataset.syCheckedSkin === skin) return;
            if (
                el.classList.contains('bg_example') ||
                el.classList.contains('avatar') ||
                el.classList.contains('world_entry') ||
                el.classList.contains('character_select') ||
                el.classList.contains('list-group-item') ||
                el.tagName === 'IMG' ||
                /color|swatch/i.test(el.className || '')
            ) {
                el.dataset.syCheckedSkin = skin;
                return;
            }
            candidates.push(el);
        });
    });
    if (candidates.length === 0) return;

    const processChunk = (startIdx) => {
        if (!shouldActivate() || (settings.skin || 'night') !== skin) return;
        const endIdx = Math.min(startIdx + 120, candidates.length);
        for (let i = startIdx; i < endIdx; i++) {
            const el = candidates[i];
            if (!el.isConnected) continue;
            el.dataset.syCheckedSkin = skin;
            if (el.closest('.completion_prompt_manager_prompt') && !el.classList.contains('completion_prompt_manager_prompt')) {
                if (el.style.background || el.style.backgroundColor) {
                    el.style.setProperty('background', 'transparent', 'important');
                    el.style.setProperty('background-color', 'transparent', 'important');
                }
                continue;
            }
            const cs = window.getComputedStyle(el);
            const bgImg = cs.backgroundImage || '';
            const bg = cs.backgroundColor || '';
            const hasGradient = bgImg.includes('gradient');
            const m = bg.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/i);
            const lum = m ? (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) : 0;
            const alpha = m ? (m[4] !== undefined ? Number(m[4]) : 1) : 0;

            const isAlienWhitePill = alpha > 0.45 && (isNight ? lum > 150 : lum > 244);
            if (isAlienWhitePill || hasGradient) {
                el.dataset.syStrippedBg = '1';
                el.style.setProperty('background', 'var(--sy-drawer-card)', 'important');
                el.style.setProperty('background-color', 'var(--sy-drawer-card)', 'important');
                el.style.setProperty('background-image', 'none', 'important');
                el.style.setProperty('border-radius', '0px', 'important');
                el.style.setProperty('border-color', 'var(--sy-frame-line)', 'important');
                el.style.setProperty('box-shadow', 'none', 'important');
            }
        }
        if (endIdx < candidates.length) {
            requestAnimationFrame(() => processChunk(endIdx));
        }
    };
    processChunk(0);
}

function restoreDrawerInlineFix() {
    document.querySelectorAll('[data-sy-stripped-bg="1"]').forEach(el => {
        el.style.removeProperty('background');
        el.style.removeProperty('background-color');
        el.style.removeProperty('background-image');
        el.style.removeProperty('border-radius');
        el.style.removeProperty('border-color');
        el.style.removeProperty('box-shadow');
        delete el.dataset.syStrippedBg;
    });
    document.querySelectorAll('[data-sy-checked-skin]').forEach(el => {
        delete el.dataset.syCheckedSkin;
    });
}

/**
 * 主页面策马交互舞台（初始只呈现 17 号纵马图，点击后启动策马动效并展开最近游玩）
 */
function syncHomeStage(active) {
    const chatEl = document.getElementById('chat');
    const onHome = Boolean(active && isHomePage());
    document.body.classList.toggle('suiying-is-home', onHome);

    let stage = document.getElementById('suiying-home-stage');
    if (!onHome || !chatEl) {
        if (stage) stage.remove();
        document.body.classList.remove('suiying-home-revealed');
        return;
    }

    if (!stage) {
        stage = document.createElement('div');
        stage.id = 'suiying-home-stage';
        stage.innerHTML = `
            <div class="sy-home-hero" role="button" tabindex="0">
                <div class="sy-home-hero-bg"></div>
                <div class="sy-home-hero-mist"></div>
            </div>
        `;

        const hero = stage.querySelector('.sy-home-hero');
        const toggleReveal = () => {
            const revealed = !document.body.classList.contains('suiying-home-revealed');
            document.body.classList.toggle('suiying-home-revealed', revealed);
            stage.classList.toggle('is-riding', revealed);
        };

        hero.addEventListener('click', toggleReveal);
        hero.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleReveal();
            }
        });

        chatEl.insertBefore(stage, chatEl.firstChild);
    }
}

const SEAL_TO_SKIN = { '杀': 'night', '侠': 'ivory', '隐': 'jade' };

const IFRAME_PALETTES = {
    night: {
        paper: '#161517',
        sub: '#1e1c1f',
        headerBg: '#271c1e',
        headerText: '#efe7dd',
        ink: '#ddd5cb',
        inkSub: '#a69c93',
        border: '#3b312f',
        accent: '#a8363a',
        accentSoft: 'rgba(168, 54, 58, 0.22)',
    },
    ivory: {
        paper: '#f4f2ec',
        sub: '#ebe6dc',
        headerBg: '#ddd4c4',
        headerText: '#221d1b',
        ink: '#221d1b',
        inkSub: '#655b55',
        border: '#cfc6b8',
        accent: '#8c2b2d',
        accentSoft: 'rgba(140, 43, 45, 0.12)',
    },
    jade: {
        paper: '#e6ece7',
        sub: '#dce5de',
        headerBg: '#56705d',
        headerText: '#f3f7f4',
        ink: '#232b25',
        inkSub: '#536458',
        border: '#b8cbbd',
        accent: '#4c6f59',
        accentSoft: 'rgba(76, 111, 89, 0.14)',
    },
};

function parseRgba(colorStr) {
    if (!colorStr) return null;
    const m = colorStr.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
    const a = m[4] !== undefined ? Number(m[4]) : 1;
    if (a < 0.25) return null;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    return { r, g, b, a, lum, sat };
}

function classifyIframeElements(doc) {
    const win = doc.defaultView || window;
    const selector = 'body, div, header, section, main, article, footer, nav, button, table, thead, tbody, tr, td, th, details, summary, aside';
    doc.querySelectorAll(selector).forEach(el => {
        if (el.dataset.syRole) return;
        const cs = win.getComputedStyle(el);
        const bg = parseRgba(cs.backgroundColor);
        const hasGrad = (cs.backgroundImage || '').includes('gradient');
        if (!bg && !hasGrad) return;

        const rect = el.getBoundingClientRect();
        const txt = (el.textContent || '').trim();
        const cls = `${el.className || ''} ${el.id || ''}`.toLowerCase();
        const isTopHeader = rect.top < 56 && el.offsetHeight >= 24 && el.offsetHeight <= 104 && el.offsetWidth > 120;
        const looksLikeHeader = isTopHeader || /head|header|title-bar|banner|top-bar/.test(cls);
        const isBottomStrip = !looksLikeHeader && rect.top > 100 && el.offsetHeight > 0 && el.offsetHeight < 58 && el.offsetWidth > 140;

        if (el.tagName === 'BUTTON' || (txt.length === 1 && SEAL_TO_SKIN[txt])) {
            el.dataset.syRole = 'btn';
        } else if (looksLikeHeader && (hasGrad || (bg && bg.lum < 175))) {
            el.dataset.syRole = 'header';
        } else if (isBottomStrip) {
            el.dataset.syRole = 'strip';
        } else if (bg && bg.lum >= 145) {
            el.dataset.syRole = (el === doc.body || el.parentElement === doc.body) ? 'paper' : 'sub';
        } else if (bg && bg.lum < 145) {
            el.dataset.syRole = looksLikeHeader ? 'header' : 'paper';
        } else {
            el.dataset.syRole = 'paper';
        }
    });
}

function bindNativeSealSync(iframe, doc) {
    if (doc.documentElement.dataset.sySealHooked === '1') return;
    doc.documentElement.dataset.sySealHooked = '1';

    doc.addEventListener('click', (e) => {
        const btn = e.target?.closest?.('button, [role="button"], .theme-btn, .seal-btn, div, span');
        if (!btn) return;
        const beforeTxt = (btn.textContent || '').trim();
        if (!SEAL_TO_SKIN[beforeTxt]) return;

        // 原卡自带按钮只有「隐/杀」两态，这里强制按三套皮肤轮换：杀(墨刃残梅) -> 侠(素宣刃影) -> 隐(青玉烟雨)
        const idx = SKINS.indexOf(settings.skin);
        const nextSkin = SKINS[(idx + 1) % SKINS.length];
        setTimeout(() => { if (shouldActivate()) applySkin(nextSkin, true); }, 40);
        setTimeout(() => { if (iframe.isConnected && shouldActivate()) applyThemeToIframe(iframe, nextSkin); }, 220);
    }, true);
}

function paintRoleElement(el, role, p) {
    if (role === 'header') {
        el.style.setProperty('background', p.headerBg, 'important');
        el.style.setProperty('background-color', p.headerBg, 'important');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('color', p.headerText, 'important');
        el.style.setProperty('border-color', p.border, 'important');
    } else if (role === 'paper') {
        el.style.setProperty('background', p.paper, 'important');
        el.style.setProperty('background-color', p.paper, 'important');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('color', p.ink, 'important');
        el.style.setProperty('border-color', p.border, 'important');
    } else if (role === 'sub') {
        el.style.setProperty('background', p.sub, 'important');
        el.style.setProperty('background-color', p.sub, 'important');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('color', p.ink, 'important');
        el.style.setProperty('border-color', p.border, 'important');
    } else if (role === 'strip') {
        el.style.setProperty('background', 'transparent', 'important');
        el.style.setProperty('background-color', 'transparent', 'important');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('color', p.accent, 'important');
        el.style.setProperty('border-color', p.border, 'important');
    } else if (role === 'btn') {
        const inHeader = Boolean(el.closest('[data-sy-role="header"]'));
        el.style.setProperty('background', p.accentSoft, 'important');
        el.style.setProperty('color', inHeader ? p.headerText : p.ink, 'important');
        el.style.setProperty('border-color', inHeader ? p.headerText : p.border, 'important');
    }
}

function applyThemeToIframe(iframe, skin) {
    iframe.setAttribute('data-sy-skin', skin);
    iframe.classList.remove('sy-iframe-filter-sync');
    const p = IFRAME_PALETTES[skin] || IFRAME_PALETTES.night;
    try {
        const doc = iframe.contentDocument;
        if (!doc || !doc.head || !doc.body) return;

        classifyIframeElements(doc);
        bindNativeSealSync(iframe, doc);

        // 同步状态栏内「杀/侠/隐」印章字样
        doc.querySelectorAll('button, [role="button"], div, span').forEach(el => {
            if (el.children.length === 0) {
                const t = (el.textContent || '').trim();
                if (SEAL_TO_SKIN[t]) {
                    el.textContent = SKIN_SEALS[skin];
                }
            }
        });

        // 1. 按角色直接写内联 !important 压过原卡状态栏内部所有高权重选择器
        doc.querySelectorAll('[data-sy-role]').forEach(el => {
            paintRoleElement(el, el.dataset.syRole, p);
        });

        // 2. 二次兜底扫除：防止原卡切主题后残留任何绿色/亮白/粉红底色块
        const win = doc.defaultView || window;
        doc.querySelectorAll('*').forEach(el => {
            if (/^(SCRIPT|STYLE|META|LINK|TITLE|HEAD|IMG|SVG|PATH|CIRCLE|RECT|LINE|INPUT|AUDIO|VIDEO)$/i.test(el.tagName)) return;
            const cs = win.getComputedStyle(el);
            const bg = parseRgba(cs.backgroundColor);
            if (!bg) return;
            const isGreenish = bg.g > bg.r + 8 && bg.g >= bg.b + 4;
            const isPinkish = bg.r > bg.g + 16 && bg.b > bg.g + 6;
            const isWrongBrightInNight = skin === 'night' && bg.lum > 140;
            if ((skin !== 'jade' && isGreenish) || isPinkish || isWrongBrightInNight) {
                const rect = el.getBoundingClientRect();
                const isHdr = rect.top < 56 && el.offsetHeight >= 24 && el.offsetHeight <= 104 && bg.lum < 155;
                const isStrp = !isHdr && rect.top > 100 && el.offsetHeight > 0 && el.offsetHeight < 58 && el.offsetWidth > 140;
                const fallbackRole = isHdr ? 'header' : (isStrp ? 'strip' : 'paper');
                el.dataset.syRole = fallbackRole;
                paintRoleElement(el, fallbackRole, p);
            }
        });

        let styleTag = doc.getElementById('sy-iframe-skin-sync');
        if (!styleTag) {
            styleTag = doc.createElement('style');
            styleTag.id = 'sy-iframe-skin-sync';
            doc.head.appendChild(styleTag);
        }

        // 标记大尺寸 SVG 波形，使其与 Canvas 波形一起随三套皮肤变色（不影响小播放图标）
        doc.querySelectorAll('svg').forEach(svg => {
            if (svg.getBoundingClientRect().width > 120) {
                svg.dataset.syWave = '1';
            }
        });

        const waveFilter = skin === 'night'
            ? 'grayscale(1) sepia(1) hue-rotate(-48deg) saturate(2.1) brightness(0.58)'
            : skin === 'ivory'
                ? 'grayscale(1) sepia(0.85) hue-rotate(-36deg) saturate(1.25) brightness(0.95)'
                : 'none';
        const waveOpacity = skin === 'night' ? '0.72' : skin === 'ivory' ? '0.52' : '0.85';

        // 兜底文字、边框、滑块与音乐波形颜色，彻底告别绿底残留与绿色波动
        styleTag.textContent = `
            html, body {
                filter: none !important;
                color: ${p.ink} !important;
                transition: background-color 0.28s ease, color 0.28s ease !important;
            }
            [data-sy-role="header"] * {
                color: ${p.headerText} !important;
                border-color: ${p.headerText} !important;
            }
            [data-sy-role="paper"] *, [data-sy-role="sub"] * {
                border-color: ${p.border} !important;
            }
            [data-sy-role="paper"] p, [data-sy-role="paper"] span, [data-sy-role="paper"] div,
            [data-sy-role="sub"] p, [data-sy-role="sub"] span, [data-sy-role="sub"] div {
                color: ${p.ink} !important;
            }
            [data-sy-role="strip"], [data-sy-role="strip"] * {
                background: transparent !important;
                background-image: none !important;
                color: ${p.accent} !important;
            }
            [data-sy-role="header"] p, [data-sy-role="header"] span, [data-sy-role="header"] div, [data-sy-role="header"] button {
                color: ${p.headerText} !important;
            }
            input[type="range"] {
                accent-color: ${p.accent} !important;
            }
            canvas, svg[data-sy-wave="1"] {
                filter: ${waveFilter} !important;
                opacity: ${waveOpacity} !important;
                transition: filter 0.28s ease, opacity 0.28s ease !important;
            }
            svg {
                color: inherit !important;
            }
        `;

        // 轻量监听状态栏/播放器内部类切换（带断开保护与节流，防止挂件高频动画拖死 WebView）
        if (!iframe._syMutObs) {
            let paintTimer = null;
            const obs = new MutationObserver(() => {
                if (!iframe.isConnected) {
                    try { obs.disconnect(); } catch (_) {}
                    delete iframe._syMutObs;
                    return;
                }
                if (iframe._syPainting || paintTimer || !shouldActivate() || !isSuiyingCharacter()) return;
                paintTimer = setTimeout(() => {
                    paintTimer = null;
                    if (!iframe.isConnected || !shouldActivate() || !isSuiyingCharacter()) return;
                    iframe._syPainting = true;
                    try {
                        applyThemeToIframe(iframe, settings.skin || 'night');
                    } finally {
                        iframe._syPainting = false;
                    }
                }, 140);
            });
            obs.observe(doc.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
            iframe._syMutObs = obs;
        }
    } catch (_) {}
}

function hasNativeStatusSealInChat() {
    const iframes = document.querySelectorAll('#chat .mes .mes_text iframe');
    for (const iframe of iframes) {
        const srcdoc = iframe.getAttribute('srcdoc') || '';
        if (srcdoc.includes('statusWrapper') || srcdoc.includes('posterBox')) return true;
        try {
            const doc = iframe.contentDocument;
            if (!doc?.body) continue;
            const nodes = doc.querySelectorAll('button, [role="button"], div, span');
            for (const el of nodes) {
                if (el.children.length === 0 && SEAL_TO_SKIN[(el.textContent || '').trim()]) {
                    return true;
                }
            }
        } catch (_) {}
    }
    return false;
}

function syncEmbeddedCardThemes(rootEl = document) {
    // 仅在《碎影江湖》内对原卡自带状态栏与音乐播放器做三皮同步调色，绝不篡改其他角色卡自带的前端 iframe
    if (!isSuiyingCharacter()) return;
    const skin = settings.skin || 'night';
    const mesTexts = rootEl?.classList?.contains('mes')
        ? Array.from(rootEl.querySelectorAll('.mes_text'))
        : rootEl?.classList?.contains('mes_text')
            ? [rootEl]
            : Array.from((rootEl || document).querySelectorAll('#chat .mes .mes_text'));

    mesTexts.forEach(mesText => {
        mesText.querySelectorAll('iframe').forEach(iframe => {
            iframe._syPainting = true;
            try {
                applyThemeToIframe(iframe, skin);
            } finally {
                iframe._syPainting = false;
            }
            if (!iframe.dataset.syLoadBound) {
                iframe.dataset.syLoadBound = '1';
                iframe.addEventListener('load', () => {
                    if (!shouldActivate() || !isSuiyingCharacter()) return;
                    iframe._syPainting = true;
                    try {
                        applyThemeToIframe(iframe, settings.skin || 'night');
                    } finally {
                        iframe._syPainting = false;
                    }
                    updateFloatBarVisibility(true);
                });
            }
        });
    });
    updateFloatBarVisibility(shouldActivate());
}

function clearEmbeddedCardThemes() {
    document.querySelectorAll('#chat .mes .mes_text iframe').forEach(iframe => {
        iframe.classList.remove('sy-iframe-filter-sync');
        if (iframe._syMutObs) {
            try { iframe._syMutObs.disconnect(); } catch (_) {}
            delete iframe._syMutObs;
        }
        try {
            const doc = iframe.contentDocument;
            if (!doc) return;
            const styleTag = doc.getElementById('sy-iframe-skin-sync');
            if (styleTag) styleTag.remove();
            doc.querySelectorAll('[data-sy-role]').forEach(el => {
                el.style.removeProperty('background');
                el.style.removeProperty('background-color');
                el.style.removeProperty('background-image');
                el.style.removeProperty('color');
                el.style.removeProperty('border-color');
                delete el.dataset.syRole;
            });
            doc.querySelectorAll('[data-sy-wave]').forEach(el => delete el.dataset.syWave);
        } catch (_) {}
    });
}

function applySkin(skin, shouldSave = true) {
    settings.skin = SKINS.includes(skin) ? skin : 'night';
    document.documentElement.setAttribute('data-suiying-skin', settings.skin);
    weatherEngine.setSkin(settings.skin);
    syncEmbeddedCardThemes();
    syncNightDrawerInlineFix(true);

    const skinSelect = document.getElementById('suiying_skin');
    if (skinSelect) skinSelect.value = settings.skin;
    const skinSeal = document.getElementById('suiying-skin-seal');
    if (skinSeal) {
        skinSeal.textContent = SKIN_SEALS[settings.skin] || '杀';
        skinSeal.title = `切换皮肤（当前：${SKIN_LABELS[settings.skin]}）`;
    }

    if (shouldSave) saveSettings();
}

function applyCalligraphy(cal, shouldSave = true) {
    settings.calligraphy = CALLIGRAPHIES.includes(cal) ? cal : 'shaonian';
    document.documentElement.setAttribute('data-suiying-calligraphy', settings.calligraphy);
    ensureCalligraphyAsset(settings.calligraphy);
    if (shouldSave) saveSettings();
}

function applyTextAlign(align, shouldSave = true) {
    settings.textAlign = align === 'left' ? 'left' : 'justify';
    document.body.classList.toggle('suiying-align-left', shouldActivate() && settings.textAlign === 'left');
    const alignSel = document.getElementById('suiying_text_align');
    if (alignSel) alignSel.value = settings.textAlign;
    if (shouldSave) saveSettings();
}

function cycleSkin() {
    const idx = SKINS.indexOf(settings.skin);
    const next = SKINS[(idx + 1) % SKINS.length];
    applySkin(next, true);
    if (window.toastr) window.toastr.info(`已切换画卷皮肤：${SKIN_LABELS[next]}`);
}

function getLatestAiMessageText() {
    const context = getContext();
    const chat = context?.chat;
    if (!Array.isArray(chat) || chat.length === 0) return '';
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i] && !chat[i].is_user && chat[i].mes) return chat[i].mes;
    }
    return chat[chat.length - 1]?.mes || '';
}

function refreshWeather() {
    if (!shouldActivate() || document.body.classList.contains('suiying-acu-open')) {
        weatherEngine.stop();
        return;
    }
    weatherEngine.setSkin(settings.skin);
    weatherEngine.setDensity(settings.weatherDensity);

    let target = settings.weatherMode;
    if (target === 'auto') {
        target = detectWeatherFromText(getLatestAiMessageText());
    }
    weatherEngine.start(target);

    const wPill = document.getElementById('suiying-weather-pill');
    if (wPill) {
        const prefix = settings.weatherMode === 'auto' ? '感·' : '';
        wPill.textContent = `${prefix}${WEATHER_LABELS[target] || '墨雾'}`;
    }
}

function ensureFloatBar() {
    if (floatBarEl) return;
    const bar = document.createElement('div');
    bar.id = 'suiying-float-bar';

    const skinSeal = document.createElement('button');
    skinSeal.type = 'button';
    skinSeal.className = 'sy-float-seal';
    skinSeal.id = 'suiying-skin-seal';
    skinSeal.textContent = SKIN_SEALS[settings.skin] || '杀';
    skinSeal.title = `切换皮肤（当前：${SKIN_LABELS[settings.skin]}）`;
    skinSeal.addEventListener('click', () => cycleSkin());
    bar.appendChild(skinSeal);

    const weatherPill = document.createElement('div');
    weatherPill.className = 'sy-float-pill';
    weatherPill.id = 'suiying-weather-pill';
    weatherPill.textContent = '感·墨雾';
    weatherPill.addEventListener('click', () => {
        const idx = WEATHER_ORDER.indexOf(settings.weatherMode);
        settings.weatherMode = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
        saveSettings();
        refreshWeather();
    });
    bar.appendChild(weatherPill);

    const hallPill = document.createElement('div');
    hallPill.className = 'sy-mini-scroll-btn';
    hallPill.id = 'suiying-hall-pill';
    hallPill.innerHTML = '<span class="sy-closed-cap"></span><span class="sy-closed-body"><span class="sy-closed-tie"></span></span><span class="sy-closed-cap"></span>';
    hallPill.addEventListener('click', () => openBaixiaoge(getContext()));
    bar.appendChild(hallPill);

    document.body.appendChild(bar);
    floatBarEl = bar;
}

function updateFloatBarVisibility(active) {
    if (!floatBarEl) return;
    floatBarEl.style.display = active ? 'flex' : 'none';
    const onSuiying = isSuiyingCharacter();
    const showBaixiao = Boolean(active && settings.hallEnabled && onSuiying);
    const hallEl = document.getElementById('suiying-hall-pill');
    if (hallEl) hallEl.style.display = showBaixiao ? 'inline-flex' : 'none';

    // 切离《碎影江湖》或停用插件时，自动关闭尚未收起的百晓阁弹窗
    if (!showBaixiao) {
        const bxOverlay = document.getElementById('suiying-baixiao-overlay');
        if (bxOverlay) bxOverlay.remove();
    }

    // 方案 A（带兜底）：仅在《碎影江湖》且已渲染出原卡状态栏「杀/侠/隐」时隐藏右上角印章，其他卡与主页均可一键换肤
    const sealEl = document.getElementById('suiying-skin-seal');
    if (sealEl) {
        const hideSeal = Boolean(active && onSuiying && hasNativeStatusSealInChat());
        sealEl.style.display = hideSeal ? 'none' : 'grid';
    }
}

function processSingleMessage(mesEl, rawText) {
    if (!mesEl || !rawText) return;
    // 保留原卡原生播放器与状态栏，仅通过 syncEmbeddedCardThemes 做三套皮肤色彩适配
    syncEmbeddedCardThemes(mesEl);
}

function processAllMessages() {
    if (!shouldActivate()) return;
    const context = getContext();
    const chat = context?.chat;
    if (!Array.isArray(chat)) return;

    document.querySelectorAll('#chat .mes').forEach(mesEl => {
        const mesId = Number(mesEl.getAttribute('mesid'));
        if (Number.isNaN(mesId) || !chat[mesId]) return;
        processSingleMessage(mesEl, chat[mesId].mes);
    });
    syncEmbeddedCardThemes();
}

function syncExtensionState() {
    const active = shouldActivate();
    document.body.classList.toggle('suiying-active', active);
    document.body.classList.toggle('suiying-custom-bg', active && Boolean(settings.customBgEnabled));
    syncEnvClasses(active);
    syncNativeCssOverride(active);
    syncInputPlaceholder(active);

    if (active) {
        ensureThemeIsolationObservers();
        ensureAcuCompatObserver();
        initDynamicAssets(settings.calligraphy);
        ensureFloatBar();
        applySkin(settings.skin, false);
        applyCalligraphy(settings.calligraphy, false);
        applyTextAlign(settings.textAlign, false);
        updateFloatBarVisibility(true);
        syncAcuCompatState();
        refreshWeather();
        syncHomeStage(true);
        processAllMessages();
        syncNightDrawerInlineFix();
    } else {
        weatherEngine.unmount();
        detachDynamicAssets();
        document.documentElement.removeAttribute('data-suiying-skin');
        document.documentElement.removeAttribute('data-suiying-calligraphy');
        document.body.classList.remove('suiying-align-left', 'suiying-acu-open', 'suiying-third-party-modal-open');
        restoreDrawerInlineFix();
        clearEmbeddedCardThemes();
        syncHomeStage(false);
        updateFloatBarVisibility(false);
    }
}

async function mountSettingsPanel() {
    const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!container || document.querySelector('.suiying-settings-drawer')) return;

    try {
        const settingsUrl = new URL('./settings.html', import.meta.url).href;
        const html = await fetch(settingsUrl).then(r => r.text());
        container.insertAdjacentHTML('beforeend', html);

        const enabledEl = document.getElementById('suiying_enabled');
        if (enabledEl) {
            enabledEl.checked = Boolean(settings.enabled);
            enabledEl.addEventListener('change', () => {
                settings.enabled = enabledEl.checked;
                saveSettings();
                syncExtensionState();
            });
        }

        const skinSel = document.getElementById('suiying_skin');
        if (skinSel) {
            skinSel.value = settings.skin;
            skinSel.addEventListener('change', () => applySkin(skinSel.value, true));
        }

        const alignSel = document.getElementById('suiying_text_align');
        if (alignSel) {
            alignSel.value = settings.textAlign || 'justify';
            alignSel.addEventListener('change', () => applyTextAlign(alignSel.value, true));
        }

        const dRange = document.getElementById('suiying_weather_density');
        const dVal = document.getElementById('suiying_weather_density_val');
        const densityLabel = (v) => (v <= 0.5 ? '疏' : v >= 1.25 ? '密' : '中');
        if (dRange) {
            dRange.value = String(settings.weatherDensity);
            if (dVal) dVal.textContent = densityLabel(settings.weatherDensity);
            dRange.addEventListener('input', () => {
                settings.weatherDensity = Number(dRange.value);
                if (dVal) dVal.textContent = densityLabel(settings.weatherDensity);
                saveSettings();
                refreshWeather();
            });
        }
    } catch (err) {
        console.error('[碎影江湖插件] 加载设置面板失败：', err);
    }
}

function initExtension() {
    const context = getContext();
    if (!context) {
        setTimeout(initExtension, 400);
        return;
    }

    loadSettings();
    mountSettingsPanel();
    syncExtensionState();

    // 轻量化延迟补同步：仅补挂慢加载的首页节点、原卡 iframe 与抽屉状态，不再重复 4 次全量重刷
    const lightBootSync = () => {
        const active = shouldActivate();
        syncNativeCssOverride(active);
        syncInputPlaceholder(active);
        syncHomeStage(active);
        syncAcuCompatState();
        if (active) {
            if (isSuiyingCharacter()) syncEmbeddedCardThemes();
            syncNightDrawerInlineFix();
        }
    };
    setTimeout(lightBootSync, 700);
    setTimeout(lightBootSync, 2200);

    // 窗口尺寸或横竖屏变化时同步刷新 PC / 手机 / TT 三端标识
    if (!document.body.dataset.syEnvResizeBound) {
        document.body.dataset.syEnvResizeBound = '1';
        let envResizeTimer = null;
        window.addEventListener('resize', () => {
            clearTimeout(envResizeTimer);
            envResizeTimer = setTimeout(() => syncEnvClasses(shouldActivate()), 150);
        });
    }

    // 点击顶栏或抽屉内部标签/折叠项时同步清理杂色胶囊与渐变条
    if (!document.body.dataset.syDrawerSyncBound) {
        document.body.dataset.syDrawerSyncBound = '1';
        let drawerFixTimer = null;
        document.addEventListener('click', (e) => {
            if (!shouldActivate()) return;
            if (e.target.closest('#top-settings-holder, .drawer-content, .popup, dialog.popup, #rm_extensions_block')) {
                clearTimeout(drawerFixTimer);
                drawerFixTimer = setTimeout(() => syncNightDrawerInlineFix(), 220);
            }
        }, true);
    }

    // 监听 #chat 子节点变化：主页即时挂载策马画卷；仅在 TauriTavern 虚拟化滚动时节流同步新挂载消息的 iframe 配色
    const chatNode = document.getElementById('chat');
    if (chatNode && !chatNode.dataset.syHomeObs) {
        chatNode.dataset.syHomeObs = '1';
        let homeTimer = null;
        let ttRafPending = false;
        const ttPendingMes = new Set();
        const obs = new MutationObserver((mutations) => {
            if (shouldActivate() && isTauriTavern() && isSuiyingCharacter()) {
                for (const m of mutations) {
                    m.addedNodes.forEach(node => {
                        if (node.nodeType === 1 && node.classList?.contains('mes')) {
                            ttPendingMes.add(node);
                        }
                    });
                }
                if (ttPendingMes.size > 0 && !ttRafPending) {
                    ttRafPending = true;
                    requestAnimationFrame(() => {
                        ttRafPending = false;
                        if (!shouldActivate() || !isSuiyingCharacter()) {
                            ttPendingMes.clear();
                            return;
                        }
                        ttPendingMes.forEach(node => {
                            if (node.isConnected) syncEmbeddedCardThemes(node);
                        });
                        ttPendingMes.clear();
                    });
                }
            }
            if (homeTimer) return;
            homeTimer = setTimeout(() => {
                homeTimer = null;
                if (shouldActivate()) syncHomeStage(true);
            }, 220);
        });
        obs.observe(chatNode, { childList: true });
    }

    const { eventSource, event_types } = context;
    if (eventSource && event_types) {
        if (event_types.APP_READY) {
            eventSource.on(event_types.APP_READY, () => {
                loadSettings();
                syncExtensionState();
            });
        }
        if (event_types.CHAT_CHANGED) {
            let chatSyncTimer = null;
            let chatEmbedTimer = null;
            eventSource.on(event_types.CHAT_CHANGED, () => {
                clearTimeout(chatSyncTimer);
                clearTimeout(chatEmbedTimer);
                chatSyncTimer = setTimeout(() => syncExtensionState(), 180);
                chatEmbedTimer = setTimeout(() => {
                    if (shouldActivate() && isSuiyingCharacter()) syncEmbeddedCardThemes();
                }, 800);
            });
        }

        const onMessageUpdated = (mesId) => {
            if (!shouldActivate()) return;
            syncHomeStage(true);
            const freshCtx = getContext();
            const chat = freshCtx?.chat;
            if (typeof mesId === 'number' && chat?.[mesId]) {
                const mesEl = document.querySelector(`#chat .mes[mesid="${mesId}"]`);
                if (mesEl) processSingleMessage(mesEl, chat[mesId].mes);
            } else {
                processAllMessages();
            }
            refreshWeather();
        };

        if (event_types.CHARACTER_MESSAGE_RENDERED) {
            eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, onMessageUpdated);
        }
        if (event_types.MESSAGE_EDITED) {
            eventSource.on(event_types.MESSAGE_EDITED, onMessageUpdated);
        }
        if (event_types.MESSAGE_SWIPED) {
            eventSource.on(event_types.MESSAGE_SWIPED, onMessageUpdated);
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initExtension);
} else {
    initExtension();
}
