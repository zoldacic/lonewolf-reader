import { useState } from 'react';
import { applyUpdate, formatBuildTime, useUpdateAvailable } from '../lib/version';

export function UpdateBanner() {
  const available = useUpdateAvailable();
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!available || dismissed) return null;
  return (
    <div className="update-banner" role="status">
      <span>
        A new version of the app is available
        {available.builtAt && <small className="update-time"> (published {formatBuildTime(available.builtAt)})</small>}.
      </span>
      <button type="button" className="primary" disabled={busy} onClick={() => { setBusy(true); void applyUpdate(); }}>
        {busy ? 'Updating…' : 'Update'}
      </button>
      <button type="button" className="icon" title="Later" onClick={() => setDismissed(true)}>×</button>
    </div>
  );
}
