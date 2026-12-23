import { useState } from 'react';

/** Copies the workout's text (title, header, movements, cap) to the clipboard. */
export function CopyButton({ text, className = 'btn sm copy' }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1500);
  };
  return <button type="button" className={className} onClick={copy} title="Copy the workout as text">{done ? 'Copied' : 'Copy text'}</button>;
}
