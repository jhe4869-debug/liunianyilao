/**
 * 碎影江湖 · SillyTavern 画卷主题与沉浸插件主入口
 * 架构参考：SillyTavern-MoonlitEchoesTheme (GitHub 一键安装与自动更新)
 */

import { WeatherEngine, detectWeatherFromText, WEATHER_LABELS } from './src/weather.js';
import { renderStatusBarInMessage, syncAllStatusBars } from './src/statusbar.js';
import { GlobalBgmPlayer } from './src/bgm.js';
import { openOpeningHall } from './src/hall.js';
import { initDynamicAssets } from './src/assets.js';

const MODULE_NAME = 'suiying_jianghu_theme';
const SKINS = ['night', 'ivory', 'jade'];
const SKIN_LABELS = { night: '墨刃残梅', ivory: '素宣刃影', jade: '青玉烟雨' };
const WEATHER_ORDER = ['auto', 'rain', 'snow', 'sand', 'leaves', 'petals', 'mist', 'off'];

const DEFAULT_SETTINGS = {
    enabled: true,
    onlyForSuiying: true,
    skin: 'night',
    weatherMode: 'auto',
    weatherDensity: 1,
    statusbarEnabled: true,
    bgmEnabled: true,
    hallEnabled: true,
};

const weatherEngine = new WeatherEngine();
const bgmPlayer = new GlobalBgmPlayer();

let settings = { ...DEFAULT_SETTINGS };
let floatBarEl = null;

function getContext() {
    if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
        return SillyTavern.getContext();
    }
    return null;
}

function loadSettings(context) {
    if (!context?.extensionSettings) return;
    if (!context.extensionSettings[MODULE_NAME]) {
        context.extensionSettings[MODULE_NAME] = { ...DEFAULT_SETTINGS };
    }
    settings = Object.assign({}, DEFAULT_SETTINGS, context.extensionSettings[MODULE_NAME]);
    context.extensionSettings[MODULE_NAME] = settings;
}

function saveSettings(context) {
    if (!context?.extensionSettings) return;
    context.extensionSettings[MODULE_NAME] = settings;
    if (typeof context.saveSettingsDebounced === 'function') {
        context.saveSettingsDebounced();
    }
}

function isSuiyingCharacter(context) {
    if (!context) return false;
    const charName = context.characters?.[context.characterId]?.name || context.name2 || '';
    return charName.includes('碎影江湖');
}

function shouldActivate(context) {
    if (!settings.enabled) return false;
    if (!settings.onlyForSuiying) return true;
    return isSuiyingCharacter(context);
}

function applySkin(skin, context) {
    settings.skin = SKINS.includes(skin) ? skin : 'night';
    document.documentElement.setAttribute('data-suiying-skin', settings.skin);
    weatherEngine.setSkin(settings.skin);
    syncAllStatusBars(settings.skin);

    const skinSelect = document.getElementById('suiying_skin');
    if (skinSelect) skinSelect.value = settings.skin;
    const skinPill = document.getElementById('suiying-skin-pill');
    if (skinPill) skinPill.textContent = SKIN_LABELS[settings.skin];

    if (context) saveSettings(context);
}

function cycleSkin(context) {
    const idx = SKINS.indexOf(settings.skin);
    const next = SKINS[(idx + 1) % SKINS.length];
    applySkin(next, context);
    if (window.toastr) window.toastr.info(`已切换画卷皮肤：${SKIN_LABELS[next]}`);
}

function getLatestAiMessageText(context) {
    const chat = context?.chat;
    if (!Array.isArray(chat) || chat.length === 0) return '';
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i] && !chat[i].is_user && chat[i].mes) {
            return chat[i].mes;
        }
    }
    return chat[chat.length - 1]?.mes || '';
}

function refreshWeather(context) {
    if (!shouldActivate(context)) {
        weatherEngine.stop();
        return;
    }
    weatherEngine.setSkin(settings.skin);
    weatherEngine.setDensity(settings.weatherDensity);

    let target = settings.weatherMode;
    if (target === 'auto') {
        target = detectWeatherFromText(getLatestAiMessageText(context));
    }
    weatherEngine.start(target);

    const wPill = document.getElementById('suiying-weather-pill');
    if (wPill) {
        const prefix = settings.weatherMode === 'auto' ? '感·' : '';
        wPill.textContent = `${prefix}${WEATHER_LABELS[target] || '墨雾'}`;
    }
}

function ensureFloatBar(context) {
    if (floatBarEl) return;
    const bar = document.createElement('div');
    bar.id = 'suiying-float-bar';

    // 皮肤快捷切换
    const skinPill = document.createElement('div');
    skinPill.className = 'sy-float-pill';
    skinPill.id = 'suiying-skin-pill';
    skinPill.title = '点击轮切画卷皮肤：墨刃残梅 / 素宣刃影 / 青玉烟雨';
    skinPill.textContent = SKIN_LABELS[settings.skin];
    skinPill.addEventListener('click', () => cycleSkin(context));
    bar.appendChild(skinPill);

    // 天象快捷切换
    const weatherPill = document.createElement('div');
    weatherPill.className = 'sy-float-pill';
    weatherPill.id = 'suiying-weather-pill';
    weatherPill.title = '点击切换飘落天象（自动感应 / 雨 / 雪 / 风沙 / 秋叶 / 落梅 / 墨雾 / 关闭）';
    weatherPill.textContent = '感·墨雾';
    weatherPill.addEventListener('click', () => {
        const idx = WEATHER_ORDER.indexOf(settings.weatherMode);
        settings.weatherMode = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
        const select = document.getElementById('suiying_weather_mode');
        if (select) select.value = settings.weatherMode;
        saveSettings(context);
        refreshWeather(context);
    });
    bar.appendChild(weatherPill);

    // 19 开场白卷宗入口
    const hallPill = document.createElement('div');
    hallPill.className = 'sy-float-pill';
    hallPill.id = 'suiying-hall-pill';
    hallPill.title = '打开《碎影江湖》19 开场白卷宗（自动联动世界书）';
    hallPill.textContent = '卷宗';
    hallPill.addEventListener('click', () => openOpeningHall(context));
    bar.appendChild(hallPill);

    // 全局悬浮 BGM 玉佩
    bar.appendChild(bgmPlayer.createPillElement());

    document.body.appendChild(bar);
    floatBarEl = bar;
}

function updateFloatBarVisibility(active) {
    if (!floatBarEl) return;
    floatBarEl.style.display = active ? 'flex' : 'none';
    const bgmEl = document.getElementById('suiying-bgm-pill');
    const hallEl = document.getElementById('suiying-hall-pill');
    if (bgmEl) bgmEl.style.display = settings.bgmEnabled ? 'inline-flex' : 'none';
    if (hallEl) hallEl.style.display = settings.hallEnabled ? 'inline-flex' : 'none';
}

function processAllMessages(context) {
    if (!shouldActivate(context) || !settings.statusbarEnabled) return;
    const chat = context?.chat;
    if (!Array.isArray(chat)) return;

    document.querySelectorAll('#chat .mes').forEach(mesEl => {
        const mesId = Number(mesEl.getAttribute('mesid'));
        if (Number.isNaN(mesId) || !chat[mesId]) return;
        renderStatusBarInMessage(mesEl, chat[mesId].mes, settings.skin, () => cycleSkin(context));
    });
}

function syncExtensionState(context) {
    const active = shouldActivate(context);
    document.body.classList.toggle('suiying-active', active);

    if (active) {
        initDynamicAssets();
        ensureFloatBar(context);
        applySkin(settings.skin, null);
        updateFloatBarVisibility(true);
        refreshWeather(context);
        processAllMessages(context);
        if (settings.bgmEnabled) {
            bgmPlayer.syncFromText(getLatestAiMessageText(context));
        }
    } else {
        weatherEngine.stop();
        bgmPlayer.stop();
        updateFloatBarVisibility(false);
    }
}

async function mountSettingsPanel(context) {
    const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!container || document.querySelector('.suiying-settings-drawer')) return;

    try {
        const settingsUrl = new URL('./settings.html', import.meta.url).href;
        const html = await fetch(settingsUrl).then(r => r.text());
        container.insertAdjacentHTML('beforeend', html);

        const bindCheckbox = (id, key, after) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.checked = Boolean(settings[key]);
            el.addEventListener('change', () => {
                settings[key] = el.checked;
                saveSettings(context);
                if (after) after();
            });
        };

        bindCheckbox('suiying_enabled', 'enabled', () => syncExtensionState(context));
        bindCheckbox('suiying_only_char', 'onlyForSuiying', () => syncExtensionState(context));
        bindCheckbox('suiying_statusbar_enabled', 'statusbarEnabled', () => syncExtensionState(context));
        bindCheckbox('suiying_bgm_enabled', 'bgmEnabled', () => {
            if (!settings.bgmEnabled) bgmPlayer.stop();
            updateFloatBarVisibility(shouldActivate(context));
        });
        bindCheckbox('suiying_hall_enabled', 'hallEnabled', () => updateFloatBarVisibility(shouldActivate(context)));

        const skinSel = document.getElementById('suiying_skin');
        if (skinSel) {
            skinSel.value = settings.skin;
            skinSel.addEventListener('change', () => applySkin(skinSel.value, context));
        }

        const wSel = document.getElementById('suiying_weather_mode');
        if (wSel) {
            wSel.value = settings.weatherMode;
            wSel.addEventListener('change', () => {
                settings.weatherMode = wSel.value;
                saveSettings(context);
                refreshWeather(context);
            });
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
                saveSettings(context);
                refreshWeather(context);
            });
        }

        const hallBtn = document.getElementById('suiying_open_hall_btn');
        if (hallBtn) {
            hallBtn.addEventListener('click', () => openOpeningHall(context));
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

    loadSettings(context);
    mountSettingsPanel(context);
    syncExtensionState(context);

    const { eventSource, event_types } = context;
    if (eventSource && event_types) {
        eventSource.on(event_types.CHAT_CHANGED, () => {
            setTimeout(() => syncExtensionState(context), 120);
        });

        const onMessageUpdated = (mesId) => {
            if (!shouldActivate(context)) return;
            const chat = context.chat;
            if (settings.statusbarEnabled && typeof mesId === 'number' && chat?.[mesId]) {
                const mesEl = document.querySelector(`#chat .mes[mesid="${mesId}"]`);
                if (mesEl) {
                    renderStatusBarInMessage(mesEl, chat[mesId].mes, settings.skin, () => cycleSkin(context));
                }
            } else {
                processAllMessages(context);
            }
            refreshWeather(context);
            if (settings.bgmEnabled) {
                bgmPlayer.syncFromText(getLatestAiMessageText(context));
            }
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
