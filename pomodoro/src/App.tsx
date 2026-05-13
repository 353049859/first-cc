import { useState, useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "@fontsource/inter";

const MODES = [
  { key: "focus", label: "专注", minutes: 25 },
  { key: "short", label: "短休", minutes: 5 },
  { key: "long", label: "长休", minutes: 15 },
] as const;

type ModeKey = (typeof MODES)[number]["key"];

const RING_RADIUS = 110;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

let audioCtx: AudioContext | null = null;

function playBeep() {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    for (let i = 0; i < 3; i++) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.value = 880;
      const t = audioCtx.currentTime + i * 0.2;
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  } catch {
    /* Audio not available */
  }
}

function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [mode, setMode] = useState<ModeKey>("focus");
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [completedFocus, setCompletedFocus] = useState(0);
  const [isPinned, setIsPinned] = useState(false);

  const modeRef = useRef(mode);
  const focusCountRef = useRef(completedFocus);
  const switchTimeoutRef = useRef<number>(0);
  const completedRef = useRef(false);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { focusCountRef.current = completedFocus; }, [completedFocus]);

  const currentMode = MODES.find((m) => m.key === mode)!;
  const totalTime = currentMode.minutes * 60;
  const progress = totalTime > 0 ? 1 - timeLeft / totalTime : 0;

  // Reset timer on mode change
  useEffect(() => {
    clearTimeout(switchTimeoutRef.current);
    setTimeLeft(currentMode.minutes * 60);
  }, [mode]);

  // Countdown interval
  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  // Timer completion handler
  useEffect(() => {
    if (timeLeft > 0) {
      completedRef.current = false;
      return;
    }
    // timeLeft === 0 but not actively running (paused at 0)
    if (!isRunning) {
      completedRef.current = true;
      return;
    }
    if (completedRef.current) return;

    completedRef.current = true;
    setIsRunning(false);
    playBeep();

    const curMode = modeRef.current;
    clearTimeout(switchTimeoutRef.current);

    if (curMode === "focus") {
      const newCount = focusCountRef.current + 1;
      focusCountRef.current = newCount;
      setCompletedFocus(newCount);

      switchTimeoutRef.current = setTimeout(() => {
        setMode(newCount % 4 === 0 ? "long" : "short");
      }, 1500);
    } else {
      switchTimeoutRef.current = setTimeout(() => {
        setMode("focus");
      }, 1500);
    }
  }, [timeLeft, isRunning]);

  // Cleanup on unmount
  useEffect(() => {
    return () => clearTimeout(switchTimeoutRef.current);
  }, []);

  const handleModeChange = (newMode: ModeKey) => {
    clearTimeout(switchTimeoutRef.current);
    setIsRunning(false);
    setMode(newMode);
  };

  const startPause = () => {
    if (timeLeft === 0) {
      setTimeLeft(currentMode.minutes * 60);
      setIsRunning(true);
    } else {
      setIsRunning((prev) => !prev);
    }
  };

  const reset = () => {
    clearTimeout(switchTimeoutRef.current);
    setIsRunning(false);
    setTimeLeft(currentMode.minutes * 60);
  };

  const togglePin = async () => {
    try {
      const win = getCurrentWindow();
      const newPinned = !isPinned;
      await win.setAlwaysOnTop(newPinned);
      setIsPinned(newPinned);
    } catch {
      /* Tauri API not available */
    }
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const timeStr = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  return (
    <div className={`${darkMode ? "dark" : ""}`}>
      <main
        className="
          relative w-[380px] h-[520px]
          flex flex-col items-center
          rounded-[28px] overflow-hidden
          bg-white/15 dark:bg-black/30
          backdrop-blur-[50px]
          border border-white/30 dark:border-white/10
          shadow-[0_8px_32px_rgba(0,0,0,0.12)]
        "
      >
        {/* === 拖拽区域 + 模式切换 === */}
        <div
          data-tauri-drag-region
          className="w-full pt-14 pb-3 flex flex-col items-center"
        >
          <div className="inline-flex gap-1 bg-black/[0.06] dark:bg-white/[0.08] rounded-full p-[3px]">
            {MODES.map((m) => (
              <button
                key={m.key}
                onClick={() => handleModeChange(m.key)}
                className={`
                  px-5 py-[5px] rounded-full text-[13px] font-medium
                  transition-all duration-300
                  ${mode === m.key
                    ? "bg-white/90 text-black shadow-sm"
                    : "text-black/50 dark:text-white/50 hover:text-black/70 dark:hover:text-white/70"
                  }
                `}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* === 环形进度 + 倒计时 === */}
        <div className="flex-1 flex items-center justify-center relative">
          <svg width="260" height="260" viewBox="0 0 260 260" className="drop-shadow-sm">
            {/* 背景环 */}
            <circle
              cx="130"
              cy="130"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-black/[0.08] dark:text-white/[0.08]"
            />
            {/* 进度环 */}
            <circle
              cx="130"
              cy="130"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
              transform="rotate(-90 130 130)"
              className="text-blue-500 transition-all duration-1000 ease-linear"
            />
            {/* 进度环发光效果 */}
            <circle
              cx="130"
              cy="130"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
              transform="rotate(-90 130 130)"
              className={`text-blue-500/20 blur-sm transition-all duration-1000 ease-linear ${isRunning ? "animate-pulse-ring" : ""}`}
            />
          </svg>

          {/* 中央时间 */}
          <div className="absolute flex flex-col items-center animate-elastic">
            <span className="text-[64px] font-[350] tabular-nums tracking-[-2px] text-black dark:text-white leading-none">
              {timeStr}
            </span>
            <span className="text-[11px] font-medium tracking-[3px] text-black/35 dark:text-white/35 mt-2 uppercase">
              {currentMode.label.toUpperCase()}
            </span>
          </div>
        </div>

        {/* === 控制按钮 === */}
        <div className="pb-14 flex items-center justify-center gap-6">
          {/* 重置按钮 */}
          <button
            onClick={reset}
            className="
              w-11 h-11 rounded-full
              bg-black/[0.06] dark:bg-white/[0.08]
              flex items-center justify-center
              text-black/40 dark:text-white/40
              transition-all duration-300
              hover:scale-110 active:scale-90
              hover:bg-black/[0.12] dark:hover:bg-white/[0.14]
              hover:text-black/60 dark:hover:text-white/60
              active:text-black/80 dark:active:text-white/80
            "
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <rect x="4" y="4" width="6" height="16" rx="1" />
              <rect x="14" y="4" width="6" height="16" rx="1" />
            </svg>
          </button>

          {/* 开始/暂停按钮 */}
          <button
            onClick={startPause}
            className="
              w-[68px] h-[68px] rounded-full
              bg-black/[0.08] dark:bg-white/[0.10]
              backdrop-blur-[10px]
              flex items-center justify-center
              text-black dark:text-white
              transition-all duration-300
              hover:scale-110 active:scale-90
              hover:bg-black/[0.14] dark:hover:bg-white/[0.16]
              shadow-lg shadow-black/5 dark:shadow-black/20
            "
          >
            {isRunning ? (
              /* 暂停图标 */
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              /* 播放图标 */
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="ml-[3px]"
              >
                <polygon points="6,3 20,12 6,21" />
              </svg>
            )}
          </button>

          {/* 置顶按钮 */}
          <button
            onClick={togglePin}
            className={`
              w-11 h-11 rounded-full
              flex items-center justify-center
              transition-all duration-300
              hover:scale-110 active:scale-90
              ${
                isPinned
                  ? "bg-blue-500/15 text-blue-500 hover:bg-blue-500/25"
                  : "bg-black/[0.06] dark:bg-white/[0.08] text-black/40 dark:text-white/40 hover:bg-black/[0.12] dark:hover:bg-white/[0.14] hover:text-black/60 dark:hover:text-white/60"
              }
            `}
          >
            {isPinned ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7Zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5Z" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7Z" />
                <circle cx="12" cy="9" r="2.5" />
              </svg>
            )}
          </button>
        </div>

        {/* === 深色/浅色切换 === */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className="
            absolute top-4 right-4
            w-[30px] h-[30px] rounded-full
            bg-black/[0.05] dark:bg-white/[0.08]
            flex items-center justify-center
            text-black/40 dark:text-white/50
            text-sm
            transition-all duration-300
            hover:scale-110 active:scale-90
            hover:bg-black/[0.10] dark:hover:bg-white/[0.12]
          "
        >
          {darkMode ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5" />
              <path d="M12 1v2" />
              <path d="M12 21v2" />
              <path d="M4.22 4.22l1.42 1.42" />
              <path d="M18.36 18.36l1.42 1.42" />
              <path d="M1 12h2" />
              <path d="M21 12h2" />
              <path d="M4.22 19.78l1.42-1.42" />
              <path d="M18.36 5.64l1.42-1.42" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2a10 10 0 1 0 10 10 8 8 0 0 1-10-10Z" />
            </svg>
          )}
        </button>
      </main>
    </div>
  );
}

export default App;
