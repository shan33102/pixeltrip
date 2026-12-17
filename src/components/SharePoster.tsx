import { forwardRef } from 'react';
import type { ShareOptions, Trip, WeatherState } from '../types';
import { getCityByCode } from '../data/cities';
import { formatDateRange, formatShort, weekday } from '../lib/date';
import { yuan } from '../lib/money';
import { generateTips } from '../lib/assistant';
import { isImageUrl } from '../lib/image';
import { weatherForDate } from '../lib/weather';
import { CoverScene, PixelAvatar, Tape, WeatherIcon, themeOf } from './Atoms';
import { PixelArt, BUILTIN_SCENES, builtinSceneLabel } from './PixelArt';
import { PixelIcon, EXPENSE_CATEGORY_COLOR, EXPENSE_CATEGORY_ICON } from './PixelIcon';
import { PixelMap, DAY_COLORS } from './PixelMap';

interface SharePosterProps {
  trip: Trip;
  options: ShareOptions;
  weather: WeatherState;
  qrDataUrl: string;
  shareUrl: string;
}

export const SharePoster = forwardRef<HTMLDivElement, SharePosterProps>(function SharePoster(
  { trip, options, weather, qrDataUrl },
  ref,
) {
  const theme = themeOf(trip.cover);
  const city = getCityByCode(trip.cityCode);
  const isCard = options.template === 'card';
  const total = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const perPerson = Math.round(total / Math.max(1, trip.members.length));
  const budgetPct = Math.min(100, Math.round((total / Math.max(1, trip.budgetCents)) * 100));
  const packingTotal = trip.packing.length;
  const packingChecked = trip.packing.filter((p) => p.checked).length;
  const packingPct = packingTotal ? Math.round((packingChecked / packingTotal) * 100) : 0;
  const written = trip.days.filter((d) => d.journal.body.trim().length > 0);
  const bestJournal = [...written].sort((a, b) => b.journal.body.length - a.journal.body.length)[0];
  const firstDay = trip.days[0];
  const firstWeather = firstDay ? weatherForDate(weather, firstDay.date, trip.cityCode) : null;
  const tips = firstDay ? generateTips(trip, firstDay, firstWeather, 0).slice(0, 2) : [];
  const categoryRows = ['餐饮', '住宿', '门票', '交通', '购物', '其他']
    .map((c) => ({
      category: c,
      cents: trip.expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amountCents, 0),
    }))
    .filter((c) => c.cents > 0)
    .sort((a, b) => b.cents - a.cents)
    .slice(0, 3);
  const allPhotos = trip.days.flatMap((d) => d.journal.photos);
  const coverPhoto = allPhotos.find((p) => isImageUrl(p)) || allPhotos.find((p) => BUILTIN_SCENES.includes(p)) || '';
  const journalQuote = bestJournal?.journal.body.trim() || '';
  const quoteLimit = isCard ? 92 : 180;

  return (
    <div className={`share-poster ${isCard ? 'poster-card' : 'poster-long'}`} ref={ref}>
      <div className="poster-grid-bg" />
      <div className="poster-inner">
        <div className="poster-topline">
          <span>PIXELTRIP · TRAVEL JOURNAL</span>
          <span>NO. {String(trip.days.length).padStart(2, '0')}</span>
        </div>

        {options.cover && (
          <div className="poster-cover" style={{ background: theme.soft }}>
            <Tape color={theme.color} rotate={-4} width={72} style={{ top: -12, left: 26 }} />
            <div className="poster-cover-copy">
              <span className="poster-latin" style={{ color: theme.deep }}>{city.latin}</span>
              <h1>{trip.destination}</h1>
              <h2>{trip.title}</h2>
              <p>{formatDateRange(trip.startDate, trip.endDate)}</p>
              <div className="poster-cover-meta">
                <span>{trip.days.length} 天 {trip.days.length - 1} 夜</span>
                <span>{trip.members.length} 人同行</span>
                <span>{trip.days.reduce((a, d) => a + d.places.length, 0)} 站</span>
              </div>
            </div>
            <div className="poster-cover-art">
              {coverPhoto && isImageUrl(coverPhoto) ? (
                <img src={coverPhoto} alt="" />
              ) : (
                <PixelArt name={coverPhoto || 'skyline'} size={150} />
              )}
            </div>
            <span className="poster-stamp" style={{ color: theme.deep, borderColor: theme.deep }}>出发</span>
          </div>
        )}

        {options.map && (
          <div className="poster-section poster-map-section">
            <div className="poster-section-head">
              <span className="poster-kicker">ROUTE MAP</span>
              <h3>把点连起来，就是我们的路线</h3>
            </div>
            <div className="poster-map-wrap">
              <PixelMap trip={trip} dayFilter="all" mode="transit" compact showPopup={false} />
            </div>
            <div className="poster-map-legend">
              {trip.days.map((d, i) => (
                <span key={d.id}>
                  <i style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />
                  D{i + 1} {formatShort(d.date)}
                </span>
              ))}
            </div>
          </div>
        )}

        {options.itinerary && (
          <div className="poster-section">
            <div className="poster-section-head">
              <span className="poster-kicker">ITINERARY</span>
              <h3>每天去哪儿</h3>
            </div>
            <div className="poster-days">
              {trip.days.map((d, di) => (
                <div className="poster-day" key={d.id}>
                  <div className="poster-day-head">
                    <b style={{ background: DAY_COLORS[di % DAY_COLORS.length] }}>D{di + 1}</b>
                    <span>{formatShort(d.date)} {weekday(d.date)}</span>
                    <strong>{d.title}</strong>
                  </div>
                  <div className="poster-day-places">
                    {d.places.length ? (
                      d.places.map((p, pi) => (
                        <span key={p.id}>
                          <i>{pi + 1}</i>
                          {p.name}
                          <small>{p.startTime}</small>
                        </span>
                      ))
                    ) : (
                      <em>这一天留给偶遇</em>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {options.weather && (
          <div className="poster-section">
            <div className="poster-section-head">
              <span className="poster-kicker">WEATHER</span>
              <h3>那几天的天气</h3>
            </div>
            <div className="poster-weather-row">
              {trip.days.map((d) => {
                const w = weatherForDate(weather, d.date, trip.cityCode);
                return (
                  <div className="poster-weather-cell" key={d.id}>
                    <span>{formatShort(d.date)}</span>
                    {w ? (
                      <>
                        <WeatherIcon type={w.type} size={26} />
                        <b>{w.tmax}° / {w.tmin}°</b>
                        <small>{w.label} · 降水 {w.rain}%</small>
                      </>
                    ) : (
                      <>
                        <PixelIcon name="calendar" size={24} />
                        <b>季节参考</b>
                        <small>出行前再查预报</small>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {options.journal && (
          <div className="poster-section poster-journal-section">
            <div className="poster-section-head">
              <span className="poster-kicker">MEMORY</span>
              <h3>手帐里最想记住的一页</h3>
            </div>
            {bestJournal ? (
              <div className="poster-journal-card">
                <Tape color="#F3B2AE" rotate={-3} width={60} style={{ top: -10, left: 22 }} />
                <div className="poster-journal-meta">
                  <span>DAY {trip.days.findIndex((d) => d.id === bestJournal.id) + 1} · {formatShort(bestJournal.date)}</span>
                  <b>{bestJournal.journal.title || '未命名的一页'}</b>
                </div>
                <p>
                  {journalQuote.length > quoteLimit ? `${journalQuote.slice(0, quoteLimit)}……` : journalQuote}
                </p>
                <div className="poster-journal-stickers">
                  {bestJournal.journal.stickers.slice(0, 3).map((s, i) => (
                    <span key={`${s}-${i}`}>
                      <PixelIcon name={s} size={14} />
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="poster-journal-card empty">
                <p>这一程的手帐还没写完，留一页空白给下一次出发。</p>
              </div>
            )}
          </div>
        )}

        {(options.ledger || options.packing) && (
          <div className="poster-two-col">
            {options.ledger && (
              <div className="poster-section poster-mini-section">
                <div className="poster-section-head">
                  <span className="poster-kicker">LEDGER</span>
                  <h3>旅费小账本</h3>
                </div>
                <div className="poster-ledger-total">
                  <small>总支出</small>
                  <strong>{yuan(total)}</strong>
                  <span>人均 {yuan(perPerson)}</span>
                </div>
                <div className="pixel-progress poster-progress">
                  <span style={{ width: `${budgetPct}%`, background: budgetPct > 95 ? '#E86A5A' : '#7FA88B' }} />
                </div>
                <div className="poster-packing-meta">
                  <span>预算 {yuan(trip.budgetCents)}</span>
                  <span>已用 {budgetPct}%</span>
                </div>
                <div className="poster-cat-list">
                  {categoryRows.map((c) => (
                    <div key={c.category}>
                      <PixelIcon name={EXPENSE_CATEGORY_ICON[c.category]} size={13} style={{ color: EXPENSE_CATEGORY_COLOR[c.category] }} />
                      <span>{c.category}</span>
                      <b>{yuan(c.cents)}</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {options.packing && (
              <div className="poster-section poster-mini-section">
                <div className="poster-section-head">
                  <span className="poster-kicker">PACKING</span>
                  <h3>行李打包进度</h3>
                </div>
                <div className="poster-packing-big">
                  <strong>{packingPct}%</strong>
                  <span>{packingChecked} / {packingTotal} 件已装</span>
                </div>
                <div className="pixel-progress poster-progress">
                  <span style={{ width: `${packingPct}%`, background: '#E3B34F' }} />
                </div>
                <div className="poster-packing-list">
                  {trip.packing.filter((p) => !p.checked).slice(0, isCard ? 4 : 6).map((p) => (
                    <span key={p.id}>□ {p.name}</span>
                  ))}
                  {packingTotal === 0 && <span>清单还没生成</span>}
                </div>
              </div>
            )}
          </div>
        )}

        {options.tips && tips.length > 0 && (
          <div className="poster-section poster-tips-section">
            <div className="poster-section-head">
              <span className="poster-kicker">TIPS FROM JUPI</span>
              <h3>橘皮的小贴士</h3>
            </div>
            {tips.map((t, i) => (
              <div className="poster-tip" key={i}>
                <span>{t.category}</span>
                <p>{t.text}</p>
              </div>
            ))}
          </div>
        )}

        <div className="poster-footer">
          <div className="poster-qr">
            {qrDataUrl ? <img src={qrDataUrl} alt="分享二维码" /> : <PixelIcon name="qr" size={44} />}
          </div>
          <div className="poster-footer-copy">
            <b>扫码一起编辑这趟旅程</b>
            <span>邀请码 · {trip.inviteCode}</span>
            <small>PIXELTRIP 像素旅记 · 把旅程贴进手帐里</small>
          </div>
          <div className="poster-footer-stamp">
            <span>PIXEL</span>
            <span>JOURNAL</span>
          </div>
        </div>
      </div>
    </div>
  );
});
