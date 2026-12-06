import './dompurify-shim';
import DOMPurify from 'isomorphic-dompurify';

const ALLOWED_TAGS = [
  'p', 'br', 'strong', 'em', 'b', 'i', 'u', 's', 'del', 'mark',
  'ul', 'ol', 'li',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'img', 'figure', 'figcaption',
  'iframe',
  'table', 'thead', 'tbody', 'tr', 'td', 'th', 'colgroup', 'col',
  'blockquote', 'pre', 'code',
  'span', 'div', 'hr', 'sub', 'sup',
];

const ALLOWED_ATTR = [
  'href', 'src', 'alt', 'title', 'class', 'target', 'rel',
  'width', 'height', 'allowfullscreen', 'style',
  'colspan', 'rowspan', 'frameborder', 'allow', 'referrerpolicy',
  'data-youtube-video',
];

const YOUTUBE_EMBED_REGEX =
  /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\/[A-Za-z0-9_-]+/;

let hooksRegistered = false;

function ensureSanitizeHooks() {
  if (hooksRegistered || typeof DOMPurify.addHook !== 'function') return;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IFRAME') {
      const src = node.getAttribute('src') || '';
      if (!YOUTUBE_EMBED_REGEX.test(src)) {
        node.parentNode?.removeChild(node);
        return;
      }
      node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      node.setAttribute('allowfullscreen', 'true');
    }

    if (node.tagName === 'A') {
      const target = node.getAttribute('target');
      if (target === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });

  hooksRegistered = true;
}

/**
 * Sanitizes HTML content using DOMPurify.
 * Allows rich editorial tags (tables, highlights, YouTube embeds restricted to YouTube embed URLs).
 */
export function sanitizeHtml(html: string): string {
  ensureSanitizeHooks();
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });
}
