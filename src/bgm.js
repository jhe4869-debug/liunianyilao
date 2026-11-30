/**
 * 模块 C-2：消息内嵌「爱恨嗔痴」透明框单行歌词 BGM 播放器
 * 左侧采用原图透明抠底「爱恨嗔痴」字素（日间水墨黑 / 暗夜朱砂红），右侧极简留白 + 单行 LRC 实时歌词
 * 自动清理原始 <bgm>当前bgm:...</bgm> 文本，并通过 BroadcastChannel 保证同时只响一曲
 */

const BGM_REGEX = /<bgm>\s*当前bgm[：:]\s*(.+?)\s*[-–—]\s*(.+?)\s*<\/bgm>/i;
const BGM_PLAIN_REGEX = /当前bgm[：:]\s*(.+?)\s*[-–—]\s*(.+?)(?=<|$|\n)/i;
const GD_API = 'https://music-api.gdstudio.xyz/api.php';

const audioChannel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('suiying_vinyl_bgm_channel')
    : null;

// 同页面内所有音频实例统一互斥，彻底杜绝两首歌同时播放
const activeAudios = new Set();
function pauseOtherAudios(exceptAudio = null) {
    activeAudios.forEach(a => {
        if (a !== exceptAudio && !a.paused) {
            try { a.pause(); } catch (_) {}
        }
    });
    document.querySelectorAll('audio').forEach(a => {
        if (a !== exceptAudio && !a.paused) {
            try { a.pause(); } catch (_) {}
        }
    });
}

function formatTime(sec) {
    if (!sec || Number.isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
}

function parseLrc(lrcText) {
    if (!lrcText || typeof lrcText !== 'string') return [];
    const lines = [];
    const timeTagRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    for (const rawLine of lrcText.split(/\r?\n/)) {
        const matches = [...rawLine.matchAll(timeTagRe)];
        if (!matches.length) continue;
        const text = rawLine.replace(timeTagRe, '').trim();
        if (!text) continue;
        for (const m of matches) {
            const min = parseInt(m[1], 10);
            const sec = parseInt(m[2], 10);
            const msStr = (m[3] || '0').padEnd(3, '0').slice(0, 3);
            const time = min * 60 + sec + parseInt(msStr, 10) / 1000;
            lines.push({ time, text });
        }
    }
    lines.sort((a, b) => a.time - b.time);
    return lines;
}

function stripRawBgmNodes(mesText) {
    mesText.querySelectorAll('bgm').forEach(el => el.remove());

    // 彻底销毁原卡正则生成的旧音乐 iframe，避免隐藏在后台偷偷自动播放导致双曲叠放
    mesText.querySelectorAll('iframe').forEach(iframe => {
        const srcdoc = iframe.getAttribute('srcdoc') || '';
        const src = iframe.getAttribute('src') || '';
        if (srcdoc.includes('jade-player-container') || srcdoc.includes('music-player') || srcdoc.includes('music-api') || src.includes('music')) {
            try { iframe.srcdoc = ''; iframe.src = 'about:blank'; } catch (_) {}
            iframe.remove();
        }
    });

    mesText.querySelectorAll('audio').forEach(a => {
        if (!a.closest('.sy-vinyl-player')) {
            try { a.pause(); a.src = ''; } catch (_) {}
            a.remove();
        }
    });

    mesText.querySelectorAll('p, div').forEach(el => {
        if (el.closest('.sy-vinyl-player') || el.closest('.sy-status-fold') || el.closest('details')) return;
        const txt = el.textContent || '';
        if (/当前bgm[：:]/i.test(txt)) {
            let html = el.innerHTML
                .replace(/<bgm>[\s\S]*?<\/bgm>/gi, '')
                .replace(/&lt;bgm&gt;[\s\S]*?&lt;\/bgm&gt;/gi, '')
                .replace(/当前bgm[：:][^\n<]*/gi, '');
            const stripped = html.replace(/<br\s*\/?>/gi, '').replace(/&nbsp;/gi, '').trim();
            if (!stripped) {
                el.style.display = 'none';
            } else {
                el.innerHTML = html.replace(/(<br\s*\/?>\s*)+$/gi, '').trim();
            }
        }
    });
}

async function resolveTrack(song, artist) {
    const query = `${song} ${artist}`.trim();
    try {
        const list = await fetch(
            `${GD_API}?types=search&count=6&source=netease&name=${encodeURIComponent(query)}`
        ).then(r => r.json());

        if (Array.isArray(list) && list.length > 0) {
            for (const item of list) {
                const urlRes = await fetch(
                    `${GD_API}?types=url&id=${item.id}&source=netease`
                ).then(r => r.json());
                if (urlRes && urlRes.url) {
                    let lyrics = [];
                    const lyricId = item.lyric_id || item.id;
                    if (lyricId) {
                        try {
                            const lrcRes = await fetch(
                                `${GD_API}?types=lyric&source=netease&id=${lyricId}`
                            ).then(r => r.json());
                            if (lrcRes?.lyric) {
                                lyrics = parseLrc(lrcRes.lyric);
                            }
                        } catch (_) {}
                    }
                    const artistStr = Array.isArray(item.artist) ? item.artist.join('/') : (item.artist || artist);
                    return {
                        url: urlRes.url,
                        lyrics,
                        title: item.name || song,
                        artist: artistStr,
                    };
                }
            }
        }
    } catch (err) {
        console.warn('[天地风尘三尺剑] 网易云源解析失败，切换备用源', err);
    }

    try {
        const vk = await fetch(
            `https://api.vkeys.cn/v2/music/tencent?word=${encodeURIComponent(query)}`
        ).then(r => r.json());
        if (vk && Array.isArray(vk.data) && vk.data[0]) {
            const first = vk.data[0];
            const detail = await fetch(
                `https://api.vkeys.cn/v2/music/tencent?id=${first.id}`
            ).then(r => r.json());
            if (detail?.data?.url) {
                return {
                    url: detail.data.url,
                    lyrics: [],
                    title: first.song || song,
                    artist: first.singer || artist,
                };
            }
        }
    } catch (err) {
        console.warn('[天地风尘三尺剑] 备用源解析失败', err);
    }

    return null;
}

/**
 * 在消息内渲染「爱恨嗔痴」透明框播放器（插入在状态栏正上方）
 * @param {HTMLElement} mesEl
 * @param {string} rawText
 */
export function renderVinylBgmInMessage(mesEl, rawText) {
    if (!mesEl || !rawText) return;
    const match = rawText.match(BGM_REGEX) || rawText.match(BGM_PLAIN_REGEX);
    if (!match) return;

    const mesText = mesEl.querySelector('.mes_text');
    if (!mesText) return;

    stripRawBgmNodes(mesText);

    if (mesText.querySelector('.sy-vinyl-player')) return;

    const song = match[1].trim();
    const artist = match[2].trim();
    const playerId = `sy-bgm-${Math.random().toString(36).slice(2, 9)}`;

    const el = document.createElement('div');
    el.className = 'sy-vinyl-player';
    el.innerHTML = `
        <div class="sy-aihen-stage">
            <div class="sy-aihen-art"></div>
        </div>
        <div class="sy-bgm-info">
            <div class="sy-bgm-header">
                <div class="sy-bgm-title">${song}</div>
                <div class="sy-bgm-artist">${artist}</div>
            </div>
            <div class="sy-bgm-lyric-wrap">
                <div class="sy-bgm-lyric">·</div>
            </div>
            <div class="sy-bgm-progress-wrap">
                <div class="sy-bgm-bar"><div class="sy-bgm-bar-fill"></div></div>
                <div class="sy-bgm-times">
                    <span class="sy-t-cur">0:00</span>
                    <span class="sy-t-dur">0:00</span>
                </div>
            </div>
            <div class="sy-bgm-controls">
                <button type="button" class="sy-bgm-seal-btn">奏</button>
                <div class="sy-bgm-vol">
                    <span>声</span>
                    <input type="range" class="sy-bgm-vol-slider" min="0" max="1" step="0.05" value="0.7" />
                </div>
            </div>
        </div>
    `;

    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'none';
    audio.volume = 0.7;
    activeAudios.add(audio);

    const titleEl = el.querySelector('.sy-bgm-title');
    const artistEl = el.querySelector('.sy-bgm-artist');
    const lyricEl = el.querySelector('.sy-bgm-lyric');
    const playBtn = el.querySelector('.sy-bgm-seal-btn');
    const stageEl = el.querySelector('.sy-aihen-stage');
    const barEl = el.querySelector('.sy-bgm-bar');
    const fillEl = el.querySelector('.sy-bgm-bar-fill');
    const curEl = el.querySelector('.sy-t-cur');
    const durEl = el.querySelector('.sy-t-dur');
    const volEl = el.querySelector('.sy-bgm-vol-slider');

    let loaded = false;
    let loading = false;
    let lyrics = [];
    let activeLyricIdx = -1;

    const setPlayingUI = (playing) => {
        el.classList.toggle('playing', playing);
        playBtn.textContent = playing ? '止' : '奏';
    };

    const updateLyricLine = (currentTime) => {
        if (!lyrics.length) return;
        let idx = -1;
        for (let i = 0; i < lyrics.length; i++) {
            if (currentTime >= lyrics[i].time) {
                idx = i;
            } else {
                break;
            }
        }
        if (idx !== activeLyricIdx) {
            activeLyricIdx = idx;
            const nextText = idx >= 0 ? lyrics[idx].text : (lyrics[0]?.text || '·');
            lyricEl.classList.remove('is-fade');
            void lyricEl.offsetWidth;
            lyricEl.textContent = nextText;
            lyricEl.classList.add('is-fade');
        }
    };

    if (audioChannel) {
        audioChannel.addEventListener('message', (ev) => {
            if (ev.data?.type === 'play' && ev.data.id !== playerId && !audio.paused) {
                audio.pause();
            }
        });
    }

    async function togglePlay() {
        if (!audio.paused) {
            audio.pause();
            return;
        }
        if (!loaded && !loading) {
            loading = true;
            lyricEl.textContent = '寻曲中…';
            const track = await resolveTrack(song, artist);
            loading = false;
            if (!track) {
                lyricEl.textContent = '暂未寻得音源';
                return;
            }
            loaded = true;
            audio.src = track.url;
            titleEl.textContent = track.title;
            artistEl.textContent = track.artist;
            lyrics = track.lyrics || [];
            activeLyricIdx = -1;
            lyricEl.textContent = lyrics[0]?.text || '纯乐无词';
        }
        if (audio.src) {
            pauseOtherAudios(audio);
            if (audioChannel) audioChannel.postMessage({ type: 'play', id: playerId });
            audio.play().catch(() => {});
        }
    }

    playBtn.addEventListener('click', togglePlay);
    stageEl.addEventListener('click', togglePlay);

    audio.addEventListener('play', () => {
        pauseOtherAudios(audio);
        setPlayingUI(true);
    });
    audio.addEventListener('pause', () => setPlayingUI(false));
    audio.addEventListener('ended', () => {
        setPlayingUI(false);
        activeLyricIdx = -1;
    });
    audio.addEventListener('loadedmetadata', () => {
        durEl.textContent = formatTime(audio.duration);
    });
    audio.addEventListener('timeupdate', () => {
        if (!audio.duration) return;
        fillEl.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
        curEl.textContent = formatTime(audio.currentTime);
        updateLyricLine(audio.currentTime);
    });

    barEl.addEventListener('click', (e) => {
        if (!audio.duration) return;
        const rect = barEl.getBoundingClientRect();
        audio.currentTime = audio.duration * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        updateLyricLine(audio.currentTime);
    });

    volEl.addEventListener('input', () => {
        audio.volume = Number(volEl.value);
    });

    const statusEl = mesText.querySelector('.sy-status-fold');
    if (statusEl) {
        mesText.insertBefore(el, statusEl);
    } else {
        mesText.appendChild(el);
    }
}

export function stopAllVinylPlayers() {
    pauseOtherAudios(null);
    if (audioChannel) {
        audioChannel.postMessage({ type: 'play', id: '__stop_all__' });
    }
}
