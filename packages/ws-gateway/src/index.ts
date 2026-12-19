import { loadGatewayConfig } from './config.js';
import { WsTcpGateway } from './gateway.js';
import { MockMahjongTcpServer } from './mockTcpServer.js';

async function main(): Promise<void> {
  const cfg = loadGatewayConfig();
  let mockTcp: MockMahjongTcpServer | null = null;

  if (cfg.useMockTcp) {
    mockTcp = new MockMahjongTcpServer();
    const mockAddr = await mockTcp.start(0, '127.0.0.1');
    cfg.tcpHost = mockAddr.host;
    cfg.tcpPort = mockAddr.port;
    console.log(`[ws-gateway] MOCK_TCP=1 enabled: mock TCP server listening on ${mockAddr.host}:${mockAddr.port}`);
  }

  const gateway = new WsTcpGateway(cfg);
  const addr = await gateway.start();

  console.log(
    `[ws-gateway] listening on ws://${addr.host}:${addr.port}${cfg.wsPath} -> tcp://${cfg.tcpHost}:${cfg.tcpPort}`,
  );
  console.log(`[ws-gateway] health check: http://${addr.host}:${addr.port}/healthz`);

  const shutdown = async (signal: string) => {
    console.log(`[ws-gateway] received ${signal}, shutting down...`);
    await gateway.stop();
    if (mockTcp) await mockTcp.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[ws-gateway] fatal startup error:', err);
  process.exit(1);
});
