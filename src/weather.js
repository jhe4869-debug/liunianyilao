/**
 * 模块 B：轻量 Canvas 水墨动态天象引擎
 * 支持：rain (细雨/暴雨) / snow (北境飞雪) / sand (大漠风沙) /
 *       leaves (秋叶红枫) / petals (落梅) / mist (幽谷墨雾) / off
 * 自动感应最新消息中的 <天气> 与 <地点> 标签
 * 优化：基于时间步长 dt 统一 60Hz/120Hz 高刷屏速度；移动端限帧省电；雪花/墨雾离屏贴图缓存
 */

const CANVAS_ID = 'suiying-weather-canvas';

export const WEATHER_LABELS = {
    rain: '细雨',
    snow: '飞雪',
    sand: '风沙',
    leaves: '秋叶',
    petals: '落梅',
    mist: '墨雾',
    off: '静谧',
};

const NEGATED_RAIN_RE = /无雨|雨停|雨歇|雨止|雨霁|雨后/g;
const NEGATED_SNOW_RE = /无雪|雪停|雪歇|雪止|雪霁|雪后/g;

function matchWeatherField(weatherText) {
    if (!weatherText) return null;
    const cleaned = weatherText
        .replace(NEGATED_RAIN_RE, ' ')
        .replace(NEGATED_SNOW_RE, ' ');

    if (/(?:暴|雷|大|中|小|细|微|冷|秋|春|冬|夜|阴|阵|骤|绵|烟|梅|冻|落|下)?雨|降雨|霖|淅沥/.test(cleaned)) return 'rain';
    if (/(?:落|风|大|中|小|暴|飞|初|细|残|瑞|飘|下)?雪|霜原|望霜|寒冬|霰/.test(cleaned)) return 'snow';
    if (/沙尘|黄沙|风沙|大漠|西域|沙暴|扬沙|飞沙/.test(cleaned)) return 'sand';
    if (/瘴气|迷雾|薄雾|浓雾|大雾|晨雾|烟雾|阴冷|地下|无光|囚笼/.test(cleaned)) return 'mist';
    if (/落叶|红枫|枫叶|枯叶|萧瑟|秋风|深秋|残秋|秋|大风/.test(cleaned)) return 'leaves';
    if (/晴|春|月朗|江南|秦淮|华山|梅|落花|花瓣/.test(cleaned)) return 'petals';
    return null;
}

function matchLocationFallback(locationText) {
    if (!locationText) return null;
    if (/霜原|望霜|雪山|冰原/.test(locationText)) return 'snow';
    if (/大漠|西域|沙海|戈壁/.test(locationText)) return 'sand';
    if (/瘴气|地下|地牢|囚笼|迷雾/.test(locationText)) return 'mist';
    if (/红枫|枫林|落叶/.test(locationText)) return 'leaves';
    if (/江南|秦淮|华山|梅林/.test(locationText)) return 'petals';
    return null;
}

/**
 * 从消息文本解析 <天气> 和 <地点> 并映射为对应天象
 * 优先解析 <天气>（降水/气象优先于季节词），未命中时再以 <地点> 气候地标兜底
 * @param {string} rawText
 * @returns {string}
 */
export function detectWeatherFromText(rawText) {
    if (!rawText) return 'mist';
    const wMatch = rawText.match(/<天气>([\s\S]*?)(?:<\/天气>|\n|$)/i);
    const lMatch = rawText.match(/<地点>([\s\S]*?)(?:<\/地点>|\n|$)/i);
    const weather = wMatch ? wMatch[1] : '';
    const location = lMatch ? lMatch[1] : '';

    return matchWeatherField(weather) || matchLocationFallback(location) || 'mist';
}

export class WeatherEngine {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.width = 0;
        this.height = 0;
        this.particles = [];
        this.activeType = 'off';
        this.density = 1;
        this.skin = 'night';
        this.rafId = null;
        this.running = false;
        this.lastFrameTime = 0;
        this.sprites = Object.create(null);

        this._onResize = this._resize.bind(this);
        this._onVisibility = this._handleVisibility.bind(this);
        this._loop = this._render.bind(this);
    }

    _getSprite(type, isNight) {
        const key = `${type}_${isNight ? 'n' : 'd'}`;
        if (this.sprites[key]) return this.sprites[key];
        if (typeof document === 'undefined') return null;

        const size = type === 'mist' ? 128 : 32;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const octx = off.getContext('2d');
        if (!octx) return null;

        const half = size / 2;
        const rgb = type === 'snow'
            ? (isNight ? '236, 240, 244' : '148, 160, 168')
            : (isNight ? '156, 150, 148' : '148, 142, 134');
        const innerR = type === 'mist' ? size * 0.08 : 0;
        const grad = octx.createRadialGradient(half, half, innerR, half, half, half);
        grad.addColorStop(0, `rgba(${rgb}, 1)`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        octx.fillStyle = grad;
        octx.fillRect(0, 0, size, size);

        this.sprites[key] = off;
        return off;
    }

    mount() {
        if (this.canvas) return;
        const canvas = document.createElement('canvas');
        canvas.id = CANVAS_ID;
        document.body.appendChild(canvas);
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this._resize();
        window.addEventListener('resize', this._onResize);
        document.addEventListener('visibilitychange', this._onVisibility);
    }

    unmount() {
        this.stop();
        window.removeEventListener('resize', this._onResize);
        document.removeEventListener('visibilitychange', this._onVisibility);
        if (this.canvas) {
            this.canvas.remove();
            this.canvas = null;
            this.ctx = null;
        }
    }

    setSkin(skin) {
        this.skin = skin || 'night';
    }

    setDensity(density) {
        this.density = Number(density) || 1;
        if (this.running && this.activeType !== 'off') {
            this._initParticles(this.activeType);
        }
    }

    start(type = 'mist') {
        this.mount();
        this.activeType = type;
        cancelAnimationFrame(this.rafId);
        this.lastFrameTime = 0;

        if (type === 'off') {
            this.running = false;
            if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
            return;
        }

        this._initParticles(type);
        this.running = true;
        if (!document.hidden) {
            this.rafId = requestAnimationFrame(this._loop);
        }
    }

    stop() {
        this.running = false;
        this.lastFrameTime = 0;
        cancelAnimationFrame(this.rafId);
        if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
    }

    _resize() {
        if (!this.canvas || !this.ctx) return;
        const nextW = window.innerWidth;
        const nextH = window.innerHeight;
        // 手机 / TT 弹起输入法时仅高度骤缩、宽度不变，跳过重绘避免画布闪烁清空
        if (this.width > 0 && nextW === this.width && nextW <= 768 && nextH < this.height) {
            return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = nextW;
        this.height = nextH;
        this.canvas.width = this.width * dpr;
        this.canvas.height = this.height * dpr;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _handleVisibility() {
        if (document.hidden) {
            cancelAnimationFrame(this.rafId);
            this.lastFrameTime = 0;
        } else if (this.running && this.activeType !== 'off') {
            this.lastFrameTime = 0;
            this.rafId = requestAnimationFrame(this._loop);
        }
    }

    _initParticles(type) {
        this.particles = [];
        const isMobile = this.width < 640;
        const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const baseCounts = {
            rain: isMobile ? 36 : 62,
            snow: isMobile ? 24 : 44,
            sand: isMobile ? 34 : 58,
            leaves: isMobile ? 12 : 22,
            petals: isMobile ? 14 : 24,
            mist: isMobile ? 6 : 10,
        };
        const scale = reducedMotion ? 0.45 : 1;
        const count = Math.max(4, Math.round((baseCounts[type] || 20) * this.density * scale));
        for (let i = 0; i < count; i++) {
            this.particles.push(this._createParticle(type, true));
        }
    }

    _createParticle(type, randomY = false) {
        const W = this.width || window.innerWidth;
        const H = this.height || window.innerHeight;

        if (type === 'rain') {
            return {
                x: Math.random() * (W + 180),
                y: randomY ? Math.random() * H : -30 - Math.random() * 120,
                len: 14 + Math.random() * 20,
                vx: -2.0 - Math.random() * 1.4,
                vy: 9.5 + Math.random() * 5.5,
                alpha: 0.14 + Math.random() * 0.22,
            };
        }
        if (type === 'snow') {
            return {
                x: Math.random() * W,
                y: randomY ? Math.random() * H : -15 - Math.random() * 60,
                r: 1.8 + Math.random() * 3.0,
                vy: 0.6 + Math.random() * 1.0,
                sway: Math.random() * Math.PI * 2,
                swaySpeed: 0.012 + Math.random() * 0.016,
                alpha: 0.28 + Math.random() * 0.38,
            };
        }
        if (type === 'sand') {
            return {
                x: randomY ? Math.random() * W : -40 - Math.random() * 140,
                y: Math.random() * H,
                r: 1 + Math.random() * 1.8,
                streak: Math.random() > 0.72 ? 20 + Math.random() * 34 : 0,
                vx: 5.0 + Math.random() * 5.0,
                vy: 0.35 + Math.random() * 0.9,
                alpha: 0.14 + Math.random() * 0.24,
            };
        }
        if (type === 'leaves' || type === 'petals') {
            return {
                x: Math.random() * (W + 100),
                y: randomY ? Math.random() * H : -25 - Math.random() * 110,
                size: type === 'leaves' ? (6.5 + Math.random() * 6.5) : (4.2 + Math.random() * 4.0),
                vx: -0.55 - Math.random() * 0.85,
                vy: 0.75 + Math.random() * 1.05,
                rot: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() - 0.5) * 0.032,
                flip: Math.random() * Math.PI * 2,
                flipSpeed: 0.02 + Math.random() * 0.028,
                alpha: 0.32 + Math.random() * 0.36,
                hue: Math.random(),
            };
        }
        // mist
        return {
            x: randomY ? Math.random() * W : -260,
            y: H * (0.58 + Math.random() * 0.42),
            rx: (W < 640 ? 130 : 210) + Math.random() * 170,
            ry: 42 + Math.random() * 52,
            vx: 0.22 + Math.random() * 0.32,
            alpha: 0.045 + Math.random() * 0.065,
        };
    }

    _drawMaple(ctx, s) {
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.22, -s * 0.35);
        ctx.lineTo(s * 0.85, -s * 0.45);
        ctx.lineTo(s * 0.45, s * 0.05);
        ctx.lineTo(s * 0.72, s * 0.48);
        ctx.lineTo(s * 0.16, s * 0.32);
        ctx.lineTo(0, s * 0.75);
        ctx.lineTo(-s * 0.16, s * 0.32);
        ctx.lineTo(-s * 0.72, s * 0.48);
        ctx.lineTo(-s * 0.45, s * 0.05);
        ctx.lineTo(-s * 0.85, -s * 0.45);
        ctx.lineTo(-s * 0.22, -s * 0.35);
        ctx.closePath();
        ctx.fill();
    }

    _render(now) {
        if (!this.running || !this.ctx) return;

        const ts = typeof now === 'number' ? now : performance.now();
        // 移动端限帧约 36fps 降耗电；桌面端限帧 60fps（避免 120Hz/144Hz 屏幕空转翻倍）
        const minInterval = this.width <= 768 ? 27 : 15;
        if (this.lastFrameTime && (ts - this.lastFrameTime) < minInterval) {
            this.rafId = requestAnimationFrame(this._loop);
            return;
        }
        const elapsed = this.lastFrameTime ? (ts - this.lastFrameTime) : 16.6667;
        this.lastFrameTime = ts;
        // 统一换算到 60fps 基准步长，保证 60Hz/120Hz/限帧下飘落速度完全一致
        const dt = Math.min(Math.max(elapsed / 16.6667, 0.25), 2.5);

        const ctx = this.ctx;
        const W = this.width;
        const H = this.height;
        const isNight = this.skin === 'night';
        const type = this.activeType;

        ctx.clearRect(0, 0, W, H);

        const sprite = (type === 'snow' || type === 'mist') ? this._getSprite(type, isNight) : null;

        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];

            if (type === 'rain') {
                ctx.strokeStyle = isNight
                    ? `rgba(210, 218, 226, ${p.alpha})`
                    : `rgba(82, 92, 98, ${p.alpha})`;
                ctx.lineWidth = 0.85;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x + p.vx * 1.4, p.y + p.len);
                ctx.stroke();

                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.y > H + 40 || p.x < -40) this.particles[i] = this._createParticle('rain', false);
            } else if (type === 'snow') {
                p.sway += p.swaySpeed * dt;
                p.x += (Math.sin(p.sway) * 0.6 - 0.2) * dt;
                p.y += p.vy * dt;

                if (sprite) {
                    const d = p.r * 2;
                    ctx.globalAlpha = p.alpha;
                    ctx.drawImage(sprite, p.x - p.r, p.y - p.r, d, d);
                }

                if (p.y > H + 20) this.particles[i] = this._createParticle('snow', false);
            } else if (type === 'sand') {
                const color = isNight
                    ? `rgba(196, 162, 112, ${p.alpha})`
                    : `rgba(158, 120, 72, ${p.alpha})`;
                if (p.streak > 0) {
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x - p.streak, p.y - p.streak * 0.14);
                    ctx.stroke();
                } else {
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    ctx.fill();
                }
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.x > W + 80 || p.y > H + 40) this.particles[i] = this._createParticle('sand', false);
            } else if (type === 'leaves' || type === 'petals') {
                p.rot += p.rotSpeed * dt;
                p.flip += p.flipSpeed * dt;
                p.x += (p.vx + Math.sin(p.flip) * 0.42) * dt;
                p.y += p.vy * dt;

                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p.flip)));

                if (type === 'leaves') {
                    ctx.fillStyle = p.hue > 0.35
                        ? `rgba(146, 44, 42, ${p.alpha})`
                        : `rgba(174, 92, 50, ${p.alpha})`;
                    this._drawMaple(ctx, p.size);
                } else {
                    ctx.fillStyle = p.hue > 0.32
                        ? `rgba(162, 50, 58, ${p.alpha})`
                        : (isNight ? `rgba(222, 208, 210, ${p.alpha * 0.78})` : `rgba(198, 134, 142, ${p.alpha})`);
                    ctx.beginPath();
                    ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                if (p.y > H + 30 || p.x < -40) this.particles[i] = this._createParticle(type, false);
            } else if (type === 'mist') {
                p.x += p.vx * dt;
                if (sprite) {
                    ctx.globalAlpha = p.alpha;
                    ctx.drawImage(sprite, p.x - p.rx, p.y - p.ry, p.rx * 2, p.ry * 2);
                }

                if (p.x - p.rx > W + 40) this.particles[i] = this._createParticle('mist', false);
            }
        }

        if (sprite) ctx.globalAlpha = 1;
        this.rafId = requestAnimationFrame(this._loop);
    }
}
