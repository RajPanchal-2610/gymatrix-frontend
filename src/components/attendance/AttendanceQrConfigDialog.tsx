import { useState, useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { attendanceService } from "@/services/attendanceService";
import { toast } from "sonner";
import {
  QrCode,
  MapPin,
  Printer,
  Download,
  RefreshCw,
  LocateFixed,
  ShieldCheck,
  ExternalLink,
  AlertTriangle,
  Loader2,
} from "lucide-react";

interface AttendanceQrConfigDialogProps {
  gymId?: number;
  trigger?: React.ReactNode;
}

export function AttendanceQrConfigDialog({ gymId, trigger }: AttendanceQrConfigDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [locating, setLocating] = useState(false);

  // Config state
  const [config, setConfig] = useState<{
    gym_id?: number;
    gym_name?: string;
    gym_logo?: string;
    qr_token?: string;
    latitude?: number | null;
    longitude?: number | null;
    radius_meters?: number;
    geofence_enabled?: boolean;
  }>({});

  const [latInput, setLatInput] = useState("");
  const [lonInput, setLonInput] = useState("");
  const [radiusInput, setRadiusInput] = useState("100");
  const [geofenceEnabled, setGeofenceEnabled] = useState(false);

  const posterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      loadConfig();
    }
  }, [open, gymId]);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const data = await attendanceService.getAttendanceConfig(gymId);
      setConfig(data);
      setLatInput(data.latitude != null ? String(data.latitude) : "");
      setLonInput(data.longitude != null ? String(data.longitude) : "");
      setRadiusInput(String(data.radius_meters || 100));
      setGeofenceEnabled(!!data.geofence_enabled);
    } catch (err: any) {
      toast.error(err.message || "Failed to load attendance configuration");
    } finally {
      setLoading(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(lat));
        setLonInput(String(lon));
        setLocating(false);
        toast.success(`Current GPS coordinates acquired (±${Math.round(pos.coords.accuracy)}m accuracy)`);
      },
      (err) => {
        setLocating(false);
        toast.error(`Unable to retrieve location: ${err.message}. Please enable GPS permissions.`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSaveGeofence = async () => {
    setSaving(true);
    try {
      const parsedLat = latInput.trim() ? parseFloat(latInput) : null;
      const parsedLon = lonInput.trim() ? parseFloat(lonInput) : null;
      const parsedRadius = parseInt(radiusInput, 10) || 100;

      if (geofenceEnabled && (parsedLat === null || parsedLon === null || isNaN(parsedLat) || isNaN(parsedLon))) {
        toast.error("Please enter or detect valid GPS Latitude & Longitude before enabling Geofencing.");
        setSaving(false);
        return;
      }

      const res = await attendanceService.updateAttendanceConfig({
        gymId,
        latitude: parsedLat,
        longitude: parsedLon,
        radius_meters: parsedRadius,
        geofence_enabled: geofenceEnabled,
      });

      setConfig(res.config);
      toast.success("Geofence settings saved successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save geofence settings");
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateToken = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to generate a new QR token? All previously printed QR posters will stop working immediately."
    );
    if (!confirmed) return;

    setRegenerating(true);
    try {
      const res = await attendanceService.regenerateQrToken(gymId);
      setConfig(res.config);
      toast.success("New Attendance QR code generated! Please reprint and display the new poster.");
    } catch (err: any) {
      toast.error(err.message || "Failed to regenerate QR code");
    } finally {
      setRegenerating(false);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow || !posterRef.current) {
      window.print();
      return;
    }

    const posterHtml = posterRef.current.innerHTML;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Attendance QR Poster - ${config.gym_name || "Gym"}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: #fff;
              color: #111;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 90vh;
              margin: 0;
              padding: 20px;
            }
            .poster-box {
              border: 3px solid #111;
              border-radius: 24px;
              padding: 40px;
              max-width: 480px;
              width: 100%;
              text-align: center;
              box-shadow: 0 10px 30px rgba(0,0,0,0.06);
            }
            .gym-logo {
              width: 80px;
              height: 80px;
              object-fit: contain;
              margin-bottom: 12px;
            }
            .gym-title {
              font-size: 32px;
              font-weight: 800;
              margin: 0 0 8px 0;
              letter-spacing: -0.5px;
            }
            .gym-subtitle {
              font-size: 14px;
              color: #555;
              text-transform: uppercase;
              letter-spacing: 2px;
              font-weight: 600;
              margin-bottom: 24px;
            }
            .qr-wrapper {
              background: #fff;
              padding: 20px;
              border: 2px dashed #bbb;
              border-radius: 20px;
              display: inline-block;
              margin-bottom: 24px;
            }
            .instructions {
              font-size: 18px;
              font-weight: 700;
              color: #111;
              margin: 0 0 6px 0;
            }
            .sub-inst {
              font-size: 13px;
              color: #666;
              margin: 0 0 20px 0;
              line-height: 1.4;
            }
            .badge {
              display: inline-block;
              padding: 6px 14px;
              background: #f0fdf4;
              color: #166534;
              border: 1px solid #bbf7d0;
              border-radius: 9999px;
              font-size: 12px;
              font-weight: 600;
            }
            .footer-tag {
              margin-top: 24px;
              font-size: 11px;
              color: #888;
              font-weight: 500;
            }
          </style>
        </head>
        <body>
          <div class="poster-box">
            ${posterHtml}
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(() => window.close(), 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleDownloadQr = () => {
    const svg = posterRef.current?.querySelector("svg");
    if (!svg) {
      toast.error("Could not find QR element");
      return;
    }

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    canvas.width = 1000;
    canvas.height = 1000;

    img.onload = () => {
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 100, 100, 800, 800);
        const pngUrl = canvas.toDataURL("image/png");
        const downloadLink = document.createElement("a");
        downloadLink.href = pngUrl;
        downloadLink.download = `${config.gym_name || "gym"}-attendance-qr.png`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        toast.success("Attendance QR image downloaded!");
      }
    };
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgData)))}`;
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="gap-2">
            <QrCode className="h-4 w-4 text-primary" />
            <span>Attendance QR & Geofence</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-2xl max-h-[90vh] p-0 overflow-hidden flex flex-col rounded-2xl bg-card border border-border shadow-2xl">
        <DialogHeader className="p-4 sm:p-5 border-b border-border/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base sm:text-lg font-bold">
                Gym Attendance QR & Geofence
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Print front-desk check-in posters and enforce GPS location geofencing
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading attendance configuration...</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 overscroll-contain">
            <Tabs defaultValue="poster" className="w-full space-y-4">
              <TabsList className="grid grid-cols-2 w-full max-w-xs mx-auto h-9">
                <TabsTrigger value="poster" className="text-xs gap-1.5">
                  <Printer className="h-3.5 w-3.5" />
                  Printable Standee
                </TabsTrigger>
                <TabsTrigger value="geofence" className="text-xs gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  GPS Geofencing
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: PRINTABLE POSTER */}
              <TabsContent value="poster" className="space-y-4 mt-2">
                <div className="flex flex-col items-center">
                  {/* Standee Poster Preview Card */}
                  <div
                    ref={posterRef}
                    className="w-full max-w-sm rounded-2xl border-2 border-border/80 bg-white text-gray-900 p-6 flex flex-col items-center text-center shadow-lg relative"
                  >
                    {/* Gym Logo / Name */}
                    {config.gym_logo ? (
                      <img
                        src={config.gym_logo}
                        alt="Logo"
                        className="gym-logo h-14 w-14 object-contain rounded-xl mb-2"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary font-bold text-lg flex items-center justify-center mb-2">
                        {config.gym_name?.charAt(0) || "G"}
                      </div>
                    )}

                    <h3 className="gym-title text-xl font-black text-gray-950 tracking-tight leading-tight">
                      {config.gym_name || "Fitness Center"}
                    </h3>
                    <p className="gym-subtitle text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-4">
                      Official Check-In Point
                    </p>

                    {/* QR Code */}
                    <div className="qr-wrapper p-3.5 rounded-2xl border-2 border-dashed border-gray-300 bg-white mb-4 shadow-sm">
                      <QRCodeSVG
                        value={config.qr_token || "gymatrix:checkin"}
                        size={210}
                        level="H"
                        includeMargin={true}
                        className="w-[180px] h-[180px] sm:w-[210px] sm:h-[210px]"
                      />
                    </div>

                    <div className="space-y-1">
                      <p className="instructions font-bold text-sm text-gray-900">
                        Scan with Gymatrix Member App
                      </p>
                      <p className="sub-inst text-xs text-gray-500 max-w-[260px] mx-auto leading-relaxed">
                        Open your Member Portal and scan this code to log your Check-In and Check-Out.
                      </p>
                    </div>

                    {/* Geofence notice */}
                    <div className="mt-3">
                      {config.geofence_enabled && config.latitude != null ? (
                        <span className="badge inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="h-3 w-3" />
                          GPS Geofence Protected ({config.radius_meters || 100}m)
                        </span>
                      ) : (
                        <span className="badge inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          <QrCode className="h-3 w-3" />
                          Instant QR Entrance
                        </span>
                      )}
                    </div>

                    <p className="footer-tag mt-4 text-[10px] text-gray-400 font-medium">
                      Gym Management System • Powered by Gymatrix
                    </p>
                  </div>
                </div>

                {/* Actions Toolbar */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <Button onClick={handlePrint} size="sm" className="gap-1.5 text-xs gradient-primary">
                    <Printer className="h-3.5 w-3.5" />
                    Print Standee Poster
                  </Button>
                  <Button onClick={handleDownloadQr} variant="outline" size="sm" className="gap-1.5 text-xs">
                    <Download className="h-3.5 w-3.5" />
                    Download QR Image
                  </Button>
                  <Button
                    onClick={handleRegenerateToken}
                    disabled={regenerating}
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-xs text-muted-foreground hover:text-destructive"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
                    Regenerate Token
                  </Button>
                </div>
              </TabsContent>

              {/* TAB 2: GPS GEOFENCING SETTINGS */}
              <TabsContent value="geofence" className="space-y-4 mt-2">
                <div className="p-4 rounded-xl border border-border/80 bg-muted/30 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <Label htmlFor="geofence-toggle" className="text-sm font-semibold flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-primary" />
                        Enable GPS Geofencing (Anti-Spoofing)
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Require members to be physically inside or within the allowed radius of your gym to check in.
                      </p>
                    </div>
                    <Switch
                      id="geofence-toggle"
                      checked={geofenceEnabled}
                      onCheckedChange={setGeofenceEnabled}
                    />
                  </div>
                </div>

                <div className="space-y-4 p-4 rounded-xl border border-border bg-card">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Gym Entrance Location
                      </h4>
                      <p className="text-xs text-foreground">
                        Precise latitude & longitude of your gym facility
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleUseCurrentLocation}
                      disabled={locating}
                      className="gap-1.5 text-xs border-primary/40 hover:bg-primary/5 text-primary"
                    >
                      {locating ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Acquiring GPS...
                        </>
                      ) : (
                        <>
                          <LocateFixed className="h-3.5 w-3.5" />
                          Use Current Location
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="latitude" className="text-xs font-medium">
                        Latitude
                      </Label>
                      <Input
                        id="latitude"
                        type="text"
                        placeholder="e.g. 19.076090"
                        value={latInput}
                        onChange={(e) => setLatInput(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="longitude" className="text-xs font-medium">
                        Longitude
                      </Label>
                      <Input
                        id="longitude"
                        type="text"
                        placeholder="e.g. 72.877726"
                        value={lonInput}
                        onChange={(e) => setLonInput(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  </div>

                  {latInput && lonInput && (
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-muted-foreground flex items-center gap-1 font-mono text-[11px]">
                        <MapPin className="h-3 w-3 text-emerald-500" />
                        Target: {latInput}, {lonInput}
                      </span>
                      <a
                        href={`https://www.google.com/maps?q=${latInput},${lonInput}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline flex items-center gap-1 text-[11px]"
                      >
                        Preview on Google Maps <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  )}

                  {/* Allowed Radius Selector */}
                  <div className="space-y-1.5 pt-2 border-t border-border/60">
                    <Label htmlFor="radius" className="text-xs font-medium">
                      Allowed Check-in Radius
                    </Label>
                    <Select value={radiusInput} onValueChange={setRadiusInput}>
                      <SelectTrigger id="radius" className="h-9 text-xs">
                        <SelectValue placeholder="Select radius" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="50">50 meters (Front Desk / Entrance Only)</SelectItem>
                        <SelectItem value="100">100 meters (Standard Gym Floor - Recommended)</SelectItem>
                        <SelectItem value="150">150 meters (Large Club / Multiple Floors)</SelectItem>
                        <SelectItem value="250">250 meters (Fitness Center & Parking Area)</SelectItem>
                        <SelectItem value="500">500 meters (Sports Complex / University Campus)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      Members scanning farther than this distance from your entrance coordinates will be rejected with a GPS distance warning.
                    </p>
                  </div>
                </div>

                {geofenceEnabled && (!latInput || !lonInput) && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Coordinates Required</p>
                      <p className="text-[11px] text-muted-foreground">
                        Click "Use Current Location" while inside your gym or type in your coordinates to enable active geofencing.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    onClick={handleSaveGeofence}
                    disabled={saving}
                    className="gradient-primary text-xs gap-1.5"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Saving Changes...
                      </>
                    ) : (
                      "Save Geofence Settings"
                    )}
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
