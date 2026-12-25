import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getLobbyPreloadUrls,
  preloadAssets,
  startSilentBackgroundWarmup,
} from './assets/assetPreloader.js';
import { sfx } from './audio/sfxManager.js';
import { DevDiagnosticModal } from './components/DevDiagnosticModal.js';
import { GlobalGlossaryProvider, GlossaryText } from './components/GlossaryText.js';
import { PreloadOverlay } from './components/PreloadOverlay.js';
import { loadBootstrapStaticData } from './config/configLoader.js';
import { IS_DEV_TOOLS_ENABLED } from './config/env.js';
import {
  hasUnreadAnnouncement,
  LATEST_ANNOUNCEMENT_VERSION,
  markAnnouncementSeen,
} from './data/announcements.js';
import { OrientationGate } from './layout/OrientationGate.js';
import { MENU_STAGE_PROFILE } from './layout/stageLayout.js';
import { StageViewport } from './layout/StageViewport.js';
import { BattleScreen } from './screens/BattleScreen.js';
import { LobbyScreen } from './screens/LobbyScreen.js';
import { LoginScreen } from './screens/LoginScreen.js';
import { OnboardingStoryScreen } from './screens/OnboardingStoryScreen.js';
import { RoomReadyScreen } from './screens/RoomReadyScreen.js';
import { useGameStore } from './store/gameStore.js';
import { CommonProto } from '@mahjong-web/shared';

export function App() {
  const {
    screen,
    accessToken,
    account,
    authProfile,
    onboardingMode,
    onboardingPhase,
    setStaticData,
    tryAutoReconnectOnBoot,
    syncSocialHeartbeat,
    authUpdateNickname,
    joinMatch,
    authCompleteOnboarding,
    exitOnboardingReview,
  } = useGameStore();
  const [bootPreload, setBootPreload] = useState({
    done: false,
    loaded: 0,
    total: 1,
    label: '正在加载学院界面与角色立绘...',
  });
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementUnread, setAnnouncementUnread] = useState(() =>
    hasUnreadAnnouncement(),
  );
  const autoShownAnnouncementRef = useRef(false);

  const handleCloseAnnouncement = useCallback((suppressCurrentVersion: boolean) => {
    setAnnouncementOpen(false);
    if (suppressCurrentVersion) {
      markAnnouncementSeen(LATEST_ANNOUNCEMENT_VERSION);
      setAnnouncementUnread(false);
    }
  }, []);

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
      // 大厅展现后分波次静默预热图鉴图标、首选 BGM、全角色/NPC 语音、牌面、表情与视频
      startSilentBackgroundWarmup();
    });

    return () => {
      active = false;
    };
  }, [setStaticData, tryAutoReconnectOnBoot]);

  // 场景联动 BGM 洗牌队列（登录/大厅/房间 -> Lobby-1~3；对局 -> Battle-1~4）
  useEffect(() => {
    sfx.setBgmScene(screen === 'battle' ? 'battle' : 'lobby');
  }, [screen]);

  // 在线人数 / 好友申请 / 友人房邀请与状态保活心跳（大厅 4s，房间/对局/登录 12s）
  useEffect(() => {
    void syncSocialHeartbeat();
    const intervalMs = screen === 'lobby' ? 4000 : 12000;
    const id = window.setInterval(() => {
      void syncSocialHeartbeat();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [screen, accessToken, syncSocialHeartbeat]);

  // 首次进入初始界面或自动登录直达大厅时，若本版本未标记不再弹出，自动展示更新公告（重连进局绝不打扰）
  useEffect(() => {
    if (!bootPreload.done || autoShownAnnouncementRef.current) return;
    if (screen !== 'login' && screen !== 'lobby') return;
    if (hasUnreadAnnouncement()) {
      autoShownAnnouncementRef.current = true;
      setAnnouncementOpen(true);
    } else {
      autoShownAnnouncementRef.current = true;
    }
  }, [bootPreload.done, screen]);

  return (
    <GlobalGlossaryProvider>
      {!bootPreload.done ? (
        <StageViewport
          profile={MENU_STAGE_PROFILE}
          stageClassName="bg-slate-950 text-slate-100 select-none"
        >
          <PreloadOverlay
            label={bootPreload.label}
            loaded={bootPreload.loaded}
            total={bootPreload.total}
            showLatestUpdate
          />
        </StageViewport>
      ) : (
        <>
          {screen === 'login' && (
            <LoginScreen
              announcementOpen={announcementOpen}
              announcementUnread={announcementUnread}
              onOpenAnnouncement={() => setAnnouncementOpen(true)}
              onCloseAnnouncement={handleCloseAnnouncement}
            />
          )}
          {screen === 'onboarding' && (
            <OnboardingStoryScreen
              mode={onboardingMode}
              initialPhase={onboardingPhase}
              currentNickname={authProfile?.nickname || account?.nickname || ''}
              renderText={(text) => <GlossaryText text={text} />}
              onSubmitNickname={authUpdateNickname}
              onLaunchTutorialBattle={() => joinMatch(CommonProto.MatchMode.MATCH_MODE_TUTORIAL, 3)}
              onCompleteOnboarding={authCompleteOnboarding}
              onExitReview={onboardingMode === 'review' ? exitOnboardingReview : undefined}
            />
          )}
          {screen === 'lobby' && (
            <LobbyScreen
              announcementOpen={announcementOpen}
              announcementUnread={announcementUnread}
              onOpenAnnouncement={() => setAnnouncementOpen(true)}
              onCloseAnnouncement={handleCloseAnnouncement}
            />
          )}
          {screen === 'room' && <RoomReadyScreen />}
          {screen === 'battle' && <BattleScreen />}
        </>
      )}
      <OrientationGate />
      {IS_DEV_TOOLS_ENABLED && <DevDiagnosticModal />}
    </GlobalGlossaryProvider>
  );
}
