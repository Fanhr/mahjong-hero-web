import { useEffect, useState } from 'react';
import {
  getBattleCommonPreloadUrls,
  getLobbyPreloadUrls,
  preloadAssets,
} from './assets/assetPreloader.js';
import { sfx } from './audio/sfxManager.js';
import { DevDiagnosticModal } from './components/DevDiagnosticModal.js';
import { PreloadOverlay } from './components/PreloadOverlay.js';
import { loadBootstrapStaticData } from './config/configLoader.js';
import { IS_DEV_TOOLS_ENABLED } from './config/env.js';
import { OrientationGate } from './layout/OrientationGate.js';
import { MENU_STAGE_PROFILE } from './layout/stageLayout.js';
import { StageViewport } from './layout/StageViewport.js';
import { BattleScreen } from './screens/BattleScreen.js';
import { LobbyScreen } from './screens/LobbyScreen.js';
import { LoginScreen } from './screens/LoginScreen.js';
import { RoomReadyScreen } from './screens/RoomReadyScreen.js';
import { useGameStore } from './store/gameStore.js';

export function App() {
  const { screen, setStaticData, tryAutoReconnectOnBoot } = useGameStore();
  const [bootPreload, setBootPreload] = useState({
    done: false,
    loaded: 0,
    total: 1,
    label: '正在加载学院界面与角色立绘...',
  });

  useEffect(() => {
    let active = true;
    // 会话恢复与静态配置/大厅贴图预加载并行执行，减少首屏等待
    void tryAutoReconnectOnBoot();

    const lobbyUrls = getLobbyPreloadUrls();
    setBootPreload({
      done: false,
      loaded: 0,
      total: lobbyUrls.length,
      label: '正在加载学院界面与角色立绘...',
    });

    const loadConfigsPromise = loadBootstrapStaticData().then(
      ({ configReport, serverCards, assetsManifest }) => {
        setStaticData(configReport, serverCards, assetsManifest);
      },
    );

    const preloadLobbyPromise = preloadAssets(lobbyUrls, {
      concurrency: 8,
      timeoutMs: 12000,
      onProgress: (p) => {
        if (!active) return;
        setBootPreload({
          done: false,
          loaded: p.loaded,
          total: p.total,
          label: p.done ? '学院资源已就绪' : '正在加载学院界面与角色立绘...',
        });
      },
    });

    void Promise.allSettled([loadConfigsPromise, preloadLobbyPromise]).finally(() => {
      if (!active) return;
      setBootPreload((prev) => ({
        done: true,
        loaded: prev.total,
        total: prev.total,
        label: '学院资源已就绪',
      }));
      // 大厅展现后静默预热核心麻将牌面、技能卡底图/插画与基础音效，开局几乎秒进
      void preloadAssets(getBattleCommonPreloadUrls(), { concurrency: 4 });
    });

    return () => {
      active = false;
    };
  }, [setStaticData, tryAutoReconnectOnBoot]);

  // 场景联动 BGM 洗牌队列（登录/大厅/房间 -> Lobby-1~3；对局 -> Battle-1~4）
  useEffect(() => {
    sfx.setBgmScene(screen === 'battle' ? 'battle' : 'lobby');
  }, [screen]);

  return (
    <>
      {!bootPreload.done ? (
        <StageViewport
          profile={MENU_STAGE_PROFILE}
          stageClassName="bg-slate-950 text-slate-100 select-none"
        >
          <PreloadOverlay
            label={bootPreload.label}
            loaded={bootPreload.loaded}
            total={bootPreload.total}
          />
        </StageViewport>
      ) : (
        <>
          {screen === 'login' && <LoginScreen />}
          {screen === 'lobby' && <LobbyScreen />}
          {screen === 'room' && <RoomReadyScreen />}
          {screen === 'battle' && <BattleScreen />}
        </>
      )}
      <OrientationGate />
      {IS_DEV_TOOLS_ENABLED && <DevDiagnosticModal />}
    </>
  );
}
