import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type mpegts from 'mpegts.js';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import {
  getDriverCameraOverview,
  sendDriverIntercomMessage,
  startDriverLiveStream,
  stopDriverLiveStream,
  type DriverCameraFeed,
  type DriverCameraOverviewResponse,
  type LiveStreamResponse,
} from '@/services/driverCameraApi';

type CameraVideoPlayerProps = {
  src: string;
  muted?: boolean;
  controls?: boolean;
  className: string;
  onRetry?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  compact?: boolean;
};

const CameraVideoPlayer: React.FC<CameraVideoPlayerProps> = ({
  src,
  muted = true,
  controls = false,
  className,
  onRetry,
  onPlayingChange,
  compact = false,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playbackFailure, setPlaybackFailure] = useState<{ src: string; message: string } | null>(null);
  const [readySrc, setReadySrc] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let player: ReturnType<typeof mpegts.createPlayer> | null = null;
    let disposed = false;
    const reportPlaybackError = (message: string) => setPlaybackFailure({ src, message });

    const attemptPlay = (target: { play: () => Promise<void> | void }) => {
      void Promise.resolve(target.play()).catch((error: unknown) => {
        if (disposed) return;
        // If browser autoplay policy blocked unmuted playback, fall back to muted autoplay cleanly
        if (!video.muted) {
          video.muted = true;
          void video.play().catch((mutedErr: unknown) => {
            if (!disposed) {
              reportPlaybackError(
                mutedErr instanceof Error ? mutedErr.message : 'Unable to start live stream playback.',
              );
            }
          });
          return;
        }
        reportPlaybackError(
          error instanceof Error ? error.message : 'Unable to start live stream playback.',
        );
      });
    };

    const isFlvStream =
      (/^(?:wss?|https?):\/\//i.test(src) && /\.flv(?:[?#]|$)/i.test(src)) ||
      /^wss?:\/\//i.test(src);

    if (isFlvStream) {
      void import('mpegts.js')
        .then(({ default: mpegtsPlayer }) => {
          if (disposed) return;
          if (!mpegtsPlayer.isSupported()) {
            reportPlaybackError('This browser does not support WebSocket-FLV playback.');
            return;
          }

          // Disable 384KB default stash buffer so low-bitrate/parked dashcams render the first frame in <1s
          player = mpegtsPlayer.createPlayer(
            {
              type: 'flv',
              url: src,
              isLive: true,
              hasVideo: true,
              hasAudio: true,
            },
            {
              enableWorker: false,
              enableStashBuffer: false,
              stashInitialSize: 128,
              liveBufferLatencyChasing: true,
              liveBufferLatencyMaxLatency: 2.5,
              liveBufferLatencyMinRemain: 0.5,
              autoCleanupSourceBuffer: true,
              autoCleanupMaxBackwardDuration: 30,
              autoCleanupMinBackwardDuration: 15,
              lazyLoad: false,
            },
          );
          player.attachMediaElement(video);
          player.on(mpegtsPlayer.Events.ERROR, (errorType, errorDetail) => {
            if (!disposed) {
              reportPlaybackError(`Live stream playback failed (${errorType}: ${errorDetail}).`);
            }
          });
          player.load();
          attemptPlay(player);
        })
        .catch((error: unknown) => {
          if (!disposed) {
            reportPlaybackError(
              error instanceof Error ? error.message : 'Unable to load the live stream player.',
            );
          }
        });
    } else {
      video.src = src;
      attemptPlay(video);
    }

    return () => {
      disposed = true;
      if (player) {
        try {
          player.pause();
          player.unload();
          player.detachMediaElement();
          player.destroy();
        } catch {
          // ignore teardown errors on unmount
        }
      } else {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [src]);

  const hasError = playbackFailure?.src === src;
  const isBuffering = !hasError && readySrc !== src;

  return (
    <div className="relative w-full h-full bg-black">
      <video
        ref={videoRef}
        autoPlay
        muted={muted}
        controls={controls}
        playsInline
        onLoadedData={() => {
          setReadySrc(src);
          onPlayingChange?.(true);
        }}
        onPlaying={() => {
          setReadySrc(src);
          onPlayingChange?.(true);
        }}
        className={className}
      />
      {isBuffering && !compact && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/65 gap-2.5 text-center p-4">
          <span className="w-6 h-6 rounded-full border-2 border-orange-400 border-t-transparent animate-spin" />
          <span className="text-xs font-medium text-slate-200">Receiving live video frames...</span>
        </div>
      )}
      {hasError && !compact && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 text-center text-sm text-red-300">
          <span>{playbackFailure.message}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-orange-300"
            >
              Reconnect Stream
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Self-contained live CCTV preview stream for an individual grid tile.
 * Auto-starts Jimi CH1 live stream for vehicles with an installed dashcam,
 * pauses when the enlarged modal is open for that vehicle, and closes cleanly on unmount.
 */
const LiveCameraTilePlayer: React.FC<{
  vehicleId: string;
  staticStreamUrl?: string | null;
  active: boolean;
  onVideoReady: (ready: boolean) => void;
}> = ({ vehicleId, staticStreamUrl, active, onVideoReady }) => {
  const [tileStreamUrl, setTileStreamUrl] = useState<string | null>(staticStreamUrl || null);
  const sessionAppIdRef = useRef<string | null>(null);
  const onVideoReadyRef = useRef(onVideoReady);

  useEffect(() => {
    onVideoReadyRef.current = onVideoReady;
  }, [onVideoReady]);

  const handlePlayingChange = useCallback((ready: boolean) => {
    onVideoReadyRef.current(ready);
  }, []);

  useEffect(() => {
    if (!active) {
      onVideoReadyRef.current(false);
      setTileStreamUrl(null);
      const prevAppId = sessionAppIdRef.current;
      sessionAppIdRef.current = null;
      if (prevAppId) {
        void stopDriverLiveStream(vehicleId, '1', prevAppId).catch(() => {});
      }
      return;
    }

    if (staticStreamUrl) {
      setTileStreamUrl(staticStreamUrl);
      return;
    }

    let cancelled = false;
    void startDriverLiveStream(vehicleId, '1', '0', 'stream')
      .then((res) => {
        if (cancelled) {
          if (res.appId) {
            void stopDriverLiveStream(vehicleId, '1', res.appId).catch(() => {});
          }
          return;
        }
        if (res.available && res.mode === 'stream' && res.streamUrl) {
          sessionAppIdRef.current = res.appId;
          setTileStreamUrl(res.streamUrl);
        } else {
          onVideoReadyRef.current(false);
        }
      })
      .catch(() => {
        if (!cancelled) onVideoReadyRef.current(false);
      });

    return () => {
      cancelled = true;
      onVideoReadyRef.current(false);
      const appId = sessionAppIdRef.current;
      sessionAppIdRef.current = null;
      if (appId) {
        void stopDriverLiveStream(vehicleId, '1', appId).catch(() => {});
      }
    };
  }, [vehicleId, staticStreamUrl, active]);

  if (!active || !tileStreamUrl) return null;

  return (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <CameraVideoPlayer
        src={tileStreamUrl}
        muted
        compact
        onPlayingChange={handlePlayingChange}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

const formatTimeShort = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const DriverCameraPage: React.FC = () => {
  const [data, setData] = useState<DriverCameraOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [liveWallEnabled, setLiveWallEnabled] = useState(true);
  const [playingTiles, setPlayingTiles] = useState<Record<string, boolean>>({});

  const handleTileReady = useCallback((vehicleId: string, ready: boolean) => {
    setPlayingTiles((prev) => (prev[vehicleId] === ready ? prev : { ...prev, [vehicleId]: ready }));
  }, []);

  // Modal intercom & JC181 live stream controls
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isTalking, setIsTalking] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [intercomMode, setIntercomMode] = useState(false);
  const [isModalFullscreen, setIsModalFullscreen] = useState(false);
  const [activeChannel, setActiveChannel] = useState<'1' | '2'>('1');
  const [streamLoading, setStreamLoading] = useState(false);
  const [streamInfo, setStreamInfo] = useState<LiveStreamResponse | null>(null);
  const activeSessionRef = useRef<{ vehicleId: string; channel: '1' | '2'; appId: string } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const stopActiveSession = useCallback(async () => {
    const sess = activeSessionRef.current;
    if (!sess) return;
    activeSessionRef.current = null;
    try {
      await stopDriverLiveStream(sess.vehicleId, sess.channel, sess.appId);
    } catch {
      // ignore close errors
    }
  }, []);

  const requestLiveStream = useCallback(
    async (vehicleId: string, channel: '1' | '2', preferMode: 'stream' | 'intercom' = 'stream') => {
      await stopActiveSession();
      setStreamLoading(true);
      setStreamInfo(null);
      try {
        const res = await startDriverLiveStream(vehicleId, channel, '1', preferMode);
        setStreamInfo(res);
        if (res.available && res.appId) {
          activeSessionRef.current = { vehicleId, channel, appId: res.appId };
        }
      } catch (err: any) {
        setStreamInfo({
          available: false,
          mode: 'none',
          channel,
          appId: null,
          streamUrl: null,
          pageUrl: null,
          imei: null,
          reason: err?.response?.data?.message || 'Unable to connect to Jimi IoT live stream',
        });
      } finally {
        setStreamLoading(false);
      }
    },
    [stopActiveSession],
  );

  // Auto-start stream when opening a vehicle modal or switching CH1/CH2, and auto-stop on close/unmount
  useEffect(() => {
    if (!selectedVehicleId) {
      stopActiveSession();
      setStreamInfo(null);
      setIntercomMode(false);
      setInCall(false);
      setIsTalking(false);
      return;
    }
    requestLiveStream(selectedVehicleId, activeChannel, intercomMode ? 'intercom' : 'stream');
    return () => {
      stopActiveSession();
    };
  }, [selectedVehicleId, activeChannel, intercomMode, requestLiveStream, stopActiveSession]);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const res = await getDriverCameraOverview();
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load live driver camera feeds');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const timer = window.setInterval(loadOverview, 20000);
    return () => window.clearInterval(timer);
  }, [loadOverview]);

  const selectedFeed: DriverCameraFeed | null = useMemo(() => {
    if (!selectedVehicleId || !data) return null;
    return data.feeds.find((f) => f.vehicleId === selectedVehicleId) || null;
  }, [selectedVehicleId, data]);

  useEffect(() => {
    if (selectedFeed) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedFeed?.messages.length, selectedFeed]);

  useEffect(() => {
    if (!selectedVehicleId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isModalFullscreen) setIsModalFullscreen(false);
        else setSelectedVehicleId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedVehicleId, isModalFullscreen]);

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeed || !draftText.trim() || sending) return;
    try {
      setSending(true);
      setModalError(null);
      await sendDriverIntercomMessage({
        vehicleId: selectedFeed.vehicleId,
        content: draftText.trim(),
        messageType: 'TEXT',
      });
      setDraftText('');
      await loadOverview();
    } catch (err: any) {
      setModalError(err?.response?.data?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handlePushToTalk = async () => {
    if (!selectedFeed || sending) return;
    if (!isTalking) {
      setIsTalking(true);
      setInCall(true);
      setIntercomMode(true);
      try {
        await sendDriverIntercomMessage({
          vehicleId: selectedFeed.vehicleId,
          content: `Live cabin Push-to-Talk intercom opened with ${selectedFeed.driverName}.`,
          messageType: 'VOICE_NOTE',
        });
        await loadOverview();
      } catch {
        // ignore log errors
      }
      return;
    }
    setIsTalking(false);
    setInCall(false);
    setIntercomMode(false);
    try {
      setSending(true);
      await sendDriverIntercomMessage({
        vehicleId: selectedFeed.vehicleId,
        content: `Live cabin Push-to-Talk intercom ended with ${selectedFeed.driverName}.`,
        messageType: 'VOICE_NOTE',
      });
      await loadOverview();
    } catch {
      // ignore
    } finally {
      setSending(false);
    }
  };

  const handleToggleVoiceCall = async () => {
    if (!selectedFeed || sending) return;
    const nextCall = !inCall;
    setInCall(nextCall);
    setIsTalking(false);
    setIntercomMode(nextCall);
    try {
      await sendDriverIntercomMessage({
        vehicleId: selectedFeed.vehicleId,
        content: nextCall
          ? `Two-way cabin voice intercom connected with ${selectedFeed.driverName}.`
          : `Two-way cabin voice intercom ended with ${selectedFeed.driverName}.`,
        messageType: 'CALL_LOG',
      });
      await loadOverview();
    } catch {
      // ignore
    }
  };

  const renderStatusPill = (status: DriverCameraFeed['status']) => {
    if (status === 'LIVE') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border border-emerald-500/40 bg-emerald-500/20 text-emerald-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          LIVE
        </span>
      );
    }
    if (status === 'LOW_SIGNAL') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border border-amber-500/40 bg-amber-500/20 text-amber-300">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          LOW SIGNAL
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border border-slate-500/40 bg-slate-500/20 text-slate-300">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        OFFLINE
      </span>
    );
  };

  const kpis = data?.kpis;

  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-y-auto bg-gray-50 py-6 px-4 sm:px-8 lg:px-10">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header + Status Badges */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Live Driver Monitoring</h1>
              <p className="text-sm text-gray-500 mt-1">
                In-cabin camera feeds with two-way intercom communication.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(kpis?.alertCount ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-50 border border-red-200 text-red-700">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  {kpis?.alertCount} {kpis?.alertCount === 1 ? 'alert' : 'alerts'}
                </span>
              )}

              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-gray-200 text-gray-700 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{(kpis?.liveCount ?? 0) + (kpis?.lowSignalCount ?? 0)} live</span>
                <span className="text-gray-300">·</span>
                <span className="w-2 h-2 rounded-full bg-gray-400" />
                <span>{kpis?.offlineCount ?? 0} offline</span>
              </span>

              <button
                type="button"
                onClick={() => setLiveWallEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border shadow-sm transition-colors ${
                  liveWallEnabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    liveWallEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'
                  }`}
                />
                Live Wall: {liveWallEnabled ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={loadOverview}
                className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-sm"
              >
                Refresh
              </button>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}

          {/* 3x2 Live Camera Feeds Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array(6)
                .fill(0)
                .map((_, i) => (
                  <div key={i} className="aspect-[16/10] rounded-2xl bg-slate-200 animate-pulse" />
                ))}
            </div>
          ) : !data || data.feeds.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center">
              <p className="text-sm font-semibold text-gray-900">No fleet vehicles found for camera monitoring.</p>
              <p className="text-xs text-gray-500 mt-1">
                Vehicles onboarded to your company automatically appear here with live telemetry and intercom controls.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {data.feeds.map((feed) => {
                const hasInstalledCamera = Boolean(feed.cameraImei || feed.streamUrl);
                const tileVideoPlaying = Boolean(playingTiles[feed.vehicleId]);
                const shouldStreamTile =
                  liveWallEnabled &&
                  hasInstalledCamera &&
                  feed.status !== 'OFFLINE' &&
                  selectedVehicleId !== feed.vehicleId;

                return (
                <button
                  key={feed.vehicleId}
                  type="button"
                  onClick={() => {
                    setSelectedVehicleId(feed.vehicleId);
                    setInCall(false);
                    setIsTalking(false);
                  }}
                  className="group relative aspect-[16/10] w-full rounded-2xl overflow-hidden text-left border border-slate-800 hover:border-orange-500/80 shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-orange-500"
                  style={{
                    background: 'linear-gradient(160deg, #0d1117 0%, #161b22 50%, #0d1117 100%)',
                  }}
                >
                  {/* Subtle HUD Grid & Scanlines (hidden once live video is playing) */}
                  {!tileVideoPlaying && (
                    <div
                      className="absolute inset-0 opacity-20 pointer-events-none"
                      style={{
                        backgroundImage:
                          'linear-gradient(rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.18) 1px, transparent 1px)',
                        backgroundSize: '28px 28px',
                      }}
                    />
                  )}

                  {/* Live CCTV Tile Video Stream for installed online cameras */}
                  {hasInstalledCamera && feed.status !== 'OFFLINE' && (
                    <LiveCameraTilePlayer
                      vehicleId={feed.vehicleId}
                      staticStreamUrl={feed.streamUrl}
                      active={shouldStreamTile}
                      onVideoReady={(ready) => handleTileReady(feed.vehicleId, ready)}
                    />
                  )}

                  {/* Corner Reticles */}
                  <span className="absolute top-3 left-3 z-10 w-3 h-3 border-t-2 border-l-2 border-slate-400/70 rounded-tl-sm" />
                  <span className="absolute top-3 right-3 z-10 w-3 h-3 border-t-2 border-r-2 border-slate-400/70 rounded-tr-sm" />
                  <span className="absolute bottom-3 left-3 z-10 w-3 h-3 border-b-2 border-l-2 border-slate-400/70 rounded-bl-sm" />
                  <span className="absolute bottom-3 right-3 z-10 w-3 h-3 border-b-2 border-r-2 border-slate-400/70 rounded-br-sm" />

                  {/* Top Overlay: Status + Low Fuel Alert */}
                  <div className="relative z-10 p-4 flex items-center justify-between gap-2 bg-gradient-to-b from-black/60 via-black/20 to-transparent">
                    <div className="flex items-center gap-2">
                      {renderStatusPill(feed.status)}
                      {feed.isLowFuel && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-red-500/50 bg-red-950/70 text-red-300">
                          Low fuel
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-200 drop-shadow">
                      {tileVideoPlaying ? 'CH1 · LIVE' : 'CAM-01'}
                    </span>
                  </div>

                  {/* Center: Driver Avatar OR Offline State (hidden when live video is streaming on tile) */}
                  <div className="relative z-10 flex flex-col items-center justify-center h-[calc(100%-108px)] px-4">
                    {feed.status === 'OFFLINE' ? (
                      <div className="flex flex-col items-center text-slate-400">
                        <div className="w-12 h-12 rounded-full bg-slate-800/90 border border-slate-700 flex items-center justify-center mb-2">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                          </svg>
                        </div>
                        <span className="text-xs font-semibold text-slate-300">Camera offline</span>
                        <span className="text-[11px] text-slate-500 mt-0.5">{feed.driverName}</span>
                      </div>
                    ) : tileVideoPlaying ? null : (
                      <div className="flex flex-col items-center">
                        <div className="w-14 h-14 rounded-full bg-slate-800/90 border-2 border-emerald-500/50 group-hover:border-orange-400 flex items-center justify-center text-base font-bold text-white shadow-lg transition-colors">
                          {feed.driverInitials}
                        </div>
                        <span className="text-xs font-semibold text-slate-200 mt-2">{feed.driverName}</span>
                        <span className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[200px]">
                          {hasInstalledCamera && liveWallEnabled ? 'Connecting live feed...' : feed.locationLabel}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bottom Telemetry HUD Bar */}
                  <div className="relative z-10 px-4 pb-3.5 pt-2 flex items-center justify-between text-xs bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-white tracking-wide">{feed.plateNumber}</span>
                      {tileVideoPlaying && (
                        <span className="text-[11px] text-slate-300 truncate">{feed.driverName}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-200 shrink-0">
                      <span>{feed.speedKmh} km/h</span>
                      <span className={feed.isLowFuel ? 'text-red-400 font-bold' : 'text-emerald-300'}>
                        {feed.fuelPct}%
                      </span>
                    </div>
                  </div>
                </button>
                );
              })}
            </div>
          )}

          {/* Recent Communications Card */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
                  </svg>
                </span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Recent Communications</h2>
                  <p className="text-xs text-gray-500">Latest dispatch &amp; driver intercom messages across all vehicles</p>
                </div>
              </div>
            </div>

            {!data || data.recentMessages.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">
                No intercom messages yet. Click any vehicle camera monitor above to send a message or start a voice call.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.recentMessages.map((m) => (
                  <div
                    key={m.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{m.content}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {m.sender === 'DISPATCH' ? `Dispatch → ${m.plateNumber}` : m.plateNumber}
                        {' · '}
                        {formatTimeShort(m.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedVehicleId(m.vehicleId)}
                      className="px-3 py-1.5 bg-white border border-gray-200 hover:border-orange-300 hover:text-orange-600 rounded-lg text-xs font-semibold text-gray-700 shrink-0"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Interactive 2-Column Live Feed & Intercom Modal */}
      {selectedFeed && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedVehicleId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`bg-[#0f172a] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden grid grid-cols-1 ${
              isModalFullscreen ? 'w-full h-full max-w-none lg:grid-cols-12' : 'w-full max-w-5xl max-h-[88vh] lg:grid-cols-12'
            }`}
          >
            {/* Left Column: Enlarged Monitor HUD */}
            <div className="lg:col-span-7 flex flex-col bg-[#090d14] border-b lg:border-b-0 lg:border-r border-slate-800">
              <div className="relative flex-1 min-h-[300px] flex flex-col justify-between p-5">
                <div
                  className="absolute inset-0 opacity-20 pointer-events-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.18) 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                  }}
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {renderStatusPill(selectedFeed.status)}
                    {inCall && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white animate-pulse">
                        VOICE CALL ACTIVE
                      </span>
                    )}
                    {isTalking && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-500 text-white animate-pulse">
                        TRANSMITTING PTT...
                      </span>
                    )}
                  </div>
                  {/* JC181 Dual-Channel Switcher (CH1 = Road, CH2 = Cabin) */}
                  <div className="inline-flex items-center rounded-lg bg-slate-900/90 border border-slate-700 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setActiveChannel('1')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        activeChannel === '1'
                          ? 'bg-orange-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      CH1 · Road
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveChannel('2')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        activeChannel === '2'
                          ? 'bg-orange-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      CH2 · Cabin
                    </button>
                  </div>
                </div>

                {/* Live Video / Tracksolid Hosted Player / HUD Standby */}
                {streamInfo?.available && streamInfo.mode === 'stream' && streamInfo.streamUrl ? (
                  <div className="relative z-10 my-3 flex-1 min-h-[260px] rounded-xl overflow-hidden border border-slate-700 bg-black">
                    <CameraVideoPlayer
                      src={streamInfo.streamUrl}
                      muted={isMuted}
                      controls
                      onRetry={() => requestLiveStream(selectedFeed.vehicleId, activeChannel)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : streamInfo?.available && streamInfo.mode === 'page' && streamInfo.pageUrl ? (
                  <div className="relative z-10 my-3 flex-1 min-h-[280px] flex flex-col rounded-xl overflow-hidden border border-emerald-500/40 bg-black">
                    <div className="px-3 py-1.5 bg-emerald-950/80 border-b border-emerald-500/30 flex items-center justify-between text-[11px] text-emerald-200">
                      <span className="flex items-center gap-2 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        Two-Way Cabin Intercom Active · Tap the mic icon inside the player to speak
                      </span>
                      {intercomMode && (
                        <button
                          type="button"
                          onClick={() => {
                            setIntercomMode(false);
                            setInCall(false);
                            setIsTalking(false);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200"
                        >
                          Back to HD Stream
                        </button>
                      )}
                    </div>
                    <iframe
                      src={streamInfo.pageUrl}
                      title={`JC181 Live Intercom ${selectedFeed.plateNumber}`}
                      allow="autoplay; microphone; camera; fullscreen"
                      className="w-full flex-1 min-h-[280px] border-0"
                    />
                  </div>
                ) : (
                  <div className="relative z-10 flex flex-col items-center justify-center my-8 text-center px-4">
                    <div className="w-20 h-20 rounded-full bg-slate-800 border-2 border-emerald-500/60 flex items-center justify-center text-2xl font-bold text-white shadow-xl">
                      {selectedFeed.driverInitials}
                    </div>
                    <p className="text-base font-bold text-white mt-3">{selectedFeed.driverName}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {selectedFeed.model} · JC181 {activeChannel === '1' ? 'CH1 (Road)' : 'CH2 (Cabin)'}
                    </p>
                    {streamLoading ? (
                      <span className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] text-orange-300">
                        <span className="w-2 h-2 rounded-full bg-orange-400 animate-ping" />
                        Connecting to Jimi IoT live video stream...
                      </span>
                    ) : (
                      <div className="mt-3 flex flex-col items-center gap-2">
                        <p className="text-[11px] text-slate-400 max-w-md">
                          {streamInfo?.reason || 'Live telemetry HUD active · Bind JC181 IMEI for live HD video.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => requestLiveStream(selectedFeed.vehicleId, activeChannel)}
                          className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-orange-300"
                        >
                          Retry Live Stream
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="relative z-10 flex items-center justify-between text-xs text-slate-300 font-mono">
                  <span>{selectedFeed.plateNumber}</span>
                  <span>
                    {selectedFeed.speedKmh} km/h · {selectedFeed.fuelPct}% Fuel
                  </span>
                </div>
              </div>

              {/* Monitor Footer Bar */}
              <div className="px-5 py-3.5 bg-[#0f172a] border-t border-slate-800 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-300 truncate">
                  <span className="font-semibold text-white">{selectedFeed.driverName}</span>
                  <span className="text-slate-500 mx-1.5">•</span>
                  <span className="text-slate-400">{selectedFeed.locationLabel}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsMuted((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                  >
                    {isMuted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsModalFullscreen((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                  >
                    {isModalFullscreen ? 'Exit Full' : 'Fullscreen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleId(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-600 text-xs font-semibold text-slate-200"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Intercom & Dispatch Controls */}
            <div className="lg:col-span-5 flex flex-col h-[520px] lg:h-auto max-h-[82vh] bg-[#111827] text-slate-100">
              {/* Driver Identity & 3 Telemetry Tiles */}
              <div className="p-4 border-b border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-sm font-bold text-white">
                      {selectedFeed.driverInitials}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">{selectedFeed.driverName}</p>
                      <p className="text-xs text-slate-400">{selectedFeed.plateNumber}</p>
                    </div>
                  </div>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      selectedFeed.status === 'LIVE'
                        ? 'bg-emerald-400'
                        : selectedFeed.status === 'LOW_SIGNAL'
                          ? 'bg-amber-400'
                          : 'bg-slate-500'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">Speed</div>
                    <div className="text-sm font-bold text-white mt-0.5">{selectedFeed.speedKmh} km/h</div>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">Fuel</div>
                    <div className={`text-sm font-bold mt-0.5 ${selectedFeed.isLowFuel ? 'text-red-400' : 'text-emerald-400'}`}>
                      {selectedFeed.fuelPct}%
                    </div>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">Signal</div>
                    <div className="text-sm font-bold text-white mt-0.5">{selectedFeed.signal}</div>
                  </div>
                </div>
              </div>

              {/* Message History */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {selectedFeed.messages.length === 0 ? (
                  <div className="text-center text-xs text-slate-500 py-8">
                    No messages with {selectedFeed.plateNumber} yet. Send a dispatch note below.
                  </div>
                ) : (
                  selectedFeed.messages.map((msg) => {
                    const isDispatch = msg.sender === 'DISPATCH';
                    return (
                      <div key={msg.id} className={`flex flex-col ${isDispatch ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                            msg.messageType !== 'TEXT'
                              ? 'bg-slate-800/90 border border-slate-700 text-amber-300 italic'
                              : isDispatch
                                ? 'bg-orange-500 text-white'
                                : 'bg-slate-800 text-slate-100'
                          }`}
                        >
                          {msg.content}
                        </div>
                        <span className="text-[10px] text-slate-500 mt-1 px-1">
                          {isDispatch ? 'Dispatch' : selectedFeed.driverName} · {formatTimeShort(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Intercom Actions */}
              <div className="p-4 border-t border-slate-800 space-y-2.5 bg-[#0f172a]">
                {modalError && (
                  <div className="px-3 py-1.5 rounded-lg bg-red-950/80 border border-red-500/40 text-[11px] text-red-300">
                    {modalError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handlePushToTalk}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                      isTalking
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-orange-500 hover:bg-orange-600 text-white'
                    }`}
                  >
                    {isTalking ? 'End Push-to-Talk' : 'Push to Talk'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleVoiceCall}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                      inCall
                        ? 'bg-red-600/20 border-red-500 text-red-300'
                        : 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {inCall ? 'End Voice Call' : 'Start Voice Call'}
                  </button>
                </div>

                <form onSubmit={handleSendText} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Send a message to driver app..."
                    className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    className="px-3.5 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white rounded-xl text-xs font-bold"
                  >
                    Send
                  </button>
                </form>
                <p className="text-[10px] text-slate-500">
                  Voice connects via Jimi JC181 cabin speaker · Text syncs live to the FleetOS Driver App.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default DriverCameraPage;
