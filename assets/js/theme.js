(function () {
  'use strict';
  var root = document.documentElement;
  var storageKey = 'orion26-theme';
  var searchTimer = null;
  var lightbox = null;
  var lightboxItems = [];
  var lightboxIndex = 0;
  var lightboxPreviousFocus = null;
  var lightboxCloseTimer = null;

  function legacyTheme() {
    try {
      var match = document.cookie.match(/(?:^|; )wp_user_stylesheet_switcher_js=([^;]*)/);
      if (!match) return null;
      var legacy = JSON.parse(decodeURIComponent(match[1]));
      return String(legacy.s0) === '1' ? 'dark' : 'light';
    } catch (error) { return null; }
  }

  function saveLegacyTheme(theme) {
    try {
      var match = document.cookie.match(/(?:^|; )wp_user_stylesheet_switcher_js=([^;]*)/);
      var legacy = match ? JSON.parse(decodeURIComponent(match[1])) : {};
      legacy.s0 = theme === 'dark' ? 1 : 0;
      document.cookie = 'wp_user_stylesheet_switcher_js=' + encodeURIComponent(JSON.stringify(legacy)) + ';path=/;max-age=31536000;SameSite=Lax';
    } catch (error) {}
  }

  function preferredTheme() {
    if (window.OrionDarkEnabled === false || (window.OrionThemeConfig && window.OrionThemeConfig.darkEnabled === false)) return 'light';
    var stored = null;
    try { stored = window.localStorage.getItem(storageKey); } catch (error) {}
    if (stored === 'light' || stored === 'dark') return stored;
    var legacy = legacyTheme();
    if (legacy) return legacy;
    if (window.OrionThemeDefault === 'light' || window.OrionThemeDefault === 'dark') return window.OrionThemeDefault;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      var isDark = theme === 'dark';
      button.setAttribute('aria-pressed', String(isDark));
      button.setAttribute('aria-label', isDark ? 'Activer le thème clair' : 'Activer le thème sombre');
      button.querySelector('[data-theme-icon]').textContent = isDark ? '☼' : '☾';
    });
  }

  applyTheme(preferredTheme());

  document.addEventListener('click', function (event) {
	var date = event.target.closest('.orion-date');
	if (date) {
	  event.preventDefault();
	  event.stopPropagation();
	  toggleDate(date);
	}
    var toggle = event.target.closest('[data-theme-toggle]');
    if (toggle) {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { window.localStorage.setItem(storageKey, next); } catch (error) {}
      saveLegacyTheme(next);
      applyTheme(next);
    }
    var menu = event.target.closest('[data-menu-toggle]');
    if (menu) {
      var nav = document.getElementById('site-navigation');
      var expanded = menu.getAttribute('aria-expanded') === 'true';
      menu.setAttribute('aria-expanded', String(!expanded));
      nav.hidden = expanded;
      document.body.classList.toggle('menu-open', !expanded);
    }
    var search = event.target.closest('[data-search-toggle]');
    if (search) {
      var panel = document.getElementById('site-search');
      var searchExpanded = search.getAttribute('aria-expanded') === 'true';
      search.setAttribute('aria-expanded', String(!searchExpanded));
	  document.body.classList.toggle('search-open', !searchExpanded);
      window.clearTimeout(searchTimer);
      if (searchExpanded) {
        panel.classList.remove('is-open');
        searchTimer = window.setTimeout(function () { panel.hidden = true; }, 240);
      } else {
        panel.hidden = false;
        window.requestAnimationFrame(function () {
          panel.classList.add('is-open');
          panel.querySelector('input[type="search"]').focus();
        });
      }
    }
  });

  document.addEventListener('keydown', function (event) {
	var date = event.target.closest && event.target.closest('.orion-date');
	if (date && (event.key === 'Enter' || event.key === ' ')) {
	  event.preventDefault();
	  toggleDate(date);
	  return;
	}
    if (event.key !== 'Escape') return;
    var searchButton = document.querySelector('[data-search-toggle][aria-expanded="true"]');
    if (searchButton) {
      var searchPanel = document.getElementById('site-search');
      searchPanel.classList.remove('is-open');
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(function () { searchPanel.hidden = true; }, 240);
      searchButton.setAttribute('aria-expanded', 'false');
	  document.body.classList.remove('search-open');
      searchButton.focus();
    }
  });

  function toggleDate(date) {
	var exact = date.getAttribute('aria-checked') === 'true';
	date.textContent = exact ? date.dataset.relative : date.dataset.absolute;
	date.setAttribute('aria-checked', String(!exact));
	date.setAttribute('title', exact ? 'Afficher la date exacte' : 'Afficher la date relative');
  }

  function imageLinkIsMedia(link) {
    if (!link) return false;
    try {
      return /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(new URL(link.href, window.location.href).pathname);
    } catch (error) {
      return false;
    }
  }

  function lightboxImageIsEligible(image) {
    if (!image || image.closest('[data-no-lightbox], .fr-no-lightbox, .wp-block-file')) return false;
    if (image.classList.contains('emoji') || image.classList.contains('wp-smiley') || image.classList.contains('avatar')) return false;
    var link = image.closest('a[href]');
    return !link || imageLinkIsMedia(link);
  }

  function largestImageSource(image) {
    var link = image.closest('a[href]');
    if (imageLinkIsMedia(link)) return link.href;
    if (image.dataset.orionLightboxSrc) return image.dataset.orionLightboxSrc;

    var candidates = (image.getAttribute('srcset') || '').split(',').map(function (candidate) {
      var parts = candidate.trim().split(/\s+/);
      var width = parts[1] && /w$/.test(parts[1]) ? parseInt(parts[1], 10) : 0;
      return { source: parts[0], width: width || 0 };
    }).filter(function (candidate) { return candidate.source; });

    if (candidates.length) {
      candidates.sort(function (first, second) { return first.width - second.width; });
      return candidates[candidates.length - 1].source;
    }
    return image.currentSrc || image.src;
  }

  function lightboxCaption(image) {
    var figure = image.closest('figure');
    var caption = figure && figure.querySelector('figcaption');
    return (caption ? caption.textContent : image.getAttribute('alt') || '').trim();
  }

  function refreshLightboxItems() {
    var article = document.querySelector('.news-article');
    if (!article) return [];
    lightboxItems = Array.prototype.filter.call(article.querySelectorAll('.article-hero img, .article-content img'), lightboxImageIsEligible).map(function (image) {
      image.classList.add('orion-lightbox-trigger');
      return {
        element: image,
        source: largestImageSource(image),
        alt: image.getAttribute('alt') || '',
        caption: lightboxCaption(image)
      };
    }).filter(function (item) { return item.source; });
    return lightboxItems;
  }

  function lightboxButton(className, label, symbol) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', label);
    var icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = symbol;
    button.appendChild(icon);
    return button;
  }

  function buildLightbox() {
    var modal = document.createElement('div');
    modal.className = 'orion-lightbox';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Visionneuse d\u2019images');

    var close = lightboxButton('orion-lightbox__close', 'Fermer la visionneuse', '\u00d7');
    var previous = lightboxButton('orion-lightbox__previous', 'Image pr\u00e9c\u00e9dente', '\u2039');
    var next = lightboxButton('orion-lightbox__next', 'Image suivante', '\u203a');
    var figure = document.createElement('figure');
    figure.className = 'orion-lightbox__figure';
    var image = document.createElement('img');
    image.className = 'orion-lightbox__image';
    image.alt = '';
    var caption = document.createElement('figcaption');
    caption.className = 'orion-lightbox__caption';
    var status = document.createElement('span');
    status.className = 'orion-lightbox__status';
    status.setAttribute('aria-live', 'polite');
    figure.appendChild(image);
    figure.appendChild(caption);
    figure.appendChild(status);
    modal.appendChild(close);
    modal.appendChild(previous);
    modal.appendChild(figure);
    modal.appendChild(next);
    document.body.appendChild(modal);

    lightbox = {
      modal: modal,
      image: image,
      caption: caption,
      status: status,
      close: close,
      previous: previous,
      next: next
    };

    close.addEventListener('click', closeLightbox);
    previous.addEventListener('click', function () { showLightboxImage(lightboxIndex - 1); });
    next.addEventListener('click', function () { showLightboxImage(lightboxIndex + 1); });
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeLightbox();
    });
    image.addEventListener('load', function () { image.classList.remove('is-loading'); });
    image.addEventListener('error', function () { image.classList.remove('is-loading'); });
  }

  function preloadLightboxNeighbours() {
    if (lightboxItems.length < 2) return;
    [lightboxIndex - 1, lightboxIndex + 1].forEach(function (index) {
      var normalised = (index + lightboxItems.length) % lightboxItems.length;
      var preload = new Image();
      preload.src = lightboxItems[normalised].source;
    });
  }

  function showLightboxImage(index) {
    if (!lightbox || !lightboxItems.length) return;
    lightboxIndex = (index + lightboxItems.length) % lightboxItems.length;
    var item = lightboxItems[lightboxIndex];
    lightbox.image.classList.add('is-loading');
    lightbox.image.src = item.source;
    lightbox.image.alt = item.alt;
    lightbox.caption.textContent = item.caption;
    lightbox.caption.hidden = !item.caption;
    lightbox.status.textContent = lightboxItems.length > 1 ? 'Image ' + (lightboxIndex + 1) + ' sur ' + lightboxItems.length : '';
    lightbox.status.hidden = lightboxItems.length < 2;
    lightbox.previous.hidden = lightboxItems.length < 2;
    lightbox.next.hidden = lightboxItems.length < 2;
    preloadLightboxNeighbours();
  }

  function openLightbox(image) {
    refreshLightboxItems();
    var index = lightboxItems.findIndex(function (item) { return item.element === image; });
    if (index < 0) return;
    if (!lightbox) buildLightbox();
    window.clearTimeout(lightboxCloseTimer);
    lightboxPreviousFocus = document.activeElement;
    showLightboxImage(index);
    lightbox.modal.hidden = false;
    document.body.classList.add('orion-lightbox-open');
    window.requestAnimationFrame(function () {
      lightbox.modal.classList.add('is-open');
      lightbox.close.focus();
    });
  }

  function closeLightbox() {
    if (!lightbox || lightbox.modal.hidden) return;
    lightbox.modal.classList.remove('is-open');
    document.body.classList.remove('orion-lightbox-open');
    lightboxCloseTimer = window.setTimeout(function () {
      lightbox.modal.hidden = true;
      lightbox.image.removeAttribute('src');
    }, 180);
    if (lightboxPreviousFocus && document.contains(lightboxPreviousFocus)) lightboxPreviousFocus.focus();
  }

  function trapLightboxFocus(event) {
    if (event.key !== 'Tab') return;
    var controls = [lightbox.close, lightbox.previous, lightbox.next].filter(function (control) { return !control.hidden; });
    var first = controls[0];
    var last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function initLightbox() {
    var article = document.querySelector('.news-article');
    if (!article) return;
    refreshLightboxItems();
    article.addEventListener('click', function (event) {
      var image = event.target.closest && event.target.closest('img');
      if (!image || !image.matches('.article-hero img, .article-content img') || !lightboxImageIsEligible(image)) return;
      event.preventDefault();
      openLightbox(image);
    });
    document.addEventListener('keydown', function (event) {
      if (!lightbox || lightbox.modal.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showLightboxImage(lightboxIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        showLightboxImage(lightboxIndex + 1);
      } else {
        trapLightboxFocus(event);
      }
    }, true);
  }

  initLightbox();

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (event) {
    try {
      if (!window.localStorage.getItem(storageKey)) applyTheme(event.matches ? 'dark' : 'light');
    } catch (error) {}
  });
})();
