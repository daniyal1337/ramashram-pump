"use client";

import * as React from "react";
import { Camera, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Attachment } from "@/data/types";

/**
 * Takes a photo from the device camera only. There is deliberately no file
 * input, so a picture from the gallery or disk cannot be used instead.
 */
export function CameraCapture({
  label,
  photo,
  onChange,
}: {
  label: string;
  photo: Attachment | null;
  onChange: (photo: Attachment | null) => void;
}) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const [live, setLive] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const stop = React.useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLive(false);
  }, []);

  React.useEffect(() => stop, [stop]);

  const start = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser cannot open the camera. Use a phone browser over HTTPS.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setLive(true);
      // The <video> mounts once `live` is true.
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setError("Camera permission was denied or no camera was found.");
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    // Cap the long side so the stored photo stays small.
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.8);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    onChange({
      name: `pump-photo-${stamp}.jpg`,
      type: "image/jpeg",
      size: Math.round((url.length * 3) / 4),
      url,
    });
    stop();
  };

  return (
    <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <Camera className="size-3.5 text-primary" />
        {label}
      </div>
      <div className="text-[11px] text-muted-foreground">
        Camera only: take the photo live, gallery uploads are not allowed.
      </div>

      {photo && !live && (
        <img
          src={photo.url}
          alt={label}
          className="max-h-56 w-full rounded-lg border object-contain"
        />
      )}

      {live && (
        <video
          ref={videoRef}
          playsInline
          muted
          className="max-h-64 w-full rounded-lg border bg-black object-contain"
        />
      )}

      {error && <div className="text-[11px] font-medium text-danger">{error}</div>}

      <div className="flex flex-wrap gap-2">
        {live ? (
          <>
            <Button type="button" size="sm" className="flex-1" onClick={capture}>
              <Camera className="size-3.5" /> Capture
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={stop}>
              <X className="size-3.5" /> Cancel
            </Button>
          </>
        ) : photo ? (
          <>
            <Button type="button" size="sm" variant="outline" onClick={start}>
              <RotateCcw className="size-3.5" /> Retake
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
              <X className="size-3.5 text-danger" /> Remove
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={start}>
            <Camera className="size-3.5" /> Open Camera
          </Button>
        )}
      </div>
    </div>
  );
}
