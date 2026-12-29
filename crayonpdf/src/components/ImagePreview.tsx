import { useEffect, useState } from 'react';

export function useObjectUrl(blob: Blob | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob]);
  return url;
}

export function ImagePreview({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return <img src={url} alt="" loading="lazy" decoding="async" className="size-16 shrink-0 rounded-lg border border-line bg-white object-contain" />;
}
