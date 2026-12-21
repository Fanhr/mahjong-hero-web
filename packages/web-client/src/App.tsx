import { useEffect } from 'react';
import { sfx } from './audio/sfxManager.js';
import { DevDiagnosticModal } from './components/DevDiagnosticModal.js';
import { loadBootstrapStaticData } from './config/configLoader.js';
import { IS_DEV_TOOLS_ENABLED } from './config/env.js';
import { BattleScreen } from './screens/BattleScreen.js';
import { LobbyScreen } from './screens/LobbyScreen.js';
import { LoginScreen } from './screens/LoginScreen.js';
import { RoomReadyScreen } from './screens/RoomReadyScreen.js';
import { useGameStore } from './store/gameStore.js';

export function App() {
  const { screen, setStaticData, tryAutoReconnectOnBoot } = useGameStore();

  useEffect(() => {
    void loadBootstrapStaticData().then(({ configReport, serverCards, assetsManifest }) => {
      setStaticData(configReport, serverCards, assetsManifest);
    });
    // 若浏览器 F5 刷新前已登录，自动尝试恢复会话与进行中对局
    void tryAutoReconnectOnBoot();
  }, [setStaticData, tryAutoReconnectOnBoot]);

  // 场景联动 BGM 洗牌队列（登录/大厅/房间 -> Lobby-1~3；对局 -> Battle-1~4）
  useEffect(() => {
    sfx.setBgmScene(screen === 'battle' ? 'battle' : 'lobby');
  }, [screen]);

  return (
    <>
      {screen === 'login' && <LoginScreen />}
      {screen === 'lobby' && <LobbyScreen />}
      {screen === 'room' && <RoomReadyScreen />}
      {screen === 'battle' && <BattleScreen />}
      {IS_DEV_TOOLS_ENABLED && <DevDiagnosticModal />}
    </>
  );
}
