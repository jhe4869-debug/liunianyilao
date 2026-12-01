/**
 * 模块 B：轻量 Canvas 水墨动态天象引擎
 * 支持：rain (细雨/暴雨) / snow (北境飞雪) / sand (大漠风沙) /
 *       leaves (秋叶红枫) / petals (落梅) / mist (幽谷墨雾) / off
 * 自动感应最新消息中的 <天气> 与 <地点> 标签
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

/**
 * 从消息文本解析 <天气> 和 <地点> 并映射为对应天象
 * @param {string} rawText
 * @returns {string}
 */
export function detectWeatherFromText(rawText) {
    if (!rawText) return 'mist';
    const wMatch = rawText.match(/<天气>([\s\S]*?)(?:<\/天气>|\n|$)/i);
    const lMatch = rawText.match(/<地点>([\s\S]*?)(?:<\/地点>|\n|$)/i);
    const weather = wMatch ? wMatch[1] : '';
    const location = lMatch ? lMatch[1] : '';
    const combined = `${weather} ${location}`;

    if (/暴雨|雷雨|大雨|细雨|冷雨|小雨|雨夜|阴雨/.test(combined)) return 'rain';
    if (/落雪|风雪|大雪|暴雪|飞雪|霜原|望霜|寒冬/.test(combined)) return 'snow';
    if (/沙尘|黄沙|风沙|大漠|西域|沙暴/.test(combined)) return 'sand';
    if (/秋|落叶|红枫|萧瑟|大风/.test(combined)) return 'leaves';
    if (/瘴气|阴冷|地下|无光|囚笼|迷雾|薄雾/.test(combined)) return 'mist';
    if (/晴|春|月朗|江南|秦淮|华山|梅/.test(combined)) return 'petals';
    return 'mist';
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

        this._onResize = this._resize.bind(this);
        this._onVisibility = this._handleVisibility.bind(this);
        this._loop = this._render.bind(this);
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
        } else if (this.running && this.activeType !== 'off') {
            this.rafId = requestAnimationFrame(this._loop);
        }
    }

    _initParticles(type) {
        this.particles = [];
        const isMobile = this.width < 640;
        const baseCounts = {
            rain: isMobile ? 36 : 62,
            snow: isMobile ? 24 : 44,
            sand: isMobile ? 34 : 58,
            leaves: isMobile ? 12 : 22,
            petals: isMobile ? 14 : 24,
            mist: isMobile ? 6 : 10,
        };
        const count = Math.max(4, Math.round((baseCounts[type] || 20) * this.density));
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

    _render() {
        if (!this.running || !this.ctx) return;
        const ctx = this.ctx;
        const W = this.width;
        const H = this.height;
        const isNight = this.skin === 'night';
        const type = this.activeType;

        ctx.clearRect(0, 0, W, H);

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

                p.x += p.vx;
                p.y += p.vy;
                if (p.y > H + 40 || p.x < -40) this.particles[i] = this._createParticle('rain', false);
            } else if (type === 'snow') {
                p.sway += p.swaySpeed;
                p.x += Math.sin(p.sway) * 0.6 - 0.2;
                p.y += p.vy;

                const rgb = isNight ? '236, 240, 244' : '148, 160, 168';
                const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
                grad.addColorStop(0, `rgba(${rgb}, ${p.alpha})`);
                grad.addColorStop(1, `rgba(${rgb}, 0)`);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();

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
                p.x += p.vx;
                p.y += p.vy;
                if (p.x > W + 80 || p.y > H + 40) this.particles[i] = this._createParticle('sand', false);
            } else if (type === 'leaves' || type === 'petals') {
                p.rot += p.rotSpeed;
                p.flip += p.flipSpeed;
                p.x += p.vx + Math.sin(p.flip) * 0.42;
                p.y += p.vy;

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
                p.x += p.vx;
                const rgb = isNight ? '156, 150, 148' : '148, 142, 134';
                const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.rx);
                grad.addColorStop(0, `rgba(${rgb}, ${p.alpha})`);
                grad.addColorStop(1, `rgba(${rgb}, 0)`);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
                ctx.fill();

                if (p.x - p.rx > W + 40) this.particles[i] = this._createParticle('mist', false);
            }
        }

        this.rafId = requestAnimationFrame(this._loop);
    }
}
