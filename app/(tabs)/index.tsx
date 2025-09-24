// app/(tabs)/index.tsx
import { Audio } from "expo-av";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

type Mode = "storm" | "drizzle";

const BOX_W = 300;
const BOX_H = 300;
const R1 = 12;

const S_STORM   = require("../../assets/sounds/rain_storm.mp3");
const S_DRIZZLE = require("../../assets/sounds/rain_drizzle.mp3");

const rand = (min: number, max: number) => Math.random() * (max - min) + min;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// 8~20초 랜덤 전환
function useRandomMode(minMs = 8000, maxMs = 20000) {
  const [mode, setMode] = useState<Mode>("drizzle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const schedule = () => {
      timerRef.current = setTimeout(() => {
        setMode((m) => (m === "storm" ? "drizzle" : "storm"));
        schedule();
      }, rand(minMs, maxMs));
    };
    schedule();
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [minMs, maxMs]);
  return mode;
}

/** 빗줄기 + 파동 하나 */
function DropRipple({
  x, delay, fallMin, fallMax, rippleDuration, rippleScaleTo, color, dropW, dropH,
}: {
  x: number; delay: number; fallMin: number; fallMax: number;
  rippleDuration: number; rippleScaleTo: number; color: string; dropW: number; dropH: number;
}) {
  const ty = useRef(new Animated.Value(-30)).current;
  const dropOpacity = useRef(new Animated.Value(0)).current;
  const r1 = useRef(new Animated.Value(0)).current;
  const r2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fallDuration = rand(fallMin, fallMax);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(ty, { toValue: -30, duration: 0, useNativeDriver: true }),
          Animated.timing(dropOpacity, { toValue: 0, duration: 0, useNativeDriver: true }),
          Animated.timing(r1, { toValue: 0, duration: 0, useNativeDriver: false }),
          Animated.timing(r2, { toValue: 0, duration: 0, useNativeDriver: false }),
        ]),
        Animated.parallel([
          Animated.timing(ty, { toValue: BOX_H - R1 * 2, duration: fallDuration, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.timing(dropOpacity, { toValue: 0.95, duration: 100, useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(dropOpacity, { toValue: 0, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(r1, { toValue: 1, duration: rippleDuration, easing: Easing.out(Easing.quad), useNativeDriver: false }),
          Animated.sequence([
            Animated.delay(rippleDuration * 0.25),
            Animated.timing(r2, { toValue: 1, duration: rippleDuration, easing: Easing.out(Easing.quad), useNativeDriver: false }),
          ]),
        ]),
        Animated.delay(rand(30, 140)),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, fallMin, fallMax, rippleDuration]);

  const rippleStyle = (anim: Animated.Value) => ({
    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.2, rippleScaleTo] }) }],
    opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
  });

  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.dropBase,
          { left: x, width: dropW, height: dropH, backgroundColor: color, transform: [{ translateY: ty }] , opacity: dropOpacity },
        ]}
      />
      <Animated.View style={[styles.rippleBase, { left: x - R1, top: BOX_H - R1 * 2, borderColor: color }, rippleStyle(r1)]} />
      <Animated.View style={[styles.rippleBase, { left: x - R1, top: BOX_H - R1 * 2, borderColor: color }, rippleStyle(r2)]} />
    </>
  );
}

export default function HomeScreen() {
  const mode = useRandomMode();

  // 배경색 보간
  const bg = useRef(new Animated.Value(0)).current;
  const bgColor = bg.interpolate({ inputRange: [0, 1], outputRange: ["#1a1f29", "#05080d"] });
  useEffect(() => {
    Animated.timing(bg, { toValue: mode === "storm" ? 1 : 0, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
  }, [mode]);

  // 사운드
  const stormRef = useRef<Audio.Sound | null>(null);
  const drizzleRef = useRef<Audio.Sound | null>(null);
  const loadedRef = useRef(false);

  // 현재 재생 트랙의 wobble interval
  const wobbleIdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clearWobble = () => { if (wobbleIdRef.current) { clearInterval(wobbleIdRef.current); wobbleIdRef.current = null; } };

  // 부드러운 곡선 페이드 (EaseInOutSine)
  const fade = async (from: Audio.Sound | null, to: Audio.Sound | null) => {
    if (!to) return;

    // to 재생 보장
    const toStatus0 = await to.getStatusAsync();
    if ("isPlaying" in toStatus0 && !toStatus0.isPlaying) {
      try { await to.playAsync(); } catch {}
    }

    // 랜덤 목표 볼륨(자연스러운 높낮이)
    const toTarget   = rand(0.6, 1.0);
    const fromTarget = 0;

    // 시작 볼륨 읽기(타입 가드)
    const fromStatus = from ? await from.getStatusAsync() : null;
    const toStatus   = to   ? await to.getStatusAsync()   : null;

    const fromStartVol = fromStatus && "volume" in fromStatus ? (fromStatus.volume ?? 0.8) : 0.8;
    const toStartVol   = toStatus   && "volume" in toStatus   ? (toStatus.volume ?? 0)     : 0;

    const steps = 24;          // 더 촘촘하게
    const interval = 50;       // 총 1.2초
    let i = 0;

    // 기존 wobble 중지 (트랙 전환이므로)
    clearWobble();

    const id = setInterval(async () => {
      i++;
      const t = i / steps;
      // easeInOutSine
      const eased = Math.sin((t * Math.PI) / 2);

      try {
        if (to)   await to.setVolumeAsync(clamp(toStartVol   + (toTarget   - toStartVol)   * eased, 0, 1));
        if (from) await from.setVolumeAsync(clamp(fromStartVol + (fromTarget - fromStartVol) * eased, 0, 1));
      } catch {}

      if (i >= steps) {
        clearInterval(id);
        try {
          if (from) await from.setVolumeAsync(0);
          if (to)   await to.setVolumeAsync(toTarget);
        } catch {}
        // 페이드 완료 후 wobble 시작
        startWobble(to, toTarget);
      }
    }, interval);
  };

  // 현재 트랙에 미세한 볼륨 흔들림(자연스러움)
  const startWobble = (snd: Audio.Sound | null, base: number) => {
    if (!snd) return;
    clearWobble();
    // 0.04~0.08 범위의 진폭, 2.5~4.5초 주기
    const amp = rand(0.04, 0.08);
    const period = rand(2500, 4500);
    const started = Date.now();
    wobbleIdRef.current = setInterval(async () => {
      const t = (Date.now() - started) / period;         // 1 주기 ≈ period ms
      const delta = Math.sin(t * 2 * Math.PI) * amp;
      try { await snd.setVolumeAsync(clamp(base + delta, 0, 1)); } catch {}
    }, 120);
  };

  // 최초 로드
  useEffect(() => {
    let mounted = true;
    (async () => {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      const s = new Audio.Sound();
      const d = new Audio.Sound();
      await s.loadAsync(S_STORM,   { isLooping: true, volume: 0 });
      await d.loadAsync(S_DRIZZLE, { isLooping: true, volume: 0 });
      if (!mounted) { await s.unloadAsync(); await d.unloadAsync(); return; }

      stormRef.current = s;
      drizzleRef.current = d;

      // 초기 모드 트랙 재생
      const on = mode === "storm" ? s : d;
      const initVol = rand(0.6, 1.0);
      await on.setVolumeAsync(initVol);
      await on.playAsync();
      startWobble(on, initVol);

      loadedRef.current = true;
    })();

    return () => {
      mounted = false;
      clearWobble();
      (async () => {
        try { await stormRef.current?.unloadAsync(); } catch {}
        try { await drizzleRef.current?.unloadAsync(); } catch {}
      })();
    };
  }, []); // mount 1회

  // 모드 바뀔 때 자연스러운 전환
  useEffect(() => {
    if (!loadedRef.current) return;
    if (mode === "storm") fade(drizzleRef.current, stormRef.current);
    else                  fade(stormRef.current,   drizzleRef.current);
  }, [mode]);

  // 모드별 파라미터
  const cfg = useMemo(() => (
    mode === "storm"
      ? { NUM: 28, fallMin: 350, fallMax: 650, rippleDuration: 500, rippleScaleTo: 1.6, color: "#66c2ff", dropW: 2, dropH: 32 }
      : { NUM:  8, fallMin: 900, fallMax:1500, rippleDuration:1400, rippleScaleTo: 3.0, color: "#7ecbff", dropW: 3, dropH: 20 }
  ), [mode]);

  const drops = useMemo(() =>
    Array.from({ length: cfg.NUM }, (_, i) => ({
      x: Math.floor(rand(10, BOX_W - 10)),
      delay: i * (mode === "storm" ? 90 : 220) + rand(0, mode === "storm" ? 180 : 400),
    }))
  , [cfg.NUM, mode]);

  // 렌더
  const bgAnimStyle = { backgroundColor: bgColor };
  return (
    <Animated.View style={[styles.container, bgAnimStyle]}>
      <View style={styles.box}>
        {drops.map((d, i) => (
          <DropRipple
            key={`${mode}-${i}`}
            x={d.x}
            delay={d.delay}
            fallMin={cfg.fallMin}
            fallMax={cfg.fallMax}
            rippleDuration={cfg.rippleDuration}
            rippleScaleTo={cfg.rippleScaleTo}
            color={cfg.color}
            dropW={cfg.dropW}
            dropH={cfg.dropH}
          />
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
  box: { width: BOX_W, height: BOX_H, backgroundColor: "black", borderRadius: 20, overflow: "hidden" },
  dropBase: { position: "absolute", top: -30, borderRadius: 0 },
  rippleBase: { position: "absolute", width: R1 * 2, height: R1 * 2, borderRadius: R1, borderWidth: 2, opacity: 0 },
});
