import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';

export const PwaInstallButton: React.FC = () => {
  const { canInstall, installed, promptInstall } = usePwaInstall();
  const [busy, setBusy] = useState(false);

  if (installed || !canInstall) return null;

  const handleClick = async () => {
    setBusy(true);
    try {
      await promptInstall();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-primary hover:bg-red-900 disabled:opacity-60 px-3 py-1.5 rounded-lg shadow-sm transition press-effect"
      title="نصب NewRay روی دستگاه (PWA)"
    >
      <Download className="w-3.5 h-3.5" />
      {busy ? 'در حال نمایش…' : 'نصب برنامه'}
    </button>
  );
};
