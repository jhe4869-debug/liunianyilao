/**
 * 浏览器端免依赖素材处理模块 (src/assets.js)
 * 自动将 assets/ 下的白底素材通过离屏 Canvas 精准抠透明底，
 * 使用 Blob ObjectURL 替代超大 Base64，支持按需抠图与停用卸载零残留。
 */

const BASE_URL = new URL('../assets/', import.meta.url).href;

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
    });
}

function canvasToAssetUrl(canvas) {
    return new Promise((resolve) => {
        if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            canvas.toBlob((blob) => {
                if (blob) {
                    resolve(URL.createObjectURL(blob));
                } else {
                    resolve(canvas.toDataURL('image/png'));
                }
            }, 'image/png');
        } else {
            resolve(canvas.toDataURL('image/png'));
        }
    });
}

async function processToAssetUrl(img, sx, sy, sw, sh, mode = 'ink') {
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    const imageData = ctx.getImageData(0, 0, sw, sh);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const origA = data[i + 3];

        if (origA === 0) continue;

        if (mode === 'mask') {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const alpha = lum > 242 ? 0 : Math.min(255, Math.round((255 - lum) * 1.12));
            data[i] = 0;
            data[i + 1] = 0;
            data[i + 2] = 0;
            data[i + 3] = alpha;
        } else if (mode === 'color-ink') {
            // 彩色水墨去白底（保留淡红丝带、朱砂印与浅灰墨影，彻底消除白底白边）
            const minC = Math.min(r, g, b);
            if (minC >= 244) {
                data[i + 3] = 0;
            } else {
                const a = Math.min(1, ((255 - minC) / 255) * 1.48);
                data[i] = Math.max(0, Math.min(255, Math.round((r - (1 - a) * 255) / a)));
                data[i + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - a) * 255) / a)));
                data[i + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - a) * 255) / a)));
                data[i + 3] = Math.round(a * (origA / 255) * 255);
            }
        } else if (mode === 'aihen-night') {
            // 暗夜专属：保留朱砂红字与红印，把黑底上发暗的墨笔与石佛提亮为清晰银白宣墨
            const minC = Math.min(r, g, b);
            if (minC >= 244) {
                data[i + 3] = 0;
            } else {
                const a = Math.min(1, ((255 - minC) / 255) * 1.48);
                let nr = Math.max(0, Math.min(255, (r - (1 - a) * 255) / a));
                let ng = Math.max(0, Math.min(255, (g - (1 - a) * 255) / a));
                let nb = Math.max(0, Math.min(255, (b - (1 - a) * 255) / a));
                const redness = nr - Math.max(ng, nb);
                if (redness > 24) {
                    nr = Math.min(255, nr * 1.24 + 28);
                    ng = Math.min(255, ng * 1.08 + 8);
                    nb = Math.min(255, nb * 1.08 + 8);
                } else {
                    const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
                    const lifted = Math.min(238, Math.max(158, 232 - lum * 0.42));
                    nr = lifted;
                    ng = Math.max(0, lifted - 5);
                    nb = Math.max(0, lifted - 10);
                }
                data[i] = Math.round(nr);
                data[i + 1] = Math.round(ng);
                data[i + 2] = Math.round(nb);
                data[i + 3] = Math.round(a * (origA / 255) * 255);
            }
        } else if (mode === 'pavilion') {
            // 亭台暗纹专属：提高去底阈值并做四周羽化，彻底消除浅灰矩形底边
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum >= 218) {
                data[i + 3] = 0;
            } else {
                const px = (i / 4) % sw;
                const py = Math.floor((i / 4) / sw);
                const fx = Math.min(1, px / (sw * 0.08), (sw - 1 - px) / (sw * 0.08));
                const fy = Math.min(1, py / (sh * 0.08), (sh - 1 - py) / (sh * 0.08));
                const edgeFade = Math.max(0, Math.min(1, Math.min(fx, fy)));
                const baseAlpha = Math.min(255, Math.round(((218 - lum) / 218) * 255 * 1.45));
                data[i + 3] = Math.round(baseAlpha * edgeFade);
            }
        } else {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum >= 242) {
                data[i + 3] = 0;
            } else {
                const alpha = Math.min(255, Math.round(((242 - lum) / 242) * 255 * 1.65));
                data[i + 3] = alpha;
            }
        }
    }

    ctx.putImageData(imageData, 0, 0);
    return canvasToAssetUrl(canvas);
}

// 缓存已生成的 Blob URL（cssVar -> url），停用后可无损移除内联属性，重启用时 0ms 复用
const cachedUrls = new Map();
const inflightMap = new Map();

function applyCachedVar(cssVar, url) {
    document.documentElement.style.setProperty(cssVar, `url("${url}")`);
}

async function processSingleAsset(filename, cssVar, mode = 'ink') {
    if (cachedUrls.has(cssVar)) {
        applyCachedVar(cssVar, cachedUrls.get(cssVar));
        return true;
    }
    if (inflightMap.has(cssVar)) return inflightMap.get(cssVar);

    const task = (async () => {
        try {
            const img = await loadImage(`${BASE_URL}${filename}`);
            const url = await processToAssetUrl(img, 0, 0, img.naturalWidth, img.naturalHeight, mode);
            cachedUrls.set(cssVar, url);
            applyCachedVar(cssVar, url);
            return true;
        } catch (err) {
            console.warn(`[碎影江湖] 加载素材失败: ${filename}`, err);
            return false;
        } finally {
            inflightMap.delete(cssVar);
        }
    })();

    inflightMap.set(cssVar, task);
    return task;
}

const CALLIGRAPHY_ASSETS = {
    shaonian: ['calligraphy-shaonian.png', '--sy-calligraphy-shaonian', 'color-ink'],
    pianai: ['calligraphy-pianai.png', '--sy-calligraphy-pianai', 'color-ink'],
    suiying: ['raw-calligraphy.jpg', '--sy-calligraphy-suiying', 'ink'],
};

export async function ensureCalligraphyAsset(cal) {
    const spec = CALLIGRAPHY_ASSETS[cal];
    if (!spec) return true;
    return processSingleAsset(spec[0], spec[1], spec[2]);
}

export function detachDynamicAssets() {
    const rootStyle = document.documentElement.style;
    for (const cssVar of cachedUrls.keys()) {
        rootStyle.removeProperty(cssVar);
    }
}

let initialized = false;
let initPromise = null;

export async function initDynamicAssets(activeCalligraphy = 'shaonian') {
    // 若已处理过，直接秒级恢复所有缓存的 Blob URL 变量，并补齐当前题跋
    if (initialized) {
        for (const [cssVar, url] of cachedUrls.entries()) {
            applyCachedVar(cssVar, url);
        }
        await ensureCalligraphyAsset(activeCalligraphy);
        return;
    }
    if (initPromise) return initPromise;

    const yieldToMain = () => new Promise((r) => setTimeout(r, 0));

    initPromise = (async () => {
        // 第一批：顶栏图标、输入栏朱砂印/折扇与当前题跋（首屏立即可见）
        const firstBatch = [
            processSingleAsset('icon-btn-seal.jpg', '--sy-btn-options-icon', 'color-ink'),
            processSingleAsset('icon-btn-fan.jpg', '--sy-btn-ext-icon', 'color-ink'),
            ensureCalligraphyAsset(activeCalligraphy),
            ensureCalligraphyAsset('pianai'),
        ];

        // 6 枚顶栏水墨小图标 (2行 × 3列自动裁切去白底)
        const iconsTask = (async () => {
            if (cachedUrls.has('--sy-icon-moon')) {
                for (const cssVar of ['--sy-icon-plum', '--sy-icon-bamboo', '--sy-icon-sword', '--sy-icon-maple', '--sy-icon-seal', '--sy-icon-moon']) {
                    if (cachedUrls.has(cssVar)) applyCachedVar(cssVar, cachedUrls.get(cssVar));
                }
                return true;
            }
            try {
                const iconImg = await loadImage(`${BASE_URL}raw-icons.jpg`);
                const cw = Math.floor(iconImg.naturalWidth / 3);
                const ch = Math.floor(iconImg.naturalHeight / 2);
                const padX = Math.floor(cw * 0.12);
                const padY = Math.floor(ch * 0.10);

                const cells = [
                    { cssVar: '--sy-icon-plum', col: 0, row: 0 },
                    { cssVar: '--sy-icon-bamboo', col: 1, row: 0 },
                    { cssVar: '--sy-icon-sword', col: 2, row: 0 },
                    { cssVar: '--sy-icon-maple', col: 0, row: 1 },
                    { cssVar: '--sy-icon-seal', col: 1, row: 1 },
                    { cssVar: '--sy-icon-moon', col: 2, row: 1 },
                ];

                for (const c of cells) {
                    const url = await processToAssetUrl(
                        iconImg,
                        c.col * cw + padX,
                        c.row * ch + padY,
                        cw - padX * 2,
                        ch - padY * 2,
                        'ink'
                    );
                    cachedUrls.set(c.cssVar, url);
                    applyCachedVar(c.cssVar, url);
                }
                return true;
            } catch (err) {
                console.warn('[碎影江湖] 加载水墨图标组失败', err);
                return false;
            }
        })();

        const firstResults = await Promise.all([...firstBatch, iconsTask]);

        // 让出一帧给浏览器完成首屏绘制，再处理装饰性画框与暗纹
        await yieldToMain();
        const secondResults = await Promise.all([
            processSingleAsset('raw-mask.jpg', '--sy-mask-url', 'mask'),
            processSingleAsset('raw-frame-crane.jpg', '--sy-frame-crane', 'ink'),
            processSingleAsset('pavilion-cranes.jpg', '--sy-pavilion-cranes', 'pavilion'),
        ]);

        initialized = firstResults.every(Boolean) && secondResults.every(Boolean);
        initPromise = null;
    })();

    return initPromise;
}
