import { useState, useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";
import jsQR from "jsqr";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { attendanceService } from "@/services/attendanceService";
import { toast } from "sonner";
import {
  Camera,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Clock,
  ShieldAlert,
} from "lucide-react";

interface MemberQrScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (result: any) => void;
  gymName?: string;
  mode?: "member" | "staff";
}

// Multi-engine image decoder for high-res mobile photos
async function decodeQrFromImageFile(file: File): Promise<string | null> {
  // Strategy 1: Native hardware BarcodeDetector (Chrome on Android)
  if (typeof window !== "undefined" && "BarcodeDetector" in window) {
    try {
      const barcodeDetector = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
      const imgBitmap = await createImageBitmap(file);
      const barcodes = await barcodeDetector.detect(imgBitmap);
      if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
        return barcodes[0].rawValue;
      }
    } catch (e) {
      console.warn("BarcodeDetector fallback:", e);
    }
  }

  // Strategy 2: Multi-scale Canvas + jsQR
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = reader.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    // Test multi scales: 1200px, 800px, 1600px
    const scales = [1200, 800, 1600];
    for (const maxDim of scales) {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);

      // Full frame decode
      try {
        const imageData = ctx.getImageData(0, 0, width, height);
        const code = jsQR(imageData.data, width, height, {
          inversionAttempts: "attemptBoth",
        });
        if (code && code.data) {
          return code.data;
        }
      } catch {}

      // Center 70% crop decode
      try {
        const cropW = Math.round(width * 0.7);
        const cropH = Math.round(height * 0.7);
        const cropX = Math.round((width - cropW) / 2);
        const cropY = Math.round((height - cropH) / 2);

        const centerData = ctx.getImageData(cropX, cropY, cropW, cropH);
        const centerCode = jsQR(centerData.data, cropW, cropH, {
          inversionAttempts: "attemptBoth",
        });
        if (centerCode && centerCode.data) {
          return centerCode.data;
        }
      } catch {}
    }
  } catch (e) {
    console.warn("jsQR decode error:", e);
  }

  return null;
}

export function MemberQrScannerModal({
  open,
  onOpenChange,
  onSuccess,
  gymName,
  mode = "member",
}: MemberQrScannerModalProps) {
  const [scannerState, setScannerState] = useState<"idle" | "scanning" | "processing" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<any | null>(null);

  // GPS state
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; accuracy?: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"acquiring" | "ready" | "error">("acquiring");
  const [gpsError, setGpsError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const containerId = "gymatrix-member-qr-reader";

  const isSecure = typeof window !== "undefined" && (window.isSecureContext || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  // Acquire GPS on open
  useEffect(() => {
    if (!open) return;

    setScannerState("idle");
    setErrorMessage(null);
    setSuccessData(null);
    setGpsStatus("acquiring");
    setGpsError(null);

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          });
          setGpsStatus("ready");
        },
        (err) => {
          setGpsStatus("error");
          setGpsError(
            err.code === 1
              ? "Location permission denied"
              : !isSecure
                ? "GPS requires HTTPS on mobile"
                : err.message || "GPS unavailable"
          );
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    } else {
      setGpsStatus("error");
      setGpsError("Geolocation not supported by browser");
    }
  }, [open, isSecure]);

  // Start scanner when dialog is open and element is mounted
  useEffect(() => {
    let isCancelled = false;

    if (open) {
      if (!isSecure) {
        setScannerState("error");
        setErrorMessage(
          "Mobile Chrome restricts continuous live video streams on unencrypted IP addresses (http://192.168.x.x). Tap 'Snap Photo of Gym QR Code' below to scan using your phone camera directly!"
        );
        return;
      }

      const timer = setTimeout(() => {
        if (!isCancelled) {
          startCamera();
        }
      }, 350);

      return () => {
        isCancelled = true;
        clearTimeout(timer);
        stopCamera();
      };
    } else {
      stopCamera();
    }
  }, [open, isSecure]);

  const startCamera = async () => {
    try {
      setScannerState("scanning");
      setErrorMessage(null);

      // Wait briefly if Dialog portal is still mounting the reader container
      let el = document.getElementById(containerId);
      if (!el) {
        await new Promise((r) => setTimeout(r, 200));
        el = document.getElementById(containerId);
      }
      if (!el) {
        throw new Error("Scanner container not ready");
      }

      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
        } catch {}
      }

      const html5Qr = new Html5Qrcode(containerId);
      scannerRef.current = html5Qr;

      const qrConfig = {
        fps: 12,
        qrbox: { width: 240, height: 240 },
        aspectRatio: 1.0,
      };

      const onScanSuccess = (decodedText: string) => {
        handleQrCodeScanned(decodedText);
      };

      try {
        await html5Qr.start(
          { facingMode: "environment" },
          qrConfig,
          onScanSuccess,
          () => {}
        );
      } catch (primaryErr: any) {
        // Fallback to any available camera (e.g., laptop webcam or devices where facingMode fails)
        const errName = primaryErr?.name || String(primaryErr || "");
        if (errName.includes("NotAllowedError") || errName.includes("PermissionDenied")) {
          throw primaryErr;
        }
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw primaryErr;
        }
        const preferred =
          cameras.find((c) => /back|rear|environment/i.test(c.label)) || cameras[0];
        await html5Qr.start(preferred.id, qrConfig, onScanSuccess, () => {});
      }
    } catch (err: any) {
      console.warn("Camera start failed:", err);
      setScannerState("error");
      const raw = err?.name || err?.message || String(err || "Unknown error");
      if (/NotAllowedError|PermissionDenied/i.test(raw)) {
        setErrorMessage(
          "Camera permission was denied or blocked by the browser. Click the camera/lock icon in your address bar to Allow Camera, or use 'Snap Photo of Gym QR Code' below."
        );
      } else if (/NotFoundError|DevicesNotFound/i.test(raw)) {
        setErrorMessage(
          "No camera was found on this device. Use 'Snap Photo of Gym QR Code' below to upload a photo."
        );
      } else if (/NotReadableError|TrackStartError/i.test(raw)) {
        setErrorMessage(
          "Camera is currently in use by another app or browser tab. Close it and retry, or use 'Snap Photo of Gym QR Code' below."
        );
      } else {
        setErrorMessage(
          `Camera could not start (${raw}). Please use 'Snap Photo of Gym QR Code' below or grant camera permissions.`
        );
      }
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch (e) {
        console.warn("Camera stop error:", e);
      } finally {
        scannerRef.current = null;
      }
    }
  };

  const handleQrCodeScanned = async (qrToken: string) => {
    if (!qrToken) return;

    await stopCamera();
    setScannerState("processing");

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([80, 40, 80]);
    }

    try {
      const res = mode === "staff"
        ? await attendanceService.staffQrCheckIn({
            qr_token: qrToken,
            latitude: coords?.latitude,
            longitude: coords?.longitude,
          })
        : await attendanceService.memberQrCheckIn({
            qr_token: qrToken,
            latitude: coords?.latitude,
            longitude: coords?.longitude,
          });

      setSuccessData(res);
      setScannerState("success");

      if (onSuccess) {
        onSuccess(res);
      }
      toast.success(res.message || "Attendance recorded successfully!");
    } catch (err: any) {
      setScannerState("error");
      setErrorMessage(err.message || "Failed to process QR check-in");
    }
  };

  const handleFileCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await stopCamera();
    setScannerState("processing");

    try {
      // 1. Try native BarcodeDetector & multi-scale jsQR
      let decodedText = await decodeQrFromImageFile(file);

      // 2. Fallback to html5Qr.scanFile if still not decoded
      if (!decodedText) {
        try {
          let html5Qr = scannerRef.current;
          if (!html5Qr) {
            html5Qr = new Html5Qrcode(containerId);
            scannerRef.current = html5Qr;
          }
          decodedText = await html5Qr.scanFile(file, true);
        } catch {}
      }

      if (decodedText) {
        await handleQrCodeScanned(decodedText);
      } else {
        throw new Error("Could not detect a QR code in the captured photo");
      }
    } catch (err: any) {
      console.warn("File scan error:", err);
      setScannerState("error");
      setErrorMessage(
        "Could not detect a valid QR code in the photo. Please ensure the QR standee is in focus, not glare-covered, and try snapping again."
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRetry = () => {
    setErrorMessage(null);
    setSuccessData(null);
    if (isSecure) {
      startCamera();
    } else {
      fileInputRef.current?.click();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-md p-0 overflow-hidden bg-card border border-border shadow-2xl rounded-2xl flex flex-col max-h-[92vh]">
        <DialogHeader className="p-4 sm:p-5 border-b border-border/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Camera className="h-5 w-5" />
            </div>
            <div className="min-w-0 pr-4">
              <DialogTitle className="text-base sm:text-lg font-bold truncate">
                {mode === "staff" ? "Clock In / Out Shift via QR" : "Scan Gym Entrance QR"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground truncate">
                {gymName || "Gym"} • {mode === "staff" ? "Staff & Trainer Attendance" : "Check-In / Check-Out"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Hidden Native Camera Photo Picker (Works on HTTP & HTTPS!) */}
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          capture="environment"
          onChange={handleFileCapture}
          className="hidden"
        />

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 overscroll-contain">
          {/* GPS Geofence Pill */}
          <div className="flex items-center justify-between p-2.5 rounded-xl border border-border/80 bg-muted/40 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              <div>
                <p className="font-semibold text-foreground text-xs leading-none">
                  GPS Geofence Status
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {gpsStatus === "ready" && coords
                    ? `Location locked (±${coords.accuracy}m)`
                    : gpsStatus === "acquiring"
                      ? "Acquiring GPS location..."
                      : gpsError || "GPS off / unavailable"}
                </p>
              </div>
            </div>
            <div>
              {gpsStatus === "ready" ? (
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] gap-1 font-semibold">
                  <CheckCircle2 className="h-3 w-3" /> Ready
                </Badge>
              ) : gpsStatus === "acquiring" ? (
                <Badge variant="outline" className="text-[10px] gap-1 bg-amber-500/10 text-amber-600 border-amber-500/30">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" /> Verifying
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] gap-1 text-muted-foreground">
                  Inactive
                </Badge>
              )}
            </div>
          </div>

          {/* VIEW 1: LIVE SCANNING */}
          {scannerState === "scanning" && (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-square flex items-center justify-center border border-border shadow-inner">
                <div id={containerId} className="w-full h-full" />

                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-56 h-56 border-2 border-primary/70 rounded-2xl relative shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                    <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-primary rounded-tl-md" />
                    <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-primary rounded-tr-md" />
                    <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-primary rounded-bl-md" />
                    <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-primary rounded-br-md" />
                    <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent animate-pulse absolute top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-center text-xs text-muted-foreground">
                  Point camera at the gym's printed Attendance QR standee
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full gap-2 text-xs h-9"
                >
                  <Camera className="h-3.5 w-3.5 text-primary" />
                  Or Snap Photo with Phone Camera
                </Button>
              </div>
            </div>
          )}

          {/* VIEW 2: PROCESSING */}
          {scannerState === "processing" && (
            <div className="flex flex-col items-center justify-center py-14 space-y-4">
              <div className="h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center animate-pulse">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
              <div className="text-center space-y-1">
                <p className="font-bold text-sm">Decoding QR Code & Verifying...</p>
                <p className="text-xs text-muted-foreground">
                  Analyzing image using high-speed optical recognition
                </p>
              </div>
            </div>
          )}

          {/* VIEW 3: SUCCESS */}
          {scannerState === "success" && (
            <div className="space-y-4 text-center py-4 animate-in zoom-in-95 duration-200">
              <div className="h-16 w-16 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center shadow-lg border border-emerald-500/30">
                <CheckCircle2 className="h-9 w-9" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-bold text-foreground">
                  {successData?.action === "CHECK_IN"
                    ? "Checked In Successfully!"
                    : successData?.action === "CHECK_OUT"
                      ? "Workout Session Completed!"
                      : "Session Status Verified"}
                </h3>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  {successData?.message}
                </p>
              </div>

              {/* Summary Card */}
              {successData?.record && (
                <div className="p-4 rounded-xl border border-border/80 bg-muted/30 text-xs text-left space-y-2.5 max-w-sm mx-auto">
                  <div className="flex justify-between items-center pb-2 border-b border-border/60">
                    <span className="text-muted-foreground font-medium">Date</span>
                    <span className="font-semibold text-foreground">
                      {successData.record.attendance_date}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-2 border-b border-border/60">
                    <span className="text-muted-foreground font-medium">Check-In Time</span>
                    <span className="font-mono font-semibold text-foreground">
                      {successData.record.check_in_time}
                    </span>
                  </div>
                  {successData.record.check_out_time && (
                    <div className="flex justify-between items-center pb-2 border-b border-border/60">
                      <span className="text-muted-foreground font-medium">Check-Out Time</span>
                      <span className="font-mono font-semibold text-foreground">
                        {successData.record.check_out_time}
                      </span>
                    </div>
                  )}
                  {successData.record.duration && (
                    <div className="flex justify-between items-center text-primary font-bold">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> Total Duration
                      </span>
                      <span>{successData.record.duration}</span>
                    </div>
                  )}
                </div>
              )}

              <Button
                onClick={() => onOpenChange(false)}
                className="w-full gradient-primary text-xs font-semibold h-10 mt-2"
              >
                Done
              </Button>
            </div>
          )}

          {/* VIEW 4: ERROR / INSECURE ORIGIN NOTICE */}
          {scannerState === "error" && (
            <div className="space-y-4 text-center py-2 animate-in fade-in-50">
              <div className="h-16 w-16 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center shadow-lg border border-primary/20">
                <Camera className="h-8 w-8" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-foreground">
                  {!isSecure ? "Instant Camera Scan" : "Check-In Verification"}
                </h3>
                <div className="p-3.5 rounded-xl bg-muted/50 border border-border text-xs text-muted-foreground text-left leading-relaxed">
                  {errorMessage}
                </div>
              </div>

              {/* The instant photo capture button */}
              <div className="space-y-2 pt-1">
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full gradient-primary text-xs gap-2 font-bold h-10 shadow-md"
                >
                  <Camera className="h-4 w-4" />
                  Snap Photo of Gym QR Code
                </Button>

                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="w-full text-xs h-9"
                >
                  Cancel
                </Button>
              </div>

              {/* Informational tip for dev setup */}
              {!isSecure && (
                <div className="p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-[11px] text-amber-700 dark:text-amber-400 text-left">
                  <p className="font-semibold flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5" /> Why did this happen?
                  </p>
                  <p className="mt-0.5 text-muted-foreground leading-normal">
                    Mobile Chrome restricts live video streams and GPS on unencrypted local network IP addresses (<code className="font-mono text-foreground">http://192.168.x.x</code>). Tapping <b>"Snap Photo of Gym QR Code"</b> uses your phone's native camera and works immediately without any errors!
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
