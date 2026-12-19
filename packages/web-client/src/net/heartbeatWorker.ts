/**
 * 独立 Web Worker 8 秒心跳定时器：
 * 浏览器标签页切到后台时主线程 setInterval 会被节流到 >= 1min，极易触发服务端 30s 心跳踢线；
 * 放在 Worker 内可大幅降低后台节流风险，并配合 visibilitychange 切回前台立即补发 Ping。
 */
let timer: ReturnType<typeof setInterval> | null = null;

self.onmessage = (ev: MessageEvent<{ cmd: 'start' | 'stop'; intervalMs?: number }>) => {
  const { cmd, intervalMs } = ev.data;
  if (cmd === 'start') {
    if (timer !== null) clearInterval(timer);
    const ms = intervalMs && intervalMs >= 1000 ? intervalMs : 8000;
    timer = setInterval(() => {
      self.postMessage({ type: 'tick', at: Date.now() });
    }, ms);
  } else if (cmd === 'stop') {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }
};
