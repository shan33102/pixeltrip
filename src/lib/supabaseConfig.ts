// Supabase 公开客户端配置。
// anon key 本来就是给浏览器用的公开 key，数据安全由数据库 RLS 保证（见 supabase/schema.sql）。
// 推荐在 Vercel 项目里用环境变量覆盖；也可以把默认值直接写在下面的 fallback 里。
const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

// 在拿到 Supabase 项目后，把 Project URL 和 anon public key 填到这里即可开箱使用
const DEFAULT_URL = 'https://nbafsbrmtslyjhmlzwsq.supabase.co';
const DEFAULT_KEY = 'sb_publishable_HxMBJFcQxFwgSRnc2rz30g_MLArvu-g';

export const CLOUD_CONFIG = {
  url: envUrl || DEFAULT_URL,
  anonKey: envKey || DEFAULT_KEY,
};
