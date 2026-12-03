"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";

function menuPath(value: string) {
  try {
    const url = new URL(value, location.origin);
    const localCard = ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === location.port;
    if (url.origin !== location.origin && !localCard) return null;
    if (!/^\/menu\/[a-z0-9-]+\/?$/i.test(url.pathname)) return null;
    const token = url.searchParams.get("table");
    if (!token || !/^[a-f0-9]{48}$/.test(token)) return null;
    return url.pathname + "?table=" + token;
  } catch {
    return null;
  }
}

function decode(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement) {
  if (!width || !height) return undefined;
  const scale = Math.min(1, 1600 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return undefined;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(pixels.data, pixels.width, pixels.height)?.data;
}

export default function ScannerPage() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const request = useRef(0);
  const [liveAvailable, setLiveAvailable] = useState(false);
  const [camera, setCamera] = useState<"off" | "starting" | "on">("off");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  function releaseCamera() {
    request.current += 1;
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }

  useEffect(() => {
    setLiveAvailable(window.isSecureContext && !!navigator.mediaDevices?.getUserMedia);
    return releaseCamera;
  }, []);

  function openMenu(value: string) {
    releaseCamera();
    setCamera("off");
    const path = menuPath(value);
    if (!path) {
      setStatus("Scan a table QR card for this MenuQR site.");
      return;
    }
    setStatus("Table QR found. Opening the menu…");
    router.push(path);
  }

  async function startCamera() {
    const attempt = ++request.current;
    setStatus("");
    setCamera("starting");
    try {
      const capture = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (attempt !== request.current || !video.current) {
        capture.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = capture;
      video.current.srcObject = capture;
      await video.current.play();
      if (attempt !== request.current) return;
      setCamera("on");
      timer.current = window.setInterval(() => {
        const frame = video.current;
        if (!frame || frame.readyState < 2 || !canvas.current) return;
        const value = decode(frame, frame.videoWidth, frame.videoHeight, canvas.current);
        if (value) openMenu(value);
      }, 220);
    } catch {
      if (attempt !== request.current) return;
      releaseCamera();
      setCamera("off");
      setStatus("Camera unavailable. Use a QR photo instead.");
    }
  }

  async function readPhoto(file: File) {
    releaseCamera();
    setCamera("off");
    setBusy(true);
    setStatus("Reading the QR photo…");
    const url = URL.createObjectURL(file);
    try {
      const photo = new Image();
      photo.src = url;
      await photo.decode();
      const value = canvas.current && decode(photo, photo.naturalWidth, photo.naturalHeight, canvas.current);
      if (value) openMenu(value);
      else setStatus("No QR found. Try a sharp photo with the whole code in frame.");
    } catch {
      setStatus("Could not read that image. Try a JPEG or PNG photo.");
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }

  return <main className="service-shell">
    <div className="mx-auto max-w-md">
      <header className="service-head"><strong>MenuQR</strong></header>
      <h1>Scan your table QR</h1>
      <p className="mb-5">Use the QR card on your table to open the menu and order.</p>
      <video ref={video} autoPlay muted playsInline hidden={camera === "off"} className="mb-4 w-full rounded-lg bg-slate-200" />
      <canvas ref={canvas} hidden />
      <div className="flex flex-wrap gap-3">
        {liveAvailable && (camera === "off"
          ? <button className="service-action min-h-11" disabled={busy} onClick={startCamera}>Start camera</button>
          : <button className="btn-secondary min-h-11" onClick={() => { releaseCamera(); setCamera("off"); }}>Stop camera</button>)}
        <label className="btn-secondary relative inline-flex min-h-11 cursor-pointer items-center focus-within:ring-2 focus-within:ring-[#4D624B]">
          Take or upload QR photo
          <input className="sr-only" type="file" accept="image/*" disabled={busy} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void readPhoto(file);
          }} />
        </label>
      </div>
      {!liveAvailable && <p className="mt-4 text-sm text-slate-600">On this connection, use a photo or scan with your phone’s Camera app.</p>}
      <p role="status" className="mt-4">{status}</p>
    </div>
  </main>;
}
