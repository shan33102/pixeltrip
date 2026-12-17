import { useEffect, useState } from 'react';
import type { AISettings } from '../types';
import { callAI, hasAI, readError } from '../lib/assistant';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AISettings;
  onSave: (settings: AISettings) => void;
  onResetData: () => void;
  onToast: (text: string) => void;
}

export function SettingsModal({ open, onClose, settings, onSave, onResetData, onToast }: SettingsModalProps) {
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [model, setModel] = useState(settings.model);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (open) {
      setBaseUrl(settings.baseUrl);
      setModel(settings.model);
      setApiKey(settings.apiKey);
      setShowKey(false);
      setTestResult(null);
      setConfirmReset(false);
    }
  }, [open, settings]);

  const draft: AISettings = { baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim() };
  const ready = hasAI(draft);

  const save = () => {
    onSave(draft);
    onToast(ready ? 'AI 配置已保存到这台设备' : '已切换为本地演示模式');
    onClose();
  };

  const test = async () => {
    if (!ready) {
      setTestResult({ ok: false, text: '请先把 Base URL、Model 和 API Key 填完整。' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await callAI(draft, [{ role: 'user', content: '只回复四个字：连接成功' }]);
      setTestResult({ ok: true, text: `接口回复：${reply.slice(0, 60)}` });
    } catch (err) {
      setTestResult({ ok: false, text: readError(err) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Modal open={open} title="设置与小助手" eyebrow="SETTINGS" onClose={onClose} size="lg">
      <div className="settings-body">
        <section className="settings-section">
          <div className="settings-head">
            <div>
              <h4>橘皮的大脑 · AI 接口</h4>
              <p>不填也能用：默认是本地演示模式，所有 AI 功能都有规则生成的可用结果。</p>
            </div>
            <span className={`mode-badge ${settings.apiKey && settings.model ? 'live' : ''}`}>
              {settings.apiKey && settings.model ? '已配置' : '演示模式'}
            </span>
          </div>

          <div className="field-row">
            <label className="field grow">
              <span>Base URL（OpenAI 兼容）</span>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://ark.cn-beijing.volces.com/api/v3" />
            </label>
            <label className="field model-field">
              <span>Model</span>
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="例如 doubao-xxx" />
            </label>
          </div>
          <label className="field">
            <span>API Key</span>
            <div className="key-input-wrap">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-...（只保存在本机浏览器）"
                autoComplete="off"
              />
              <button type="button" className="icon-btn" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? '隐藏 Key' : '显示 Key'}>
                <PixelIcon name={showKey ? 'eye' : 'lock'} size={16} />
              </button>
            </div>
          </label>
          <p className="field-hint">
            默认 Base URL 填的是火山方舟的 OpenAI 兼容地址，Model 请填你开通的豆包模型 ID。前端直连可能遇到浏览器跨域限制，正式上线建议通过自己的后端转发，避免 Key 暴露。
          </p>

          <div className="settings-actions">
            <button className="pixel-btn ghost small" onClick={test} disabled={testing}>
              <PixelIcon name="refresh" size={13} /> {testing ? '正在测试连接…' : '测试连接'}
            </button>
            <span className="field-hint inline">保存后，橘皮会优先调用真实接口；调用失败会自动退回本地演示回答。</span>
          </div>
          {testResult && (
            <div className={`test-result ${testResult.ok ? 'ok' : 'bad'}`}>
              <PixelIcon name={testResult.ok ? 'check' : 'info'} size={14} /> {testResult.text}
            </div>
          )}
        </section>

        <section className="settings-section">
          <div className="settings-head">
            <div>
              <h4>数据与演示</h4>
              <p>旅程、手帐、账本、行李和设置都保存在这台设备的浏览器里，不会自动上传。</p>
            </div>
          </div>
          <div className="reset-row">
            {confirmReset ? (
              <>
                <span className="reset-warning">确认重置为示例旅程？这台设备上的所有修改会被清空。</span>
                <button
                  className="pixel-btn danger small"
                  onClick={() => {
                    onResetData();
                    setConfirmReset(false);
                    onClose();
                    onToast('已恢复为示例旅程');
                  }}
                >
                  确认重置
                </button>
                <button className="pixel-btn ghost small" onClick={() => setConfirmReset(false)}>
                  取消
                </button>
              </>
            ) : (
              <>
                <span className="field-hint">如果想重新体验完整的成都示例，可以重置数据。</span>
                <button className="pixel-btn ghost small" onClick={() => setConfirmReset(true)}>
                  <PixelIcon name="undo" size={13} /> 恢复示例数据
                </button>
              </>
            )}
          </div>
        </section>

        <section className="settings-section about-section">
          <h4>关于 PixelTrip</h4>
          <p>
            一本会规划、会算账、会写回忆的像素旅行手帐。天气来自 Open-Meteo，地图为根据经纬度绘制的像素示意图，导航跳转高德地图；协作是本地演示，可切换成员体验共同编辑。
          </p>
        </section>

        <div className="form-actions">
          <button className="pixel-btn ghost" onClick={onClose}>
            取消
          </button>
          <button className="pixel-btn primary" onClick={save}>
            <PixelIcon name="check" size={15} /> 保存设置
          </button>
        </div>
      </div>
    </Modal>
  );
}
