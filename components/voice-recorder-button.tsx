"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, Square } from "lucide-react";
import { getRealtimeTranscriptionToken } from "@/lib/api";

const MAX_RECORDING_MS = 180_000;

type VoiceRecorderButtonProps = {
  stopSignal?: number;
  onStart: () => void;
  onTranscriptChange: (text: string) => void;
  onRecordingChange: (recording: boolean) => void;
  onError: (message: string) => void;
  onLimitReached: () => void;
};

export function VoiceRecorderButton({ stopSignal = 0, onStart, onTranscriptChange, onRecordingChange, onError, onLimitReached }: VoiceRecorderButtonProps) {
  const connectionRef = useRef<RTCPeerConnection | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const committedTextRef = useRef("");
  const partialTextByItemRef = useRef(new Map<string, string>());
  const closeTimerRef = useRef<number | null>(null);
  const limitTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const stopSignalRef = useRef(stopSignal);
  const cancelStartRef = useRef(false);
  const stoppingRef = useRef(false);
  const mountedRef = useRef(true);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [remaining, setRemaining] = useState(60);

  const clearTimers = useCallback(() => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    if (limitTimerRef.current !== null) window.clearTimeout(limitTimerRef.current);
    if (countdownTimerRef.current !== null) window.clearInterval(countdownTimerRef.current);
    closeTimerRef.current = null;
    limitTimerRef.current = null;
    countdownTimerRef.current = null;
  }, []);

  const finish = useCallback((connection: RTCPeerConnection) => {
    if (connectionRef.current !== connection) return;
    connectionRef.current = null;
    clearTimers();
    dataChannelRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    try { connection.close(); } catch { /* ya estaba cerrada */ }
    stoppingRef.current = false;
    if (!mountedRef.current) return;
    setRecording(false);
    setStarting(false);
    setRemaining(60);
    onRecordingChange(false);
  }, [clearTimers, onRecordingChange]);

  const stopRecording = useCallback((reachedLimit = false) => {
    const connection = connectionRef.current;
    if (!connection || stoppingRef.current) return;
    stoppingRef.current = true;
    if (reachedLimit) onLimitReached();
    if (limitTimerRef.current !== null) window.clearTimeout(limitTimerRef.current);
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;

    try {
      if (dataChannelRef.current?.readyState === "open") {
        dataChannelRef.current.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
        closeTimerRef.current = window.setTimeout(() => finish(connection), 1_200);
      } else {
        finish(connection);
      }
    } catch {
      finish(connection);
    }
  }, [finish, onLimitReached]);

  const emitTranscript = useCallback(() => {
    const text = [committedTextRef.current, ...partialTextByItemRef.current.values()]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    onTranscriptChange(text.slice(0, 500));
  }, [onTranscriptChange]);

  const startRecording = useCallback(async () => {
    if (recording || starting) return;
    cancelStartRef.current = false;
    setStarting(true);
    committedTextRef.current = "";
    partialTextByItemRef.current.clear();
    onTranscriptChange("");
    onStart();

    let connection: RTCPeerConnection | null = null;
    let mediaStream: MediaStream | null = null;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!mountedRef.current || cancelStartRef.current) {
        mediaStream.getTracks().forEach((track) => track.stop());
        setStarting(false);
        onRecordingChange(false);
        return;
      }

      const activeStream = mediaStream;
      connection = new RTCPeerConnection();
      connectionRef.current = connection;
      mediaStreamRef.current = activeStream;
      activeStream.getTracks().forEach((track) => connection?.addTrack(track, activeStream));

      const dataChannel = connection.createDataChannel("oai-events");
      dataChannelRef.current = dataChannel;
      dataChannel.addEventListener("message", (event) => {
        let payload: { type?: string; item_id?: string; delta?: string; transcript?: string; error?: string | { message?: string } };
        try {
          payload = JSON.parse(String(event.data)) as typeof payload;
        } catch {
          return;
        }

        const itemId = payload.item_id ?? "current";
        if (payload.type === "conversation.item.input_audio_transcription.delta" && payload.delta) {
          partialTextByItemRef.current.set(itemId, `${partialTextByItemRef.current.get(itemId) ?? ""}${payload.delta}`);
          emitTranscript();
        }
        if (payload.type === "conversation.item.input_audio_transcription.completed") {
          const transcript = payload.transcript?.trim() || partialTextByItemRef.current.get(itemId)?.trim() || "";
          partialTextByItemRef.current.delete(itemId);
          if (transcript) {
            committedTextRef.current = [committedTextRef.current, transcript].filter(Boolean).join(" ").trim();
            emitTranscript();
          }
        }
        if (payload.type === "error") {
          const message = typeof payload.error === "string" ? payload.error : payload.error?.message;
          onError(message || "OpenAI detuvo la transcripción.");
          finish(connection as RTCPeerConnection);
        }
      });
      connection.addEventListener("connectionstatechange", () => {
        if (connection?.connectionState === "failed" || connection?.connectionState === "closed") finish(connection);
      });

      const dataChannelReady = new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("OpenAI tardó demasiado en conectar la transcripción.")), 15_000);
        const onOpen = () => { window.clearTimeout(timeout); resolve(); };
        const onError = () => { window.clearTimeout(timeout); reject(new Error("No se pudo conectar con OpenAI Realtime.")); };
        dataChannel.addEventListener("open", onOpen, { once: true });
        dataChannel.addEventListener("error", onError, { once: true });
        if (dataChannel.readyState === "open") onOpen();
      });

      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      if (!offer.sdp) throw new Error("El navegador no pudo preparar el audio.");
      const { clientSecret } = await getRealtimeTranscriptionToken();
      const answerResponse = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        body: offer.sdp,
        headers: { Authorization: `Bearer ${clientSecret}`, "Content-Type": "application/sdp" },
      });
      const answerSdp = await answerResponse.text();
      if (!answerResponse.ok) {
        let message = `OpenAI no pudo iniciar la transcripción (${answerResponse.status}).`;
        try {
          const payload = JSON.parse(answerSdp) as { error?: { message?: string } | string };
          if (typeof payload.error === "string") message = payload.error;
          else if (payload.error?.message) message = payload.error.message;
        } catch {
          // OpenAI puede devolver texto plano en errores de negociación WebRTC.
        }
        throw new Error(message);
      }
      await connection.setRemoteDescription({ type: "answer", sdp: answerSdp });
      await dataChannelReady;
      if (!mountedRef.current || cancelStartRef.current) {
        finish(connection);
        return;
      }

      const startedAt = Date.now();
      setStarting(false);
      setRecording(true);
      setRemaining(60);
      onRecordingChange(true);
      countdownTimerRef.current = window.setInterval(() => {
        const secondsLeft = Math.max(0, Math.ceil((MAX_RECORDING_MS - (Date.now() - startedAt)) / 1_000));
        setRemaining(secondsLeft);
      }, 250);
      limitTimerRef.current = window.setTimeout(() => stopRecording(true), MAX_RECORDING_MS);
    } catch (error) {
      if (connection) finish(connection);
      else mediaStream?.getTracks().forEach((track) => track.stop());
      setStarting(false);
      onRecordingChange(false);
      if (cancelStartRef.current) return;
      onError(error instanceof Error ? error.message : "No se pudo iniciar la grabación.");
    }
  }, [emitTranscript, finish, onError, onRecordingChange, onStart, onTranscriptChange, recording, starting, stopRecording]);

  useEffect(() => {
    if (stopSignalRef.current !== stopSignal) {
      stopSignalRef.current = stopSignal;
      if (recording) stopRecording();
      else if (starting) cancelStartRef.current = true;
    }
  }, [recording, starting, stopRecording, stopSignal]);

  useEffect(() => () => {
    mountedRef.current = false;
    cancelStartRef.current = true;
    clearTimers();
    if (connectionRef.current) {
      try { connectionRef.current.close(); } catch { /* ya estaba cerrada */ }
      connectionRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    dataChannelRef.current = null;
  }, [clearTimers]);

  function handleClick() {
    if (starting) return;
    if (recording) stopRecording();
    else void startRecording();
  }

  const label = starting ? "Preparando grabación" : recording ? `Detener grabación (${formatTime(remaining)})` : "Grabar productos por voz";
  return <button type="button" onClick={handleClick} aria-label={label} title={label} className={`flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 transition active:scale-95 disabled:opacity-50 ${recording ? "bg-app-accent/15 text-app-accent" : "text-app-primary hover:bg-app-primary/10"}`}>
    {starting ? <LoaderCircle size={20} className="animate-spin" /> : recording ? <Square size={18} fill="currentColor" /> : <Mic size={21} />}
    {recording && <span className="text-[11px] font-bold tabular-nums">{formatTime(remaining)}</span>}
  </button>;
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
