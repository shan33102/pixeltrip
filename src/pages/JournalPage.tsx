import { useEffect, useMemo, useRef, useState } from 'react';
import type { JournalEntry, Mood, Trip, WeatherState } from '../types';
import { getCityByCode } from '../data/cities';
import { formatCN, formatDateRange, formatShort, weekday } from '../lib/date';
import { yuan } from '../lib/money';
import { generateJournalDraft, type JournalTone } from '../lib/assistant';
import { compressImageFile, isImageUrl } from '../lib/image';
import { seasonalClothing, weatherForDate, weatherTip } from '../lib/weather';
import { PixelAvatar, SectionLabel, Tape, WeatherIcon } from '../components/Atoms';
import { BUILTIN_SCENES, builtinSceneLabel, PixelArt } from '../components/PixelArt';
import { PixelIcon } from '../components/PixelIcon';
import { Modal } from '../components/Modal';

const MOODS: Array<{ id: Mood; icon: string; color: string }> = [
  { id: '开心', icon: 'sun', color: '#E3B34F' },
  { id: '满足', icon: 'heart', color: '#E86A5A' },
  { id: '平静', icon: 'cloud', color: '#7FB5D6' },
  { id: '惊喜', icon: 'star', color: '#9C8FC4' },
  { id: '疲惫', icon: 'coffee', color: '#8B8273' },
];

const STICKERS = ['heart', 'star', 'camera', 'panda', 'coffee', 'flower', 'cloud', 'ticket'];
const TONES: JournalTone[] = ['温柔', '搞怪', '文艺'];

interface JournalPageProps {
  trip: Trip;
  activeDayId: string;
  weather: WeatherState;
  currentMemberId: string;
  onSelectDay: (dayId: string) => void;
  onUpdateJournal: (dayId: string, patch: Partial<JournalEntry>, activity?: string) => void;
  onUploadPhoto?: (dataUrl: string) => Promise<string>;
  onToast: (text: string) => void;
}

export function JournalPage({
  trip,
  activeDayId,
  weather,
  currentMemberId,
  onSelectDay,
  onUpdateJournal,
  onUploadPhoto,
  onToast,
}: JournalPageProps) {
  const [mode, setMode] = useState<'daily' | 'memory'>('daily');
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [stickerTray, setStickerTray] = useState(false);
  const [aiKeywords, setAiKeywords] = useState('');
  const [aiTone, setAiTone] = useState<JournalTone>('温柔');
  const [aiDraft, setAiDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const day = trip.days.find((d) => d.id === activeDayId) || trip.days[0];
  const dayIndex = trip.days.findIndex((d) => d.id === day?.id);
  const entry = day?.journal;
  const dayWeather = day ? weatherForDate(weather, day.date, trip.cityCode) : null;

  useEffect(() => {
    if (!aiOpen) return;
    setAiDraft(generateJournalDraft({ trip, day, weather: dayWeather, keywords: aiKeywords, tone: aiTone, mood: entry?.mood }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiOpen, aiTone, day?.id]);

  const city = getCityByCode(trip.cityCode);
  const writtenCount = trip.days.filter((d) => d.journal.body.trim().length > 0).length;
  const totalSpent = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const member = trip.members.find((m) => m.id === currentMemberId) || trip.members[0];
  const allPhotos = useMemo(() => {
    const out: string[] = [];
    for (const d of trip.days) {
      for (const p of d.journal.photos) {
        if (!out.includes(p)) out.push(p);
      }
    }
    return out;
  }, [trip.days]);
  const bestJournal = useMemo(() => {
    const written = trip.days.filter((d) => d.journal.body.trim().length > 0);
    return written.sort((a, b) => b.journal.body.length - a.journal.body.length)[0];
  }, [trip.days]);

  if (!day || !entry) return null;

  const update = (patch: Partial<JournalEntry>) => onUpdateJournal(day.id, patch);

  const addPhoto = (photo: string) => {
    if (entry.photos.length >= 6) {
      onToast('一页最多贴 6 张照片，给文字留点呼吸感');
      return false;
    }
    update({ photos: [...entry.photos, photo] });
    return true;
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const data = await compressImageFile(file, 860, 0.72);
      let photo = data;
      if (onUploadPhoto) {
        try {
          photo = await onUploadPhoto(data);
        } catch (uploadErr) {
          console.warn('PixelTrip: 上传云端相册失败，退回本地保存', uploadErr);
          onToast('云端相册没传上去，照片先存在本机');
        }
      }
      if (addPhoto(photo)) {
        setPhotoPickerOpen(false);
        onToast(onUploadPhoto && photo !== data ? '照片已上传到云端相册，贴进手帐' : '照片已压成拍立得，贴进手帐');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : '图片处理失败');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const generateDraft = () => {
    setAiDraft(generateJournalDraft({ trip, day, weather: dayWeather, keywords: aiKeywords, tone: aiTone, mood: entry.mood }));
  };

  const applyDraft = (append: boolean) => {
    if (!aiDraft) return;
    const nextBody = append && entry.body.trim() ? `${entry.body.trim()}\n\n${aiDraft}` : aiDraft;
    onUpdateJournal(day.id, { body: nextBody }, `用橘皮起草了 Day ${dayIndex + 1} 的手帐`);
    setAiOpen(false);
    onToast(append ? '已追加到正文末尾' : '已填入正文，可以继续改');
  };

  const openAi = () => {
    setAiKeywords('');
    setAiTone('温柔');
    setAiDraft('');
    setAiOpen(true);
  };

  const memoryPhotos = allPhotos.slice(0, 4);
  const displayPhotos = memoryPhotos;

  return (
    <>
      <div className="page left-page journal-left">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">TRAVEL JOURNAL</span>
            <h2>旅行手帐</h2>
            <p>走的时候随手记一点，回来再翻，会感谢当时的自己。</p>
          </div>
        </div>

        <div className="view-toggle">
          <button className={mode === 'daily' ? 'active' : ''} onClick={() => setMode('daily')}>
            <PixelIcon name="book" size={14} /> 按天写
          </button>
          <button className={mode === 'memory' ? 'active' : ''} onClick={() => setMode('memory')}>
            <PixelIcon name="sparkle" size={14} /> 回忆册
          </button>
        </div>

        {mode === 'daily' ? (
          <>
            <div className="journal-progress-strip">
              <div>
                <small>手帐进度</small>
                <b>{writtenCount} / {trip.days.length} 篇</b>
              </div>
              <div className="pixel-progress">
                <span style={{ width: `${(writtenCount / Math.max(1, trip.days.length)) * 100}%`, background: '#E3B34F' }} />
              </div>
            </div>

            <div className="journal-day-list">
              {trip.days.map((d, i) => {
                const w = weatherForDate(weather, d.date, trip.cityCode);
                const j = d.journal;
                const hasText = j.body.trim().length > 0;
                const thumb = j.photos[0];
                return (
                  <button
                    key={d.id}
                    className={`journal-day-card ${d.id === day.id ? 'active' : ''}`}
                    onClick={() => {
                      onSelectDay(d.id);
                      setMode('daily');
                    }}
                  >
                    <div className="journal-day-num">
                      <small>DAY</small>
                      <strong>{i + 1}</strong>
                    </div>
                    <div className="journal-day-info">
                      <span className="journal-day-date">
                        {formatShort(d.date)} {weekday(d.date)} · {d.title}
                      </span>
                      <b>{j.title || (hasText ? '未命名的一页' : '这一页还没写')}</b>
                      <p>{hasText ? j.body.slice(0, 44) + (j.body.length > 44 ? '…' : '') : '点开，把今天贴进手帐里。'}</p>
                      <div className="journal-day-tags">
                        <span className={`mood-tag mood-${j.mood}`}>
                          <PixelIcon name={MOODS.find((m) => m.id === j.mood)?.icon || 'cloud'} size={12} /> {j.mood}
                        </span>
                        {w && (
                          <span className="weather-tag">
                            <WeatherIcon type={w.type} size={14} /> {w.tmax}°/{w.tmin}°
                          </span>
                        )}
                        {j.stickers.length > 0 && <span className="sticker-count">贴纸 ×{j.stickers.length}</span>}
                      </div>
                    </div>
                    <div className="journal-day-thumb">
                      {thumb ? (
                        isImageUrl(thumb) ? (
                          <img src={thumb} alt="" />
                        ) : (
                          <PixelArt name={thumb} size={58} />
                        )
                      ) : (
                        <span className="thumb-empty">
                          <PixelIcon name="camera" size={20} />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="journal-quote-card">
              <span className="quote-mark">“</span>
              <p>旅行手帐不需要写完所有细节，只写今天最想记住的那一秒。</p>
              <small>—— 橘皮猫的手帐哲学</small>
            </div>
          </>
        ) : (
          <div className="memory-left">
            <div className="memory-left-cover">
              <Tape color="#E3B34F" rotate={-3} width={86} style={{ top: 12, left: 20 }} />
              <span className="eyebrow">MEMORY BOOK</span>
              <h3>{trip.destination}回忆册</h3>
              <p>{formatDateRange(trip.startDate, trip.endDate)}</p>
              <div className="memory-left-art">
                <PixelArt name={memoryPhotos[0] && !isImageUrl(memoryPhotos[0]) ? memoryPhotos[0] : 'panda'} size={120} />
              </div>
            </div>
            <div className="memory-stat-list">
              <div>
                <PixelIcon name="calendar" size={16} />
                <span>一起走过</span>
                <b>{trip.days.length} 天 {trip.days.length - 1} 夜</b>
              </div>
              <div>
                <PixelIcon name="pin" size={16} />
                <span>贴下的地点</span>
                <b>{trip.days.reduce((a, d) => a + d.places.length, 0)} 站</b>
              </div>
              <div>
                <PixelIcon name="users" size={16} />
                <span>同行的人</span>
                <b>{trip.members.map((m) => m.name).join('、')}</b>
              </div>
              <div>
                <PixelIcon name="wallet" size={16} />
                <span>一起花掉</span>
                <b>{yuan(totalSpent)}</b>
              </div>
              <div>
                <PixelIcon name="book" size={16} />
                <span>写下的手帐</span>
                <b>{writtenCount} 篇</b>
              </div>
            </div>
            <button className="pixel-btn ghost" onClick={() => setMode('daily')}>
              <PixelIcon name="edit" size={14} /> 回去继续写
            </button>
          </div>
        )}
      </div>

      <div className="page right-page journal-right">
        {mode === 'memory' ? (
          <div className="memory-book">
            <Tape color="#E86A5A" rotate={3} width={110} style={{ top: 10, left: '42%' }} />
            <div className="memory-book-head">
              <span className="eyebrow">PIXELTRIP · MEMORY BOOK</span>
              <h2>{trip.destination}回忆册</h2>
              <p>{formatDateRange(trip.startDate, trip.endDate)} · {city.tagline}</p>
            </div>
            <div className="memory-book-stats">
              <span><b>{trip.days.length}</b> 天</span>
              <i />
              <span><b>{trip.days.reduce((a, d) => a + d.places.length, 0)}</b> 个地点</span>
              <i />
              <span><b>{trip.members.length}</b> 个人</span>
              <i />
              <span><b>{trip.expenses.length}</b> 笔花费</span>
            </div>
            {displayPhotos.length > 0 ? (
              <div className="memory-collage">
                {displayPhotos.map((p, i) => (
                  <div className={`memory-polaroid p-${i}`} key={`${p.slice(0, 12)}-${i}`}>
                    {isImageUrl(p) ? (
                      <img src={p} alt="旅途瞬间" />
                    ) : (
                      <PixelArt name={BUILTIN_SCENES.includes(p) ? p : 'camera'} size={132} />
                    )}
                    <span>{isImageUrl(p) ? '旅途瞬间' : builtinSceneLabel(p)}</span>
                  </div>
                ))}
                <div className="memory-note-card">
                  <Tape color="#7FA88B" rotate={-5} width={64} style={{ top: -10, left: 20 }} />
                  <small>本次旅程最想记住</small>
                  <p>
                    {bestJournal
                      ? bestJournal.journal.body.slice(0, 58) + (bestJournal.journal.body.length > 58 ? '…' : '')
                      : '还没写下最想记住的瞬间。'}
                  </p>
                  <div className="memory-note-sign">{bestJournal ? `—— ${formatShort(bestJournal.date)} 的手帐` : '—— 等你来写'}</div>
                </div>
              </div>
            ) : (
              <div className="empty-state-box">
                <PixelIcon name="image" size={30} />
                <h3>回忆册还没有照片</h3>
                <p>回到「按天写」，给手帐贴几张拍立得吧。</p>
              </div>
            )}
            <div className="memory-footer">
              <span className="memory-stamp">已装订 · {formatShort(trip.endDate)}</span>
              <span className="memory-scribble">愿每一次出发，都有被好好记住。</span>
            </div>
          </div>
        ) : (
          <div className="journal-sheet">
            <div className="journal-stickers-float" aria-hidden="true">
              {entry.stickers.map((s, i) => (
                <span key={`${s}-${i}`} className={`float-sticker fs-${i}`}>
                  <PixelIcon name={s} size={18} />
                </span>
              ))}
            </div>
            <Tape color="#E3B34F" rotate={-2} width={96} style={{ top: -8, left: 34 }} />

            <div className="journal-sheet-head">
              <div>
                <span className="eyebrow">DAY {String(dayIndex + 1).padStart(2, '0')} · {formatCN(day.date)} {weekday(day.date)}</span>
                <div className="journal-weather-line">
                  {dayWeather ? (
                    <>
                      <WeatherIcon type={dayWeather.type} size={18} />
                      <span>{dayWeather.label} {dayWeather.tmin}–{dayWeather.tmax}°C</span>
                      <small>{weatherTip(dayWeather)}</small>
                    </>
                  ) : (
                    <>
                      <PixelIcon name="calendar" size={16} />
                      <span>{seasonalClothing(Number(day.date.split('-')[1]), trip.cityCode)}</span>
                    </>
                  )}
                </div>
              </div>
              <button className="pixel-btn small ai-write-btn" onClick={openAi}>
                <PixelIcon name="sparkle" size={14} /> AI 帮我写
              </button>
            </div>

            <input
              className="journal-title-input"
              value={entry.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder="给今天起个标题…"
              aria-label="手帐标题"
              maxLength={40}
            />

            <div className="journal-mood-row">
              <span className="mood-label">今天的心情</span>
              <div className="mood-options">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    className={`mood-btn ${entry.mood === m.id ? 'active' : ''}`}
                    style={entry.mood === m.id ? { background: m.color } : undefined}
                    onClick={() => update({ mood: m.id })}
                  >
                    <PixelIcon name={m.icon} size={14} /> {m.id}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              className="journal-textarea"
              value={entry.body}
              onChange={(e) => update({ body: e.target.value })}
              placeholder={'今天发生了什么？\n写下最想记住的一个瞬间、一句话，或者一碗好吃的面…'}
              aria-label="手帐正文"
              rows={10}
            />

            <div className="journal-photo-section">
              <div className="journal-subhead">
                <SectionLabel>今天的拍立得</SectionLabel>
                <button className="text-link" onClick={() => setPhotoPickerOpen(true)}>
                  <PixelIcon name="plus" size={13} /> 贴一张照片
                </button>
              </div>
              {entry.photos.length ? (
                <div className="polaroid-row">
                  {entry.photos.map((p, i) => (
                    <div className={`polaroid ${i % 2 === 0 ? 'tilt-l' : 'tilt-r'}`} key={`${p.slice(0, 16)}-${i}`}>
                      <Tape color={i % 2 === 0 ? '#F3B2AE' : '#A9C8A0'} rotate={i % 2 === 0 ? -4 : 3} width={42} style={{ top: -9, left: '50%', marginLeft: -21 }} />
                      <div className="polaroid-img">
                        {isImageUrl(p) ? (
                          <img src={p} alt="手帐照片" />
                        ) : (
                          <PixelArt name={BUILTIN_SCENES.includes(p) ? p : 'camera'} size={108} />
                        )}
                      </div>
                      <div className="polaroid-cap">
                        <span>{isImageUrl(p) ? '旅途瞬间' : builtinSceneLabel(p)}</span>
                        <button
                          onClick={() => update({ photos: entry.photos.filter((_, idx) => idx !== i) })}
                          aria-label="移除照片"
                        >
                          <PixelIcon name="close" size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <button className="empty-photo-slot" onClick={() => setPhotoPickerOpen(true)}>
                  <PixelIcon name="camera" size={24} />
                  <span>点这里贴一张拍立得</span>
                </button>
              )}
            </div>

            <div className="journal-toolbar">
              <div className="sticker-picker">
                <button className={`pixel-btn small ${stickerTray ? 'primary' : 'ghost'}`} onClick={() => setStickerTray((v) => !v)}>
                  <PixelIcon name="heart" size={14} /> 贴纸 {entry.stickers.length > 0 ? `(${entry.stickers.length})` : ''}
                </button>
                {stickerTray && (
                  <div className="sticker-tray">
                    {STICKERS.map((s, i) => {
                      const active = entry.stickers.includes(s);
                      return (
                        <button
                          key={s}
                          className={`sticker-choice sc-${i % 4} ${active ? 'active' : ''}`}
                          onClick={() => {
                            if (active) update({ stickers: entry.stickers.filter((x) => x !== s) });
                            else if (entry.stickers.length >= 6) onToast('一页最多贴 6 枚贴纸，留点空白更好看');
                            else update({ stickers: [...entry.stickers, s] });
                          }}
                          aria-label={active ? `移除贴纸 ${s}` : `添加贴纸 ${s}`}
                          title={active ? '再点一次取下' : '贴到这一页'}
                        >
                          <PixelIcon name={s} size={17} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <span className="journal-autosave">
                最后编辑：{member?.name} · 自动保存 · {entry.body.length} 字
              </span>
            </div>
          </div>
        )}
      </div>

      <Modal open={photoPickerOpen} title="贴一张拍立得" eyebrow="ADD A PHOTO" onClose={() => setPhotoPickerOpen(false)} size="lg">
        <div className="photo-picker">
          <div className="photo-picker-grid">
            {BUILTIN_SCENES.map((s) => (
              <button
                key={s}
                className="photo-pick-item"
                onClick={() => {
                  if (addPhoto(s)) {
                    setPhotoPickerOpen(false);
                    onToast('拍立得已贴进这一页');
                  }
                }}
              >
                <PixelArt name={s} size={92} />
                <span>{builtinSceneLabel(s)}</span>
              </button>
            ))}
          </div>
          <div className="photo-upload-box">
            <div>
              <b>或者上传你的照片</b>
              <p>{onUploadPhoto ? '会自动压缩后上传到云端相册，同行的朋友也能看到。' : '会自动压缩成适合手帐的大小，只保存在这台设备上。'}</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
              }}
            />
            <button className="pixel-btn primary" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <PixelIcon name="image" size={15} /> {uploading ? '正在压成拍立得…' : '选择照片'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={aiOpen} title="橘皮帮你写手帐" eyebrow="AI JOURNAL ASSIST" onClose={() => setAiOpen(false)} size="lg">
        <div className="ai-journal-form">
          <label className="field">
            <span>今天的关键词（可选）</span>
            <textarea
              rows={2}
              value={aiKeywords}
              onChange={(e) => setAiKeywords(e.target.value)}
              placeholder="例如：熊猫啃竹子、红墙、冰粉、走了两万步…"
            />
          </label>
          <div className="tone-row">
            <span>想要什么语气？</span>
            {TONES.map((t) => (
              <button key={t} className={`tone-chip ${aiTone === t ? 'active' : ''}`} onClick={() => setAiTone(t)}>
                {t}
              </button>
            ))}
            <button className="pixel-btn small ghost" onClick={generateDraft}>
              <PixelIcon name="refresh" size={13} /> 换一版
            </button>
          </div>
          <div className="draft-paper">
            <span className="draft-label">草稿 · 可以随意修改</span>
            <p>{aiDraft || '点「换一版」让橘皮写一段…'}</p>
          </div>
          <p className="field-hint">
            橘皮会结合当天行程、天气和关键词来写。填入后正文还可以继续编辑；如果已有内容，可选择追加而不是替换。
          </p>
          <div className="form-actions">
            <button className="pixel-btn ghost" onClick={() => setAiOpen(false)}>
              先不用
            </button>
            {entry.body.trim() && (
              <button className="pixel-btn" onClick={() => applyDraft(true)}>
                追加到末尾
              </button>
            )}
            <button className="pixel-btn primary" disabled={!aiDraft} onClick={() => applyDraft(false)}>
              <PixelIcon name="check" size={15} /> 填入正文
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
