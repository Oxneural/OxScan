"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, QrCode, Upload, VideoOff } from "lucide-react";
import jsQR from "jsqr";

function menuPath(value: string) {
  try {
    const url = new URL(value, location.origin);
    const localCard =
      ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.port === location.port;
    if (url.origin !== location.origin && !localCard) return null;
    if (!/^\/menu\/[a-z0-9-]+\/?$/i.test(url.pathname)) return null;
    const token = url.searchParams.get("table");
    if (!token || !/^[a-f0-9]{48}$/.test(token)) return null;
    return url.pathname + "?table=" + token;
  } catch {
    return null;
  }
}

function decode(
  source: CanvasImageSource,
  width: number,
  height: number,
  canvas: HTMLCanvasElement,
) {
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
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }

  useEffect(() => {
    setLiveAvailable(
      window.isSecureContext && !!navigator.mediaDevices?.getUserMedia,
    );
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
      const capture = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (attempt !== request.current || !video.current) {
        capture.getTracks().forEach((track) => track.stop());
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
        const value = decode(
          frame,
          frame.videoWidth,
          frame.videoHeight,
          canvas.current,
        );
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
      const value =
        canvas.current &&
        decode(photo, photo.naturalWidth, photo.naturalHeight, canvas.current);
      if (value) openMenu(value);
      else
        setStatus(
          "No QR found. Try a sharp photo with the whole code in frame.",
        );
    } catch {
      setStatus("Could not read that image. Try a JPEG or PNG photo.");
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="bg-surface border-b border-line px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
            <QrCode className="w-5 h-5 text-white" />
          </div>
          <strong className="font-display text-lg font-semibold text-ink">
            MenuQR
          </strong>
        </div>
        <Link href="/login" className="btn-outline px-3 py-1.5 min-h-[36px] text-xs">
          Staff Sign In
        </Link>
      </header>

      <main className="max-w-md mx-auto px-4 py-8">
        <section className="card p-6 space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
              Scan your table QR
            </h1>
            <p className="text-sm text-ink-muted mt-1">
              Use the QR card on your table to open the menu and order.
            </p>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-line bg-surface-muted">
            <video
              ref={video}
              autoPlay
              muted
              playsInline
              hidden={camera === "off"}
              className="w-full aspect-square object-cover"
            />
            {camera === "off" && (
              <div className="py-12 px-4 text-center text-ink-muted space-y-2">
                <Camera className="w-10 h-10 mx-auto text-primary" />
                <p className="text-xs">
                  Point your camera at the table card or upload a photo of the QR code.
                </p>
              </div>
            )}
          </div>

          <canvas ref={canvas} hidden />

          <div className="flex flex-wrap gap-3">
            {liveAvailable &&
              (camera === "off" ? (
                <button
                  type="button"
                  className="btn-primary flex-1 min-h-11 text-xs sm:text-sm"
                  disabled={busy}
                  onClick={startCamera}
                >
                  <Camera className="w-4 h-4" />
                  <span>Start camera</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary flex-1 min-h-11 text-xs sm:text-sm"
                  onClick={() => {
                    releaseCamera();
                    setCamera("off");
                  }}
                >
                  <VideoOff className="w-4 h-4" />
                  <span>Stop camera</span>
                </button>
              ))}

            <label className="btn-outline flex-1 min-h-11 cursor-pointer text-xs sm:text-sm focus-within:ring-2 focus-within:ring-primary/30">
              <Upload className="w-4 h-4 text-primary" />
              <span>Take or upload QR photo</span>
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void readPhoto(file);
                }}
              />
            </label>
          </div>

          {!liveAvailable && (
            <p className="text-xs text-ink-muted">
              On this connection, use a photo or scan with your phone&apos;s Camera
              app.
            </p>
          )}

          {status && (
            <p
              role="status"
              className="text-xs font-medium text-primary bg-surface-subtle border border-line rounded-xl px-3.5 py-2.5"
            >
              {status}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
