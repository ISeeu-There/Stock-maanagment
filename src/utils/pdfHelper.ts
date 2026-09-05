/**
 * Helper to reliably download, share, or view jsPDF documents across
 * desktop, iOS Safari, Android Chrome, and webviews.
 */
export async function downloadOrSharePDF(doc: any, filename: string): Promise<void> {
  const blob: Blob = doc.output('blob');

  // Check if Web Share API is supported for files (iOS Safari 15+, Android Chrome)
  if (typeof navigator !== 'undefined' && navigator.canShare) {
    try {
      const file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
        });
        return;
      }
    } catch (shareErr: any) {
      // If the user cancelled the share sheet, return normally
      if (shareErr?.name === 'AbortError') {
        return;
      }
      console.warn('Share API failed, falling back:', shareErr);
    }
  }

  const isMobile = /iPhone|iPad|iPod|Android/i.test(
    typeof navigator !== 'undefined' ? navigator.userAgent : ''
  );

  // For mobile devices where <a download> is frequently ignored by Safari/Chrome:
  if (isMobile) {
    const blobUrl = URL.createObjectURL(blob);

    // Try creating a temporary link with target="_blank"
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up memory after a generous delay
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60000);
    return;
  }

  // On desktop browsers, standard jsPDF doc.save handles file download cleanly
  doc.save(filename);
}
