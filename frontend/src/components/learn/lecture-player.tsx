"use client";

import * as React from "react";
import {
  Pause,
  Play,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  FileText,
  ExternalLink,
} from "lucide-react";
import type { BackendLessonMaterial } from "@/lib/api/courses";
import { resolveMaterialUrl } from "@/lib/api/materials";

export interface LecturePlayerProps {
  lessonTitle?: string;
  sectionTitle?: string;
  instructorName?: string;
  durationMinutes?: number;
  contentType?: string;
  materials?: BackendLessonMaterial[];
  resumeSeconds?: number;
  onPositionChange?: (seconds: number) => void;
}

const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function LessonVideo({
  src,
  resumeSeconds,
  onPositionChange,
}: {
  src: string;
  resumeSeconds: number;
  onPositionChange?: (seconds: number) => void;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const lastSaveAt = React.useRef(0);

  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [isMuted, setIsMuted] = React.useState(false);
  const [rateIndex, setRateIndex] = React.useState(0);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const savePosition = React.useCallback(
    (video: HTMLVideoElement) => {
      if (video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) return;
      lastSaveAt.current = performance.now();
      onPositionChange?.(Math.floor(video.currentTime));
    },
    [onPositionChange],
  );

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video || !onPositionChange) return;

    function saveOnHide() {
      if (document.visibilityState === "hidden" && video) savePosition(video);
    }

    document.addEventListener("visibilitychange", saveOnHide);
    return () => {
      document.removeEventListener("visibilitychange", saveOnHide);
      savePosition(video);
    };
  }, [onPositionChange, savePosition]);

  React.useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  };

  const seekBy = (deltaSeconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const maxTime = Number.isFinite(video.duration) ? video.duration : 0;
    const next = Math.min(Math.max(0, video.currentTime + deltaSeconds), maxTime);
    video.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    const next = Number(e.target.value);
    if (!video || !Number.isFinite(next)) return;
    video.currentTime = next;
    setCurrentTime(next);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const cyclePlaybackRate = () => {
    const video = videoRef.current;
    const nextIdx = (rateIndex + 1) % PLAYBACK_RATES.length;
    setRateIndex(nextIdx);
    if (video) {
      video.playbackRate = PLAYBACK_RATES[nextIdx];
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      const target = containerRef.current || videoRef.current;
      if (target?.requestFullscreen) {
        await target.requestFullscreen();
      }
    } catch {
      // Ignore browser fullscreen permission errors
    }
  };

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      data-component="LessonVideoPlayer"
      className="lecture-player__video-wrapper_01 group relative aspect-video w-full overflow-hidden rounded-[15px] bg-black border border-[#e2e8f0] shadow-xs select-none"
    >
      <video
        ref={videoRef}
        src={src}
        className="lecture-player__video_01 h-full w-full object-contain bg-black cursor-pointer"
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={({ currentTarget }) => {
          setIsPlaying(false);
          savePosition(currentTarget);
        }}
        onLoadedMetadata={({ currentTarget: video }) => {
          if (Number.isFinite(video.duration)) {
            setDuration(video.duration);
          }
          if (resumeSeconds > 0 && Number.isFinite(video.duration)) {
            const clamped = Math.min(resumeSeconds, video.duration);
            video.currentTime = clamped;
            setCurrentTime(clamped);
          }
        }}
        onTimeUpdate={({ currentTarget: video }) => {
          setCurrentTime(video.currentTime);
          if (performance.now() - lastSaveAt.current >= 10_000) savePosition(video);
        }}
        onSeeked={({ currentTarget }) => savePosition(currentTarget)}
        onEnded={({ currentTarget }) => {
          setIsPlaying(false);
          savePosition(currentTarget);
        }}
      />

      {/* Interactive Video Controls Overlay */}
      <div className="lecture-player__controls_01 absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3 pt-8 transition-opacity duration-200">
        {/* Seek Bar */}
        <div className="relative flex items-center mb-2">
          <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2563eb] transition-[width] duration-75"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.5}
            value={currentTime}
            onChange={handleSeekInput}
            aria-label="Seek video timeline"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause video" : "Play video"}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2563eb] text-white hover:bg-[#1d4ed8] transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-white" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              title="Rewind 10s"
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10s"
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>

            <span className="font-mono text-[11px] text-white/90 pl-1">
              {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? "Unmute" : "Mute"}
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={cyclePlaybackRate}
              aria-label="Playback speed"
              className="rounded-md bg-white/15 px-2 py-1 font-mono text-[11px] font-bold text-white hover:bg-white/25 transition-colors cursor-pointer"
            >
              {PLAYBACK_RATES[rateIndex]}x
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" />
              ) : (
                <Maximize className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LecturePlayer({
  lessonTitle,
  sectionTitle,
  instructorName,
  durationMinutes,
  contentType,
  materials,
  resumeSeconds = 0,
  onPositionChange,
}: LecturePlayerProps = {}) {
  void sectionTitle;
  void instructorName;
  void durationMinutes;
  void contentType;

  const videoMaterial = materials?.find(
    ({ type, fileUrl }) =>
      Boolean(fileUrl) &&
      /^(https?:\/\/|\/(?!\/))/i.test(fileUrl) &&
      (type === "video" || /\.(mp4|webm|ogg|ogv|m3u8)(?:[?#]|$)/i.test(fileUrl)),
  );
  const slideMaterial = materials?.find(
    ({ type, fileUrl }) =>
      Boolean(fileUrl) &&
      /^(https?:\/\/|\/(?!\/))/i.test(fileUrl) &&
      (type === "slides" || type === "slide" || /\.pdf(?:[?#]|$)/i.test(fileUrl)),
  );

  const resolvedVideoUrl = videoMaterial ? resolveMaterialUrl(videoMaterial.fileUrl) : "";
  const resolvedSlideUrl = slideMaterial ? resolveMaterialUrl(slideMaterial.fileUrl) : "";
  const primaryMaterial = materials?.[0];

  if (videoMaterial) {
    return (
      <div data-component="LecturePlayer" className="lecture-player__container_01 w-full">
        <LessonVideo
          key={resolvedVideoUrl}
          src={resolvedVideoUrl}
          resumeSeconds={resumeSeconds}
          onPositionChange={onPositionChange}
        />
      </div>
    );
  }

  if (slideMaterial) {
    return (
      <div
        data-component="LecturePlayer"
        className="lecture-player__container_01 w-full overflow-hidden rounded-[15px] border border-[#e2e8f0] bg-white shadow-xs"
      >
        <div
          className="lecture-player__slides_01 h-[640px] w-full"
          data-component="SlideViewer"
        >
          <iframe
            key={resolvedSlideUrl}
            src={resolvedSlideUrl}
            title={lessonTitle || "Lesson Slides"}
            className="lecture-player__slide-frame_01 h-full w-full border-0 bg-white"
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-component="LecturePlayer"
      className="lecture-player__container_01 w-full rounded-[15px] border border-[#e2e8f0] bg-white p-6 shadow-xs space-y-3"
    >
      {primaryMaterial ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b1c30]">
              <FileText className="h-4 w-4 text-[#2563eb]" />
              <span>{lessonTitle || "Lesson Material"}</span>
            </span>
            {primaryMaterial.fileUrl.startsWith("http") && (
              <a
                href={primaryMaterial.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563eb] hover:underline"
              >
                <span>Open Material</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {primaryMaterial.transcript && (
            <p className="text-xs text-[#434655] leading-relaxed whitespace-pre-line">
              {primaryMaterial.transcript}
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-[#737686]">
          Review the lesson overview, quizzes, and discussions below.
        </p>
      )}
    </div>
  );
}
