// Load external tooltip HTML, append to body, and wire hover handlers for elements
// with class 'fa-info-circle'. Uses async/await and modern JS.

const TOOLTIP_HTML_PATH = './tooltips/tooltips.html';

async function loadTooltipHtml() {
  try {
    const resp = await fetch(TOOLTIP_HTML_PATH, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`Failed to load ${TOOLTIP_HTML_PATH}: ${resp.status}`);
    const html = await resp.text();
    const container = document.createElement('div');
    container.innerHTML = html;
    // Try several selectors to locate the tooltip root. The file may contain
    // a full HTML document (with <body>) or just a fragment.
    let tooltip = container.querySelector('#tooltip-root') || container.querySelector('#tooltip') || container.querySelector('.tooltip');
    if (!tooltip) {
      const body = container.querySelector('body');
      if (body) tooltip = body.querySelector('#tooltip-root') || body.querySelector('#tooltip') || body.querySelector('.tooltip');
    }
    // fallback to the first div or first element
    if (!tooltip) tooltip = container.querySelector('div') || container.firstElementChild;
    if (!tooltip) throw new Error('Tooltip HTML did not contain any elements');

    // Ensure tooltip is appended to body and hidden initially
    tooltip.style.position = 'absolute';
  // Allow interaction with the tooltip (links, hover). We'll manage
  // hiding/showing with timers to allow moving between icon and tooltip.
  tooltip.style.pointerEvents = 'auto';
    tooltip.style.display = 'none';
    document.body.appendChild(tooltip);

    // Ensure the tooltip contains the expected title/description elements so
    // setupTooltipInteractions can always find and update them on hover.
    if (!tooltip.querySelector('#tooltip-title')) {
      const h = tooltip.querySelector('h1,h2,h3,h4');
      const titleEl = document.createElement('h3');
      titleEl.id = 'tooltip-title';
      titleEl.textContent = h ? h.textContent : '';
      if (h) h.remove();
      tooltip.insertBefore(titleEl, tooltip.firstChild);
    }
    if (!tooltip.querySelector('#tooltip-description')) {
      const p = tooltip.querySelector('p');
      const descEl = document.createElement('p');
      descEl.id = 'tooltip-description';
      descEl.textContent = p ? p.textContent : '';
      if (p) p.remove();
      tooltip.appendChild(descEl);
    }

    return tooltip;
  } catch (err) {
    // Fail silently but log for debugging
    console.error(err);
    return null;
  }
}

function setupTooltipInteractions(tooltip) {
  if (!tooltip) return;

  const titleEl = tooltip.querySelector('#tooltip-title');
  const descEl = tooltip.querySelector('#tooltip-description');

  // Simple custom markdown-like renderer (escape then replace patterns).
  // Supports: **bold**, _italic_, literal '/n' -> <br>, and links in either
  // [title](url) or (url)[title] forms.
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderSimpleMarkdown(input) {
    if (!input) return '';
    // Work on escaped text to avoid HTML injection
    let out = escapeHtml(input);

    // Links: [title](url)
    out = out.replace(/\[([^\]]+?)\]\(([^)]+?)\)/g, function(_, title, url) {
      return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`;
    });
    // Links: (url)[title]
    out = out.replace(/\(([^)]+?)\)\[([^\]]+?)\]/g, function(_, title, url) {
      return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`;
    });

    // Bold **text** (non-greedy)
    out = out.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
    // Italic _text_
    out = out.replace(/_([\s\S]+?)_/g, '<em>$1</em>');

    // Newline marker: literal '/n' -> <br>
    out = out.replace(/\/n/g, '<br>');

    return out;
  }

  // Fallback if the IDs are missing
  if (!titleEl || !descEl) {
    console.warn('Tooltip missing #tooltip-title or #tooltip-description elements');
  }

  // Positioning offset from cursor
  const OFFSET_X = 12; // horizontal padding from edges when clamping
  const OFFSET_Y = 20; // vertical spacing between element and tooltip

  // When tooltip is shown we want it to follow the mouse
  let currentTarget = null;
  let hideTimer = null;
  const HIDE_DELAY = 50; // ms

  // Keep tooltip visible while hovering tooltip itself
  tooltip.addEventListener('mouseenter', () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  });
  tooltip.addEventListener('mouseleave', () => {
    // Start hide timer when leaving tooltip
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hideTooltip();
    }, HIDE_DELAY);
  });

  function showForElement(evt, el) {
    currentTarget = el;
    // Only read attributes when the user actually hovers. If no title is
    // provided, don't show the tooltip.
    const t = el.getAttribute('tooltip-title');
    if (!t) return; // don't show tooltip without a title
    const d = el.getAttribute('tooltip-description') || '';
    if (titleEl) titleEl.textContent = t;
    if (descEl) {
      // Render using the simple renderer (safe escaped output)
      descEl.innerHTML = renderSimpleMarkdown(d);
    }

  // Cancel any pending hide when showing
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  tooltip.style.display = 'block';
    // position based on the element, not the cursor
    updatePosition();
  }

  function hideTooltip() {
    currentTarget = null;
    tooltip.style.display = 'none';
  }

  function updatePosition(evt) {
    if (!currentTarget) return;

    // Clear any previous position attribute
    tooltip.removeAttribute('position');

    const elRect = currentTarget.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();

    // Calculate centered x (relative to viewport) for the element's center
    const elCenterX = elRect.left + elRect.width / 2;

    // Preferred placement is above the element
    let top = window.scrollY + elRect.top - tooltipRect.height - OFFSET_Y;
    let placeBelow = false;

    const MIN_TOP_MARGIN = 6; // pixels from viewport top
    if (top < window.scrollY + MIN_TOP_MARGIN) {
      // place below
      top = window.scrollY + elRect.bottom + OFFSET_Y;
      placeBelow = true;
    }

    // Horizontal centering: center tooltip on element center
    let left = window.scrollX + elCenterX - tooltipRect.width / 2;

    // Clamp horizontally to viewport with some padding
    const maxLeft = window.scrollX + window.innerWidth - tooltipRect.width - OFFSET_X;
    const minLeft = window.scrollX + OFFSET_X;
    if (left < minLeft) left = minLeft;
    if (left > maxLeft) left = maxLeft;

    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;

    // If placed below, set attribute so CSS can adjust arrow/appearance
    if (placeBelow) tooltip.setAttribute('position', 'bottom');
    else tooltip.removeAttribute('position');
  }

  // Attach event listeners to all current and future .fa-info-circle elements using delegation
  function attachToElement(el) {
    if (!el || !el.getAttribute) return;
    if (!el.hasAttribute('tooltip-title')) return;

    const onMouseEnter = (e) => showForElement(e, el);
    const onMouseMove = () => updatePosition();
    const onMouseLeave = () => {
      // Delay hiding slightly so the user can move to the tooltip itself
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => hideTooltip(), HIDE_DELAY);
    };

    el.addEventListener('mouseenter', onMouseEnter);
    el.addEventListener('mousemove', onMouseMove);
    el.addEventListener('mouseleave', onMouseLeave);
  }

  // Attach to existing elements that have a tooltip-title attribute
  document.querySelectorAll('[tooltip-title]').forEach(attachToElement);

  // Observe the document for future additions of elements with the class
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.hasAttribute && node.hasAttribute('tooltip-title')) {
          attachToElement(node);
        } else {
          node.querySelectorAll && node.querySelectorAll('[tooltip-title]').forEach(attachToElement);
        }
      }
    }
  });

  observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
}

// Auto-init when DOM is ready
(async function initTooltips() {
  if (document.readyState === 'loading') {
    await new Promise((res) => document.addEventListener('DOMContentLoaded', res));
  }

  const tooltip = await loadTooltipHtml();
  setupTooltipInteractions(tooltip);
})();


try {
  if (typeof window !== 'undefined') {
    window.Tooltips = window.Tooltips || {};
    window.Tooltips.loadTooltipHtml = loadTooltipHtml;
    window.Tooltips.setupTooltipInteractions = setupTooltipInteractions;
  }
} catch (e) {
}

