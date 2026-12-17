import { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import QRCode from 'qrcode';
import type { ShareOptions, Trip, WeatherState } from '../types';
import { formatShort } from '../lib/date';
import { yuan } from '../lib/money';
import { buildShareCaption } from '../lib/assistant';
import { PixelIcon } from '../components/PixelIcon';
import { SharePoster } from '../components/SharePoster';
import { SectionLabel } from '../components/Atoms';

const DEFAULT_OPTIONS: ShareOptions = {
  cover: true,
  map: true,
  itinerary: true,
  weather: true,
  packing: false,
  ledger: true,
  journal: true,
  tips: true,
  template: 'card',
};

interface SharePageProps {
  trip: Trip;
  weather: WeatherState;
  onToast: (text: string) => void;
}

export function SharePage({ trip, weather, onToast }: SharePageProps) {
  const [options, setOptions] = useState<ShareOptions>(DEFAULT_OPTIONS);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [exporting, setExporting] = useState(false);
  const [scale, setScale] = useState(1);
  const [posterHeight, setPosterHeight] = useState(600);
  const posterRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  const shareUrl = useMemo(() => {
    const base =
      window.location.origin && window.location.origin !== 'null'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://pixeltrip.local/';
    return `${base}#join=${trip.inviteCode}`;
  }, [trip.inviteCode]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#3B3228', light: '#F7EFD8' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  useEffect(() => {
    const measure = () => {
      const avail = viewportRef.current?.clientWidth || 420;
      const s = Math.min(1, avail / 420);
      setScale(s);
      setPosterHeight(posterRef.current?.offsetHeight || 600);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (viewportRef.current) ro.observe(viewportRef.current);
    if (posterRef.current) ro.observe(posterRef.current);
    const fontReady = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fontReady) fontReady.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [options, trip, weather, qrDataUrl]);

  const total = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const written = trip.days.filter((d) => d.journal.body.trim().length > 0).length;
  const packingChecked = trip.packing.filter((p) => p.checked).length;

  const toggle = (key: keyof Omit<ShareOptions, 'template'>) => {
    setOptions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const anyOn = (['cover', 'map', 'itinerary', 'weather', 'packing', 'ledger', 'journal', 'tips'] as const).some((k) => next[k]);
      if (!anyOn) {
        onToast('至少留一个模块，海报才不会变成白纸');
        return prev;
      }
      return next;
    });
  };

  const download = async () => {
    const node = posterRef.current;
    if (!node) return;
    setExporting(true);
    try {
      const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
      if (fonts) await fonts.ready;
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: '#F7EFD8',
        width: 420,
        height: node.offsetHeight,
      });
      const a = document.createElement('a');
      a.download = `${trip.destination}-像素旅记-${options.template === 'card' ? '手帐卡片' : '攻略长图'}.png`;
      a.href = dataUrl;
      a.click();
      onToast('海报已导出为 2x 高清 PNG');
    } catch (err) {
      console.error(err);
      onToast('导出失败了，可能是图片跨域或浏览器限制，换一张照片再试试');
    } finally {
      setExporting(false);
    }
  };

  const copyCaption = async () => {
    const text = buildShareCaption(trip);
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      onToast('分享文案已复制，可以直接发朋友圈');
    } catch {
      onToast('复制失败，请手动选中文案复制');
    }
  };

  const OPTION_ROWS: Array<{ key: keyof Omit<ShareOptions, 'template'>; icon: string; title: string; desc: string; color: string }> = [
    { key: 'cover', icon: 'book', title: '封面与标题', desc: `${trip.destination} · ${formatShort(trip.startDate)}–${formatShort(trip.endDate)}`, color: '#E86A5A' },
    { key: 'map', icon: 'map', title: '路线地图', desc: '全部点位与连线', color: '#7FA88B' },
    { key: 'itinerary', icon: 'calendar', title: '每日行程', desc: `${trip.days.reduce((a, d) => a + d.places.length, 0)} 个地点`, color: '#E3B34F' },
    { key: 'weather', icon: 'sun', title: '那几天的天气', desc: `${trip.days.length} 天预报 / 季节参考`, color: '#7FB5D6' },
    { key: 'journal', icon: 'camera', title: '手帐摘录', desc: `${written} 篇已写`, color: '#E58FA6' },
    { key: 'ledger', icon: 'wallet', title: '账本摘要', desc: `总支出 ${yuan(total)}`, color: '#9C8FC4' },
    { key: 'packing', icon: 'suitcase', title: '行李进度', desc: `${packingChecked} / ${trip.packing.length} 件已打包`, color: '#7FA88B' },
    { key: 'tips', icon: 'sparkle', title: '橘皮小贴士', desc: '挑 2 条最实用的', color: '#D48B4A' },
  ];

  return (
    <>
      <div className="page left-page share-left">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">SHARE AS A POSTER</span>
            <h2>分享我的手帐</h2>
            <p>勾选你想展示的内容，生成一张漂漂亮亮的旅行攻略图。</p>
          </div>
        </div>

        <div className="share-template-row">
          <button
            className={`template-card ${options.template === 'card' ? 'active' : ''}`}
            onClick={() => setOptions((p) => ({ ...p, template: 'card' }))}
          >
            <span className="template-shape card" />
            <div>
              <b>竖版手帐卡片</b>
              <small>约 3:4 · 适合朋友圈 / 小红书封面</small>
            </div>
          </button>
          <button
            className={`template-card ${options.template === 'long' ? 'active' : ''}`}
            onClick={() => setOptions((p) => ({ ...p, template: 'long' }))}
          >
            <span className="template-shape long" />
            <div>
              <b>攻略长图</b>
              <small>内容更全 · 适合发给同行朋友</small>
            </div>
          </button>
        </div>

        <div className="share-options-head">
          <SectionLabel color="#E86A5A">放进海报的内容</SectionLabel>
          <span className="muted-small">{OPTION_ROWS.filter((r) => options[r.key]).length} / {OPTION_ROWS.length} 项</span>
        </div>

        <div className="share-option-list">
          {OPTION_ROWS.map((row) => {
            const active = options[row.key];
            return (
              <button key={row.key} className={`share-option ${active ? 'active' : ''}`} onClick={() => toggle(row.key)}>
                <span className={`pixel-checkbox big ${active ? 'checked' : ''}`}>{active && <PixelIcon name="check" size={14} />}</span>
                <span className="share-option-icon" style={{ background: row.color }}>
                  <PixelIcon name={row.icon} size={16} />
                </span>
                <span className="share-option-text">
                  <b>{row.title}</b>
                  <small>{row.desc}</small>
                </span>
                <PixelIcon name="chevronRight" size={14} style={{ opacity: active ? 0.9 : 0.25 }} />
              </button>
            );
          })}
        </div>

        <div className="share-actions">
          <button className="pixel-btn primary big" disabled={exporting} onClick={download}>
            <PixelIcon name="download" size={17} /> {exporting ? '正在生成 2x 高清图…' : '生成并下载 PNG'}
          </button>
          <button className="pixel-btn ghost" onClick={copyCaption}>
            <PixelIcon name="copy" size={15} /> 复制分享文案
          </button>
        </div>

        <div className="share-note">
          <PixelIcon name="info" size={14} />
          <span>分享图在本机生成，不会上传照片；2x 导出约 840px 宽。若使用上传照片，请确保图片同源，避免浏览器跨域空白。</span>
        </div>
      </div>

      <div className="page right-page share-right">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">LIVE PREVIEW</span>
            <h2>海报预览</h2>
            <p>{options.template === 'card' ? '竖版卡片会随勾选内容自动长高，不会把文字裁掉。' : '长图会完整展开所有勾选的模块。'}</p>
          </div>
          <span className="preview-badge">实时预览</span>
        </div>

        <div className="poster-preview-scroll">
          <div className="poster-viewport" ref={viewportRef}>
            <div className="poster-scale-box" style={{ width: Math.round(420 * scale), height: Math.round(posterHeight * scale) }}>
              <div className="poster-scale-inner" style={{ transform: `scale(${scale})` }}>
                <SharePoster ref={posterRef} trip={trip} options={options} weather={weather} qrDataUrl={qrDataUrl} shareUrl={shareUrl} />
              </div>
            </div>
          </div>
        </div>

        <div className="page-footnote">
          <span>扫码或输入邀请码 {trip.inviteCode} 可进入协作演示</span>
          <span>导出尺寸：840 × {Math.round(posterHeight * 2)} px</span>
        </div>
      </div>
    </>
  );
}
