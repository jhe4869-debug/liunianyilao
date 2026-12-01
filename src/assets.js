/**
 * 浏览器端免依赖素材处理模块 (src/assets.js)
 * 自动将 assets/ 下的白底素材（遮罩、唯此间江湖年少、偏爱纵横天下、爱恨嗔痴、
 * 碎于雾中、两套水墨双鹤画框、6 枚顶栏水墨图标）通过离屏 Canvas 毫秒级精准抠透明底
 * 并注入 CSS 变量，零 Python/图床依赖。
 */

const BASE_URL = new URL('../assets/', import.meta.url).href;

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
    });
}

function processToDataURL(img, sx, sy, sw, sh, mode = 'ink') {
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
    return canvas.toDataURL('image/png');
}

const processedVars = new Set();

async function processSingleAsset(filename, cssVar, mode = 'ink') {
    if (processedVars.has(cssVar)) return true;
    try {
        const img = await loadImage(`${BASE_URL}${filename}`);
        const url = processToDataURL(img, 0, 0, img.naturalWidth, img.naturalHeight, mode);
        document.documentElement.style.setProperty(cssVar, `url("${url}")`);
        processedVars.add(cssVar);
        return true;
    } catch (err) {
        console.warn(`[碎影江湖] 加载素材失败: ${filename}`, err);
        return false;
    }
}

let initialized = false;
let initPromise = null;

export async function initDynamicAssets() {
    if (initialized) return;
    if (initPromise) return initPromise;
    const root = document.documentElement;

    initPromise = (async () => {
        // 并行抠图：遮罩、唯此间江湖年少、偏爱纵横天下、碎于雾中、左下角朱砂印与折扇、双鹤画框与亭台暗纹
        const results = await Promise.all([
            processSingleAsset('raw-mask.jpg', '--sy-mask-url', 'mask'),
            processSingleAsset('calligraphy-shaonian.png', '--sy-calligraphy-shaonian', 'color-ink'),
            processSingleAsset('calligraphy-pianai.png', '--sy-calligraphy-pianai', 'color-ink'),
            processSingleAsset('raw-calligraphy.jpg', '--sy-calligraphy-suiying', 'ink'),
            processSingleAsset('icon-btn-seal.jpg', '--sy-btn-options-icon', 'color-ink'),
            processSingleAsset('icon-btn-fan.jpg', '--sy-btn-ext-icon', 'color-ink'),
            processSingleAsset('raw-frame-crane.jpg', '--sy-frame-crane', 'ink'),
            processSingleAsset('pavilion-cranes.jpg', '--sy-pavilion-cranes', 'pavilion'),
        ]);
        let allOk = results.every(Boolean);

        // 6 枚顶栏水墨小图标 (2行 × 3列自动裁切去白底)
        if (!processedVars.has('--sy-icon-moon')) {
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
                    const url = processToDataURL(
                        iconImg,
                        c.col * cw + padX,
                        c.row * ch + padY,
                        cw - padX * 2,
                        ch - padY * 2,
                        'ink'
                    );
                    root.style.setProperty(c.cssVar, `url("${url}")`);
                    processedVars.add(c.cssVar);
                }
            } catch (err) {
                allOk = false;
                console.warn('[碎影江湖] 加载水墨图标组失败', err);
            }
        }

        initialized = allOk;
        initPromise = null;
    })();

    return initPromise;
}
