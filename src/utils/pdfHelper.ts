/**
 * Helper to reliably download, share, or view jsPDF documents across
 * desktop, iOS Safari, Android Chrome, and webviews.
 */
export async function downloadOrSharePDF(doc: any, filename: string): Promise<void> {
  const isMobile = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  // Web Share API should ONLY be attempted on actual mobile devices
  if (isMobile && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
    try {
      const blob: Blob = doc.output('blob');
      const file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
        });
        return;
      }
    } catch (shareErr: any) {
      if (shareErr?.name === 'AbortError') {
        return;
      }
      console.warn('Share API failed, falling back to direct save:', shareErr);
    }
  }

  // Primary download handler for desktop and standard mobile download: doc.save(filename)
  try {
    if (typeof doc?.save === 'function') {
      doc.save(filename);
      return;
    }
  } catch (err) {
    console.warn('doc.save failed, using blob link fallback:', err);
  }

  // Backup fallback: create temporary <a> blob download element
  if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
    const blob: Blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 10000);
  }
}
