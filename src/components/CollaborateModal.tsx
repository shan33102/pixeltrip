import { useEffect, useState } from 'react';
import type { Trip } from '../types';
import type { InviteRole } from '../lib/cloud';
import { relativeTime } from '../lib/date';
import { PixelAvatar } from './Atoms';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';

interface CollaborateModalProps {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  currentMemberId: string;
  cloudOnline: boolean;
  inviteRole: InviteRole;
  onChangeInviteRole: (role: InviteRole) => void;
  onlineMemberIds: string[];
  onSwitchMember: (id: string) => void;
  onToast: (text: string) => void;
}

export function CollaborateModal({
  open,
  onClose,
  trip,
  currentMemberId,
  cloudOnline,
  inviteRole,
  onChangeInviteRole,
  onlineMemberIds,
  onSwitchMember,
  onToast,
}: CollaborateModalProps) {
  const [link, setLink] = useState('');

  useEffect(() => {
    const base =
      window.location.origin && window.location.origin !== 'null'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://pixeltrip.local/';
    setLink(`${base}#join=${trip.inviteCode}`);
  }, [trip.inviteCode, open]);

  const copy = async (text: string, label: string) => {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      onToast(`${label}已复制`);
    } catch {
      onToast('复制失败，请手动选中复制');
    }
  };

  const roleLabel = (role: string) => (role === 'owner' ? '旅长' : role === 'editor' ? '可编辑' : '仅查看');

  return (
    <Modal open={open} title="邀请朋友一起写手帐" eyebrow="COLLABORATE" onClose={onClose} size="lg">
      <div className="collab-body">
        <div className="collab-invite-card">
          <div className="collab-invite-top">
            <div>
              <small>邀请码</small>
              <strong>{trip.inviteCode}</strong>
            </div>
            <span className={`demo-tag ${cloudOnline ? 'cloud' : ''}`}>
              {cloudOnline ? '云端已连接 · 实时同步' : '本地演示协作'}
            </span>
          </div>
          <div className="collab-link-row">
            <input readOnly value={link} aria-label="邀请链接" onFocus={(e) => e.currentTarget.select()} />
            <button className="pixel-btn small primary" onClick={() => copy(link, '邀请链接')}>
              <PixelIcon name="copy" size={13} /> 复制链接
            </button>
          </div>
          <div className="collab-permission">
            <span>朋友打开链接后可以</span>
            <div className="mode-segmented">
              <button className={inviteRole === 'editor' ? 'active' : ''} onClick={() => onChangeInviteRole('editor')}>
                编辑行程
              </button>
              <button className={inviteRole === 'viewer' ? 'active' : ''} onClick={() => onChangeInviteRole('viewer')}>
                仅查看
              </button>
            </div>
          </div>
          <p className="collab-note">
            <PixelIcon name="info" size={13} />{' '}
            {cloudOnline
              ? '把链接或邀请码发给朋友，对方打开后填个昵称就会成为同行成员：你们的修改会实时同步到彼此屏幕，手帐照片也会一起出现在云端相册里。'
              : '当前是本地演示版：数据保存在本机，链接不会真的同步到另一台设备。配置好 Supabase 后会自动升级为多端实时协作；现在你仍可以切换成员视角，体验共同编辑和变更记录。'}
          </p>
        </div>

        <div className="collab-two-col">
          <div className="collab-members">
            <h4>
              <PixelIcon name="users" size={15} /> 同行成员
              <small>
                {cloudOnline ? `${onlineMemberIds.length} 人在线 · ` : ''}
                {trip.members.filter((m) => m.id === currentMemberId).length} 个当前视角
              </small>
            </h4>
            <div className="collab-member-list">
              {trip.members.map((m) => {
                const isMe = m.id === currentMemberId;
                const online = !cloudOnline || onlineMemberIds.includes(m.id);
                return (
                  <div className={`collab-member ${isMe ? 'is-me' : ''}`} key={m.id}>
                    <span className={`avatar-online ${online ? '' : 'offline'}`}>
                      <PixelAvatar member={m} size={36} />
                      <i />
                    </span>
                    <div className="collab-member-info">
                      <b>
                        {m.name} {isMe && <em>当前</em>}
                      </b>
                      <small>
                        {roleLabel(m.role)} · {isMe ? '正在用这个视角编辑' : cloudOnline ? (online ? '在线' : '未在线') : '在线'}
                      </small>
                    </div>
                    <button
                      className="pixel-btn small ghost"
                      disabled={isMe}
                      onClick={() => {
                        onSwitchMember(m.id);
                        onToast(`已切换为「${m.name}」的视角`);
                      }}
                    >
                      {isMe ? '使用中' : '切换为 TA'}
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="field-hint">切换视角后，新增的账目会默认由 TA 垫付，新动态也会记在 TA 名下。</p>
          </div>

          <div className="collab-activity">
            <h4>
              <PixelIcon name="clock" size={15} /> 最近动态
              <small>{trip.activities.length} 条</small>
            </h4>
            <div className="activity-list">
              {trip.activities.slice(0, 10).map((a) => {
                const m = trip.members.find((x) => x.id === a.memberId) || trip.members[0];
                return (
                  <div className="activity-row" key={a.id}>
                    <PixelAvatar member={m} size={24} />
                    <div>
                      <p><b>{m.name}</b> {a.text}</p>
                      <small>{relativeTime(a.time)}</small>
                    </div>
                  </div>
                );
              })}
              {!trip.activities.length && <p className="muted-small">还没有动态，做点什么让它热闹起来。</p>}
            </div>
          </div>
        </div>

        <div className="form-actions">
          <button className="pixel-btn primary" onClick={onClose}>
            知道了，继续写手帐
          </button>
        </div>
      </div>
    </Modal>
  );
}
