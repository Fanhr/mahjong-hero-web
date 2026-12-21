interface ViteEnvLike {
  DEV?: boolean;
  PROD?: boolean;
  BASE_URL?: string;
  VITE_APP_ENV?: string;
  VITE_ENABLE_DEV_TOOLS?: string;
  VITE_WS_URL?: string;
}

const rawEnv: ViteEnvLike =
  typeof import.meta !== 'undefined' && (import.meta as { env?: ViteEnvLike }).env
    ? ((import.meta as { env?: ViteEnvLike }).env ?? {})
    : {};

export const APP_ENV: 'development' | 'production' =
  rawEnv.VITE_APP_ENV === 'production' || rawEnv.PROD === true ? 'production' : 'development';

export const IS_DEV_TOOLS_ENABLED: boolean =
  rawEnv.VITE_ENABLE_DEV_TOOLS === '1' ||
  (rawEnv.VITE_ENABLE_DEV_TOOLS !== '0' && rawEnv.DEV === true);

export const BASE_URL: string =
  typeof rawEnv.BASE_URL === 'string' && rawEnv.BASE_URL.length > 0 ? rawEnv.BASE_URL : '/';

export const CONFIGURED_WS_URL: string =
  typeof rawEnv.VITE_WS_URL === 'string' ? rawEnv.VITE_WS_URL.trim() : '';

/**
 * 将静态资源路径与当前部署基准路径（base）安全拼接。
 * - 本地开发与同源部署（base='/'）：保持 `/assets/...` 不变
 * - GitHub Pages 子路径部署（如 base='/MahjongHero-Web/'）：自动转为 `/MahjongHero-Web/assets/...`
 */
export function resolveAssetUrl(path: string, base: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedPath}`;
}

export function assetUrl(path: string): string {
  return resolveAssetUrl(path, BASE_URL);
}
