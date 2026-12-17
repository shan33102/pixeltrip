import { useEffect, useRef, useState } from 'react';
import type { AISettings, Day, Trip, WeatherDay, WeatherState } from '../types';
import { answerLocally, askCat, hasAI, readError, type ChatReply } from '../lib/assistant';
import { formatShort, weekday } from '../lib/date';
import { PixelCat } from './Atoms';
import { PixelIcon } from './PixelIcon';
import { uid } from '../lib/storage';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  action?: ChatReply['action'];
  note?: string;
}

interface AiDrawerProps {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  day: Day;
  dayWeather: WeatherDay | null;
  weatherState: WeatherState;
  settings: AISettings;
  onAction: (action: NonNullable<ChatReply['action']>) => void;
}

const QUICK_PROMPTS = ['今天怎么排更顺路', '明天天气怎么样', '附近有什么好吃的', '帮我写今日手帐'];

export function AiDrawer({ open, onClose, trip, day, dayWeather, weatherState, settings, onAction }: AiDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const aiOn = hasAI(settings);

  const greeting = (): ChatMessage => ({
    id: uid('msg'),
    role: 'assistant',
    text: `喵，我是橘皮。现在陪你逛 ${trip.destination} 的 ${formatShort(day.date)}「${day.title}」。想排路线、看天气、找吃的，还是写一段今日手帐？`,
  });

  useEffect(() => {
    setMessages([greeting()]);
    setInput('');
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60);
      return () => window.clearTimeout(timer);
    }
  }, [open, messages, loading]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const send = async (raw?: string) => {
    const question = (raw ?? input).trim();
    if (!question || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { id: uid('msg'), role: 'user', text: question }]);
    setLoading(true);

    const local = answerLocally(question, trip, day, weatherState);
    try {
      if (aiOn) {
        const reply = await askCat(settings, question, trip, day, dayWeather);
        setMessages((prev) => [...prev, { id: uid('msg'), role: 'assistant', text: reply }]);
      } else {
        await new Promise((resolve) => window.setTimeout(resolve, 320));
        setMessages((prev) => [...prev, { id: uid('msg'), role: 'assistant', text: local.text, action: local.action }]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: uid('msg'),
          role: 'assistant',
          text: local.text,
          action: local.action,
          note: `AI 接口没连上：${readError(err)}。先用本地演示回答你。`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`ai-drawer-layer ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="ai-drawer-overlay" onClick={onClose} />
      <aside className={`ai-drawer ${open ? 'open' : ''}`} role="dialog" aria-label="橘皮 AI 旅伴" aria-modal="true">
        <div className="ai-drawer-head">
          <div className="ai-cat-avatar">
            <PixelCat size={50} />
          </div>
          <div className="ai-drawer-title">
            <span className="eyebrow">JUPI · PIXEL COMPANION</span>
            <h3>橘皮</h3>
            <p>
              <i className={`status-dot ${aiOn ? 'live' : ''}`} />
              {aiOn ? `已连接 · ${settings.model}` : '本地演示模式 · 无需 Key'}
            </p>
          </div>
          <button className="icon-btn ai-close" onClick={onClose} aria-label="关闭 AI 抽屉">
            <PixelIcon name="close" size={18} />
          </button>
        </div>

        <div className="ai-context-bar">
          <span>
            <PixelIcon name="book" size={13} /> {formatShort(day.date)} {weekday(day.date)} · {day.title}
          </span>
          <span>{dayWeather ? `${dayWeather.label} ${dayWeather.tmin}–${dayWeather.tmax}°C` : '季节参考'}</span>
        </div>

        <div className="ai-messages">
          {messages.map((m) => (
            <div key={m.id} className={`ai-msg ${m.role}`}>
              {m.role === 'assistant' && (
                <div className="ai-msg-avatar">
                  <PixelCat size={28} />
                </div>
              )}
              <div className="ai-bubble-wrap">
                <div className="ai-bubble">
                  {m.text.split('\n').map((line, i) => (
                    <p key={i}>{line || '\u00a0'}</p>
                  ))}
                </div>
                {m.note && (
                  <div className="ai-note">
                    <PixelIcon name="info" size={12} /> {m.note}
                  </div>
                )}
                {m.action && (
                  <button
                    className="pixel-btn small primary ai-action-btn"
                    onClick={() => onAction(m.action!)}
                  >
                    {m.action.label} <PixelIcon name="arrowRight" size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="ai-msg assistant">
              <div className="ai-msg-avatar">
                <PixelCat size={28} />
              </div>
              <div className="ai-bubble typing-bubble">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="ai-quick-row">
          {QUICK_PROMPTS.map((q) => (
            <button key={q} className="ai-quick-chip" disabled={loading} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>

        <div className="ai-input-row">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) send();
            }}
            placeholder="问橘皮：今天怎么走更顺路？"
            aria-label="向橘皮提问"
            disabled={loading}
          />
          <button className="ai-send-btn" onClick={() => send()} disabled={loading || !input.trim()} aria-label="发送">
            <PixelIcon name="send" size={18} />
          </button>
        </div>
        <div className="ai-footnote">回答由本地规则或你配置的 AI 生成；门票、营业时间等请以官方为准。</div>
      </aside>
    </div>
  );
}
