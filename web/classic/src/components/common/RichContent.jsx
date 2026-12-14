/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import React, { useEffect, useMemo, useRef } from 'react';
import MarkdownRenderer from './markdown/MarkdownRenderer';

export function isHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isLikelyHtml(value) {
  if (typeof value !== 'string') return false;
  return /<!doctype html|<html[\s>]|<head[\s>]|<body[\s>]|<style[\s>]|<script[\s>]|<\/?[a-z][\s\S]*>/i.test(
    value,
  );
}

const RICH_IFRAME_SANDBOX =
  'allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';

const ISOLATED_BASE_STYLES = `
<style>
  :host {
    display: block;
    width: 100%;
    color: inherit;
    font: inherit;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  img,
  video,
  iframe {
    max-width: 100%;
  }

  iframe {
    border: 0;
  }
</style>
`;

const FORBIDDEN_TAGS = 'base, embed, link, meta, object, script';
const URL_ATTRIBUTES = ['href', 'src', 'xlink:href', 'action', 'formaction'];

// 管理员配置的富 HTML 先在模板中移除可执行内容，再放进 Shadow DOM 隔离样式。
const sanitizeRichHtml = (html) => {
  if (typeof document === 'undefined') return html || '';
  const template = document.createElement('template');
  template.innerHTML = html || '';
  const content = template.content;
  content.querySelectorAll(FORBIDDEN_TAGS).forEach((node) => node.remove());
  content.querySelectorAll('*').forEach((node) => {
    Array.from(node.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        node.removeAttribute(attr.name);
        return;
      }
      if (!URL_ATTRIBUTES.includes(name)) return;
      const normalized = (attr.value || '')
        .replace(/[\u0000-\u0020]+/g, '')
        .toLowerCase();
      if (
        normalized.startsWith('javascript:') ||
        normalized.startsWith('vbscript:') ||
        normalized.startsWith('data:text/html')
      ) {
        node.removeAttribute(attr.name);
      }
    });
  });
  content.querySelectorAll('a[target="_blank"]').forEach((link) => {
    const rel = new Set(
      (link.getAttribute('rel') || '').split(/\s+/).filter(Boolean),
    );
    rel.add('noopener');
    rel.add('noreferrer');
    link.setAttribute('rel', [...rel].join(' '));
  });
  content.querySelectorAll('iframe').forEach((frame) => {
    frame.removeAttribute('srcdoc');
    frame.setAttribute('sandbox', RICH_IFRAME_SANDBOX);
    frame.setAttribute('referrerpolicy', 'no-referrer');
    if (!frame.hasAttribute('loading')) {
      frame.setAttribute('loading', 'lazy');
    }
  });
  return template.innerHTML;
};

const syncDarkClass = (wrapper) => {
  const isDark = document.documentElement.classList.contains('dark');
  wrapper.classList.toggle('dark', isDark);
};

const IsolatedHtmlContent = ({ html, className = '' }) => {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const shadowRoot =
      container.shadowRoot || container.attachShadow({ mode: 'open' });
    const applicationStyleNodes = Array.from(
      document.head.querySelectorAll('style, link[rel="stylesheet"]'),
    ).map((node) => node.cloneNode(true));
    const wrapper = document.createElement('div');
    syncDarkClass(wrapper);
    wrapper.innerHTML = html;
    const contentTemplate = document.createElement('template');
    contentTemplate.innerHTML = ISOLATED_BASE_STYLES;
    shadowRoot.replaceChildren(
      ...applicationStyleNodes,
      contentTemplate.content,
      wrapper,
    );
    const observer = new MutationObserver(() => syncDarkClass(wrapper));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, [html]);

  return (
    <div ref={containerRef} className={`block w-full ${className}`.trim()} />
  );
};

/**
 * 统一的富内容渲染组件：Markdown 走 classic 既有 MarkdownRenderer，
 * HTML 在隔离的 Shadow DOM 中渲染，避免管理员自定义样式影响全局页面。
 * URL 的呈现方式由各页面保留（关于页使用 iframe，协议页使用链接卡片）。
 */
const RichContent = ({ content, mode = 'markdown', className = '' }) => {
  const safeContent = typeof content === 'string' ? content : '';
  const html = useMemo(
    () => (mode === 'html' ? sanitizeRichHtml(safeContent) : ''),
    [mode, safeContent],
  );

  if (mode === 'html') {
    return <IsolatedHtmlContent html={html} className={className} />;
  }
  return <MarkdownRenderer content={safeContent} className={className} />;
};

export default RichContent;
