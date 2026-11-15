async (file) => {
  // Loaded once at app startup and also used by successful voice-file updates.
  // Delegate manual links so dynamic batch clips and native Audio icons work too.
  if (!window.voxoverFileDownloads) {
    const automatic = new Set();
    const inFlight = new Map();
    const report = (message) => {
      let status = document.getElementById('voxover-download-status');
      if (!status) {
        status = document.createElement('div');
        status.id = 'voxover-download-status';
        status.className = 'studio-output-status';
        status.setAttribute('role', 'status');
        const content = document.createElement('div');
        content.className = 'md';
        status.appendChild(content);
        document.querySelector('#studio-header')?.after(status);
      }
      status.querySelector('.md').textContent = message;
    };
    const download = async (item, once = false) => {
      if (!item?.url) return;
      const url = new URL(item.url, window.location.href).href;
      if (once && automatic.has(url)) return;
      if (inFlight.has(url)) return inFlight.get(url);
      const name = item.orig_name || item.path?.split(/[\\/]/).pop() || 'download';
      const job = (async () => {
        let objectUrl;
        try {
          const response = await fetch(url, { credentials: 'same-origin' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const blob = await response.blob();
          if (!blob.size) throw new Error('The saved file is empty');
          objectUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = name;
          document.body.appendChild(link);
          link.click();
          link.remove();
          if (once) automatic.add(url);
          const status = document.getElementById('voxover-download-status');
          if (status) status.querySelector('.md').textContent = '';
        } catch (error) {
          report(`Could not download ${name}: ${error.message}. Your saved file is unchanged. Please try the download link again.`);
        } finally {
          // Do not revoke before the browser begins consuming the file.
          if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        }
      })();
      inFlight.set(url, job);
      try { await job; } finally { inFlight.delete(url); }
    };
    document.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('a[download][href]');
      if (!link || link.closest('.studio-voice-input')) return;
      // Native DownloadButton creates and clicks a temporary direct body child.
      const nativeTemporaryLink = link.parentElement === document.body && document.querySelector('.gradio-container');
      if (!link.closest('.gradio-container') && !nativeTemporaryLink) return;
      if (link.hasAttribute('disabled') || link.getAttribute('aria-disabled') === 'true') return;
      const url = new URL(link.href, window.location.href);
      // Leave external URLs, normal navigation, and existing Blob links alone.
      if (url.origin !== window.location.origin || !url.pathname.startsWith('/gradio_api/file=')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const attributeName = link.getAttribute('download');
      const filename = attributeName && attributeName !== 'true' ? attributeName : decodeURIComponent(url.pathname.split(/[\\/]/).pop());
      void download({url: url.href, orig_name: filename});
    }, true);
    window.voxoverFileDownloads = { download };
  }
  return window.voxoverFileDownloads.download(file, true);
}
