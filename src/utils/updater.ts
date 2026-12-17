import { APP_VERSION, GITHUB_REPO } from '../version';

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  downloadUrl: string;
  releasePageUrl: string;
  releaseNotes?: string;
  error?: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const fallbackPage = `https://github.com/${GITHUB_REPO}/releases/latest`;
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      return {
        hasUpdate: false,
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        downloadUrl: fallbackPage,
        releasePageUrl: fallbackPage,
        error: res.status === 404 ? '暂未发布线上版本' : `检查失败 (HTTP ${res.status})`,
      };
    }
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      assets?: { name?: string; browser_download_url?: string }[];
    };
    const latestVersion = (data.tag_name || APP_VERSION).replace(/^v/i, '');
    const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    const downloadUrl = apkAsset?.browser_download_url || data.html_url || fallbackPage;
    const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;

    return {
      hasUpdate,
      currentVersion: APP_VERSION,
      latestVersion,
      downloadUrl,
      releasePageUrl: data.html_url || fallbackPage,
      releaseNotes: data.body?.trim() || undefined,
    };
  } catch (err) {
    return {
      hasUpdate: false,
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      downloadUrl: fallbackPage,
      releasePageUrl: fallbackPage,
      error: err instanceof Error ? err.message : '网络连接失败',
    };
  }
}
