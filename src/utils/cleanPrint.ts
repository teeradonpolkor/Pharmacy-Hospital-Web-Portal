/**
 * Isolated Clean Print Utility
 * Prints ONLY the target document container inside a temporary hidden iframe.
 * This completely prevents host-injected overlays (e.g., "Powered by Netlify" badges,
 * browser extensions, or outer portal shells) from overlapping printed documents.
 */

export interface CleanPrintOptions {
  pageSize: 'A4 portrait' | 'A4 landscape';
  margin?: string;
  title?: string;
}

export async function cleanPrintElement(
  element: HTMLElement | null,
  options: CleanPrintOptions
): Promise<void> {
  if (!element || typeof document === 'undefined') {
    window.print();
    return;
  }

  try {
    // Remove any stale print iframe
    const existingFrame = document.getElementById('clean-print-frame');
    if (existingFrame) {
      existingFrame.remove();
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'clean-print-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const iframeWin = iframe.contentWindow;
    if (!iframeDoc || !iframeWin) {
      iframe.remove();
      window.print();
      return;
    }

    // Collect stylesheet links & inline style blocks from the active document
    const headNodes: string[] = [];
    document.head.querySelectorAll('link[rel="stylesheet"]').forEach((linkEl) => {
      const link = linkEl as HTMLLinkElement;
      if (link.href) {
        headNodes.push(`<link rel="stylesheet" href="${link.href.replace(/"/g, '&quot;')}" />`);
      }
    });

    document.head.querySelectorAll('style').forEach((styleEl) => {
      const cssText = styleEl.textContent || '';
      // Skip dynamic @page override tags from other views; we apply explicit @page below
      if (!cssText.includes('@page')) {
        headNodes.push(`<style>${cssText}</style>`);
      } else {
        // Strip @page blocks while keeping any utility classes
        const stripped = cssText.replace(/@page\s*\{[^}]*\}/g, '');
        if (stripped.trim()) {
          headNodes.push(`<style>${stripped}</style>`);
        }
      }
    });

    // Clone the printable container and strip all .no-print elements
    const clone = element.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.no-print').forEach((el) => el.remove());

    const safeTitle = (options.title || document.title || 'เอกสารราชการ').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const margin = options.margin || (options.pageSize === 'A4 portrait' ? '9mm 11mm' : '7mm');

    const printHtml = `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <base href="${window.location.href}" />
    <title>${safeTitle}</title>
    ${headNodes.join('\n    ')}
    <style>
      @page {
        size: ${options.pageSize};
        margin: ${margin};
      }
      html, body {
        width: 100% !important;
        height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print {
        display: none !important;
      }
      .printable-roster,
      .printable-signin-sheet,
      .printable-signin-page {
        position: static !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
      }
      .printable-signin-page {
        font-family: 'TH SarabunPSK', 'THSarabunPSK', 'Sarabun', sans-serif !important;
        font-size: 14pt !important;
      }
      .print-page-break {
        break-after: page !important;
        page-break-after: always !important;
      }
      .printable-signin-page tr {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .overflow-x-auto {
        overflow: visible !important;
      }
    </style>
  </head>
  <body>
    ${clone.outerHTML}
  </body>
</html>`;

    iframeDoc.open();
    iframeDoc.write(printHtml);
    iframeDoc.close();

    // Wait for stylesheet links inside iframe (max 1500ms) + font readiness
    const stylesheetLinks = Array.from(iframeDoc.querySelectorAll('link[rel="stylesheet"]'));
    await Promise.race([
      Promise.all(
        stylesheetLinks.map(
          (link) =>
            new Promise<void>((resolve) => {
              link.addEventListener('load', () => resolve(), { once: true });
              link.addEventListener('error', () => resolve(), { once: true });
            })
        )
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);

    if (iframeDoc.fonts && iframeDoc.fonts.ready) {
      await Promise.race([
        iframeDoc.fonts.ready,
        new Promise<void>((resolve) => setTimeout(resolve, 600)),
      ]);
    }

    // Small paint frame delay before invoking print dialog
    await new Promise<void>((resolve) => setTimeout(resolve, 120));

    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
      }, 300);
    };
    iframeWin.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(cleanup, 60000);

    iframeWin.focus();
    iframeWin.print();
  } catch {
    window.print();
  }
}
