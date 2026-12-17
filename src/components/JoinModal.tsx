import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';

interface JoinModalProps {
  open: boolean;
  code: string;
  onClose: () => void;
  onJoin: (name: string) => Promise<string | null>;
}

/** 打开邀请链接（#join=邀请码）时，让朋友填个昵称再成为同行成员 */
export function JoinModal({ open, code, onClose, onJoin }: JoinModalProps) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setError('');
      setBusy(false);
    }
  }, [open, code]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const err = await onJoin(name.trim() || '新旅伴');
    if (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="有人邀请你一起写手帐"
      eyebrow="JOIN A TRIP"
      onClose={onClose}
      size="sm"
    >
      <form
        className="join-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="join-code-card">
          <span>邀请码</span>
          <strong>{code}</strong>
        </div>
        <p className="join-desc">
          <PixelIcon name="users" size={14} /> 加入后你会成为这段旅程的同行成员，可以一起改行程、记手帐、记账，所有修改会实时同步给彼此。
        </p>
        <label className="field">
          <span>你的昵称（会显示在同行成员里）</span>
          <input
            autoFocus
            value={name}
            maxLength={12}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：阿满"
            aria-label="你的昵称"
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="pixel-btn ghost" onClick={onClose} disabled={busy}>
            先不加入
          </button>
          <button type="submit" className="pixel-btn primary" disabled={busy}>
            <PixelIcon name="check" size={15} /> {busy ? '正在加入…' : '加入旅程'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
