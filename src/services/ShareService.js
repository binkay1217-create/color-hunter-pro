/**
 * 分享服务：
 * 1. 优先调用平台/浏览器的系统文件分享（Web Share API，需要 canShare({files})）；
 * 2. 不支持或被拒绝时，降级为 PNG 文件下载，由浏览器保存到本地；
 * 3. 任何结果都如实返回 method，绝不把“打开过预览”伪报成“分享成功”。
 */
function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    if (canvas && typeof canvas.toBlob === 'function') {
      try {
        canvas.toBlob((blob) => resolve(blob || null), 'image/png');
      } catch {
        resolve(null);
      }
      return;
    }
    resolve(null);
  });
}

export class ShareService {
  constructor(adapter) {
    this.adapter = adapter;
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{filename:string, title:string, text:string}} meta
   * @returns {Promise<{method:'system'|'download'|'cancelled'|'failed', blob:Blob|null, fileName:string, downloaded:boolean}>}
   */
  async sharePoster(canvas, meta) {
    const fileName = meta.filename || 'color-hunter-pro-poster.png';
    const blob = await canvasToBlob(canvas);
    if (!blob) {
      return { method: 'failed', blob: null, fileName, downloaded: false };
    }

    let file = null;
    try {
      if (typeof File === 'function') {
        file = new File([blob], fileName, { type: 'image/png' });
      }
    } catch {
      file = null;
    }

    let result = { method: 'unsupported' };
    if (file) {
      try {
        result = await this.adapter.shareFile(file, { title: meta.title, text: meta.text });
      } catch {
        result = { method: 'unsupported' };
      }
    }

    if (result.method === 'unsupported') {
      const downloaded = this.adapter.downloadFile(blob, fileName);
      return { method: downloaded ? 'download' : 'failed', blob, fileName, downloaded };
    }
    return { method: result.method, blob, fileName, downloaded: false };
  }

  /** 直接下载（用户在弹窗中点击“保存图片”时调用，处于用户手势内） */
  download(blob, fileName) {
    if (!blob) return false;
    return this.adapter.downloadFile(blob, fileName);
  }
}
