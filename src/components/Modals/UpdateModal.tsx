import React, { useEffect, useState } from "react";
import { UpdateCheckResult } from "../../types/book";

interface UpdateModalProps {
  initialStatus: UpdateCheckResult | null;
  onStatusUpdated: (status: UpdateCheckResult) => void;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  initialStatus,
  onStatusUpdated,
  onClose,
}) => {
  const [status, setStatus] = useState<UpdateCheckResult | null>(initialStatus);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [buildLog, setBuildLog] = useState("");

  const refreshCheck = async () => {
    setBusy("check");
    setMsg("");
    try {
      const next = await window.mbvApi.checkForUpdate();
      setStatus(next);
      onStatusUpdated(next);
    } catch (err: any) {
      setMsg(`Check failed: ${err?.message || err}`);
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    void refreshCheck();
  }, []);

  const handlePickReleaseDir = async () => {
    const dir = await window.mbvApi.pickFolder();
    if (!dir) return;
    setBusy("paths");
    try {
      const next = await window.mbvApi.setUpdatePaths(dir, undefined);
      setStatus(next);
      onStatusUpdated(next);
      setMsg(`Release folder set to ${dir}`);
    } finally {
      setBusy(null);
    }
  };

  const handlePickSourceDir = async () => {
    const dir = await window.mbvApi.pickFolder();
    if (!dir) return;
    setBusy("paths");
    try {
      const next = await window.mbvApi.setUpdatePaths(undefined, dir);
      setStatus(next);
      onStatusUpdated(next);
      setMsg(`Source project folder set to ${dir}`);
    } finally {
      setBusy(null);
    }
  };

  const handleInstallExe = async (exePath: string) => {
    setBusy("install");
    setMsg("Launching installer and closing app...");
    try {
      await window.mbvApi.installUpdate(exePath);
    } catch (err: any) {
      setMsg(`Install failed: ${err?.message || err}`);
      setBusy(null);
    }
  };

  const handlePickAndInstallExe = async () => {
    const exe = await window.mbvApi.pickUpdateInstaller();
    if (!exe) return;
    await handleInstallExe(exe);
  };

  const handleRebuildExe = async () => {
    setBusy("rebuild");
    setMsg("Building new version & Windows installer (.exe)... This may take 30-60s.");
    setBuildLog("");
    try {
      const res = await window.mbvApi.rebuildUpdateExe(true);
      setStatus(res.check);
      onStatusUpdated(res.check);
      setBuildLog(res.log || "");
      setMsg(
        res.check.latestInstallerPath
          ? `New installer built: ${res.check.latestInstallerPath}`
          : "Rebuild finished."
      );
    } catch (err: any) {
      setMsg(`Rebuild failed: ${err?.message || err}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal-panel" style={{ width: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>🔄 App Update &amp; Windows Installer</span>
          <button className="tool-btn" disabled={Boolean(busy)} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "10px 12px",
              borderRadius: 8,
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                Installed Version: v{status?.currentVersion || "..."}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                {status?.updateAvailable
                  ? `Update available: v${status.latestVersion}`
                  : status?.sameVersionNewerBuild
                  ? `Newer build found for v${status.latestVersion || status.currentVersion}`
                  : status?.latestInstallerPath
                  ? `Latest installer found: v${status.latestVersion || status.currentVersion}`
                  : "No installer found yet in Release folder."}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => void refreshCheck()}>
                {busy === "check" ? "Checking..." : "↻ Check"}
              </button>
              {status?.latestInstallerPath && (
                <button
                  className="tool-btn tool-btn-primary"
                  disabled={Boolean(busy)}
                  onClick={() => void handleInstallExe(status.latestInstallerPath!)}
                >
                  🚀 Install Update &amp; Relaunch
                </button>
              )}
            </div>
          </div>

          <div className="form-field">
            <span>Release / Installers Folder (auto-scanned for Setup .exe updates)</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: 1 }}
                readOnly
                value={status?.releaseDir || "(Not set — select your release/ folder)"}
              />
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => void handlePickReleaseDir()}>
                Browse...
              </button>
            </div>
          </div>

          <div className="form-field">
            <span>Source Code Folder (optional — rebuild new .exe from code)</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: 1 }}
                readOnly
                value={status?.sourceProjectDir || "(Not set — select project root folder)"}
              />
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => void handlePickSourceDir()}>
                Browse...
              </button>
              <button
                className="tool-btn"
                disabled={Boolean(busy) || !status?.sourceProjectDir}
                onClick={() => void handleRebuildExe()}
              >
                {busy === "rebuild" ? "Building..." : "🔨 Build New .exe"}
              </button>
            </div>
          </div>

          {status && status.installers.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                Available Installers in Release Folder
              </div>
              {status.installers.slice(0, 5).map((inst) => (
                <div
                  key={inst.path}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-subtle)",
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{inst.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {Math.round(inst.sizeBytes / (1024 * 1024))} MB •{" "}
                      {new Date(inst.modifiedMs).toLocaleString()}
                    </div>
                  </div>
                  <button
                    className="tool-btn tool-btn-primary"
                    disabled={Boolean(busy)}
                    onClick={() => void handleInstallExe(inst.path)}
                  >
                    Install
                  </button>
                </div>
              ))}
            </div>
          )}

          {msg && (
            <div style={{ fontSize: 12, color: "var(--text-primary)", padding: "4px 2px" }}>
              {msg}
            </div>
          )}

          {buildLog && (
            <pre
              style={{
                maxHeight: 140,
                overflow: "auto",
                background: "var(--bg-editor)",
                border: "1px solid var(--border-color)",
                padding: 8,
                borderRadius: 6,
                fontSize: 11,
                fontFamily: "var(--font-mono)",
                whiteSpace: "pre-wrap",
              }}
            >
              {buildLog}
            </pre>
          )}
        </div>
        <div className="modal-footer">
          <button className="tool-btn" disabled={Boolean(busy)} onClick={() => void handlePickAndInstallExe()}>
            📂 Select Setup .exe File...
          </button>
          <button className="tool-btn" disabled={Boolean(busy)} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
