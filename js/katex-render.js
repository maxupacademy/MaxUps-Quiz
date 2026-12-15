// MaxUps Quiz — KaTeX Smart Math & Entity Normalizer (Ported from PLE CC Quiz)
(function () {
  'use strict';

  function wrapNakedLatexInPlainText(plain) {
    if (!plain) return plain;
    // Preserve \(...\) and \[...\] math spans untouched; wrap only naked \frac / \sqrt outside them
    return plain.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g).map(function (seg, idx) {
      if (idx % 2 === 1) return seg;
      return seg.replace(
        /(\\sqrt\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\\frac\{[^{}]+\}\{[^{}]+\})/g,
        '$$$1$$'
      );
    }).join('');
  }

  function normalizeMathAndEntities(text) {
    if (!text) return '';
    var s = String(text);

    // 1. Repair corrupted entities & OCR slips ($it;, $lt;, &amp;lt;, &lt;)
    s = s.replace(/\$it;/gi, '<')
      .replace(/&it;/gi, '<')
      .replace(/\$lt;/gi, '<')
      .replace(/\$gt;/gi, '>')
      .replace(/&amp;lt;/gi, '<')
      .replace(/&amp;gt;/gi, '>')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>');

    // 2. Repair square root slips (/sqrt -> \sqrt)
    s = s.replace(/\/sqrt(?=[(\[{a-zA-Z0-9\s])/g, '\\sqrt');

    // 3. Auto-convert standard square root fraction formulas: sqrt((a x b) / c)
    s = s.replace(/sqrt\s*\(\s*([^/]+?)\s*\/\s*(\d+)\s*\)/gi, function (match, inner, denom) {
      var cleanInner = inner.trim();
      if (
        (cleanInner.startsWith('(') && cleanInner.endsWith(')')) ||
        (cleanInner.startsWith('[') && cleanInner.endsWith(']'))
      ) {
        cleanInner = cleanInner.substring(1, cleanInner.length - 1).trim();
      }
      cleanInner = cleanInner.replace(/\[/g, '(').replace(/\]/g, ')');
      cleanInner = cleanInner.replace(/[•*x]/g, ' \\times ').replace(/\s+/g, ' ').trim();
      return '$\\sqrt{\\frac{' + cleanInner + '}{' + denom + '}}$';
    });

    // 4. Wrap naked LaTeX commands ONLY if not already inside $...$ or \(...\) or \[...\]
    var parts = s.split('$');
    for (var i = 0; i < parts.length; i += 2) {
      parts[i] = wrapNakedLatexInPlainText(parts[i]);
    }
    s = parts.join('$');

    // Clean accidental triple+ $
    s = s.replace(/\${3,}/g, '$$');

    return s;
  }

  function escapeHtmlWithMathSymbols(raw) {
    var str = normalizeMathAndEntities(raw);
    var escaped = str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    var segments = escaped.split('$');
    for (var i = 0; i < segments.length; i += 2) {
      segments[i] = segments[i].split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g).map(function (seg, idx) {
        if (idx % 2 === 1) return seg;
        return seg
          .replace(/&gt;=/g, '≥')
          .replace(/&lt;=/g, '≤')
          .replace(/\+\/-/g, '±')
          .replace(/-&gt;/g, '→');
      }).join('');
    }
    return segments.join('$');
  }

  function formatChoiceText(text) {
    if (!text) return '';
    var str = normalizeMathAndEntities(text);
    str = str.replace(
      /<\/?(?:div|span|b|i|u|strong|em|p|br|table|tr|td|th|ul|ol|li|img|a|svg|path)[^>]*>/gi,
      ''
    );
    str = str.replace(/\s+/g, ' ').trim();
    return escapeHtmlWithMathSymbols(str);
  }

  function renderMathInContainer(element) {
    if (!element) return;
    if (typeof window.renderMathInElement !== 'function') {
      if (window.katex) {
        setTimeout(function () {
          renderMathInContainer(element);
        }, 80);
      }
      return;
    }
    try {
      window.renderMathInElement(element, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true }
        ],
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'canvas'],
        throwOnError: false,
        errorColor: '#dc2626',
        strict: false
      });
    } catch (err) {
      console.warn('[KaTeX auto-render]:', err);
    }
  }

  window.MaxUpsMath = {
    normalizeMathAndEntities: normalizeMathAndEntities,
    escapeHtmlWithMathSymbols: escapeHtmlWithMathSymbols,
    formatChoiceText: formatChoiceText,
    renderMathInContainer: renderMathInContainer
  };
  window.normalizeMathAndEntities = normalizeMathAndEntities;
  window.renderMathInContainer = renderMathInContainer;
  window.formatChoiceText = formatChoiceText;
})();
