document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => links.classList.toggle('open'));
    links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => links.classList.remove('open')));
  }

  // Fallback for "email us" buttons: some visitors have no mail app
  // registered to handle mailto: links, so let them copy the address instead.
  function fallbackCopy(text) {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.appendChild(temp);
    temp.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(temp);
  }

  // Photo strip: auto-scrolls continuously, but yields to the visitor the
  // moment they interact with it (drag, arrows, keyboard), then resumes
  // flowing after a pause.
  const picScroller = document.querySelector('.pic-scroller');
  if (picScroller) {
    let autoplay = true;
    let resumeTimer = null;
    const speed = 0.5; // px per frame

    function pauseAutoplay() {
      autoplay = false;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => { autoplay = true; }, 2200);
    }

    // Pause on genuine user input, not on the resulting `scroll` event —
    // scrollLeft changes fire `scroll` asynchronously, so listening to that
    // instead would end up reacting to our own auto-scroll and self-pausing.
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((evt) => {
      picScroller.addEventListener(evt, pauseAutoplay, { passive: true });
    });

    function tick() {
      if (autoplay) {
        const maxScroll = picScroller.scrollWidth - picScroller.clientWidth;
        if (maxScroll > 0) {
          picScroller.scrollLeft = picScroller.scrollLeft >= maxScroll - 1
            ? 0
            : picScroller.scrollLeft + speed;
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    // Arrow buttons: jump exactly one photo per click.
    const leftArrow = document.querySelector('.pic-arrow-left');
    const rightArrow = document.querySelector('.pic-arrow-right');
    function jump(direction) {
      pauseAutoplay();
      const firstImg = picScroller.querySelector('img');
      const trackStyle = getComputedStyle(picScroller.querySelector('.pic-track'));
      const gap = parseFloat(trackStyle.columnGap || trackStyle.gap) || 0;
      const step = firstImg ? firstImg.getBoundingClientRect().width + gap : picScroller.clientWidth;
      const maxScroll = picScroller.scrollWidth - picScroller.clientWidth;
      let target = picScroller.scrollLeft + direction * step;
      if (target < 0) target = maxScroll; // wrap around at the start
      if (target > maxScroll) target = 0; // wrap around at the end
      picScroller.scrollTo({ left: target, behavior: 'smooth' });
    }
    if (leftArrow) leftArrow.addEventListener('click', () => jump(-1));
    if (rightArrow) rightArrow.addEventListener('click', () => jump(1));
  }

  // YouTube embeds: a local thumbnail stands in until needed, so the page doesn't
  // contact YouTube on load. data-autoplay videos start muted and looping once
  // scrolled into view (unless the visitor prefers reduced motion); others play on click.
  const videoEmbeds = document.querySelectorAll('.video-embed[data-video-id]');
  if (videoEmbeds.length) {
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function mountVideo(embed, mutedLoop) {
      const frame = embed.querySelector('.video-frame');
      if (!frame || frame.querySelector('iframe')) return;
      const id = embed.dataset.videoId;
      const params = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', modestbranding: '1' });
      if (embed.dataset.start) params.set('start', embed.dataset.start);
      if (mutedLoop) { params.set('mute', '1'); params.set('loop', '1'); params.set('playlist', id); }
      const iframe = document.createElement('iframe');
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + id + '?' + params.toString();
      iframe.title = embed.dataset.title || 'Video';
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.replaceChildren(iframe);
    }

    videoEmbeds.forEach((embed) => {
      const play = embed.querySelector('.video-play');
      if (play) play.addEventListener('click', (e) => { e.preventDefault(); mountVideo(embed, false); });
    });

    const autoEmbeds = [...videoEmbeds].filter((e) => e.hasAttribute('data-autoplay'));
    if (autoEmbeds.length && !reduceMotion) {
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) { mountVideo(entry.target, true); io.unobserve(entry.target); }
          });
        }, { threshold: 0.4 });
        autoEmbeds.forEach((e) => io.observe(e));
      } else {
        autoEmbeds.forEach((e) => mountVideo(e, true));
      }
    }
  }

  // Students page hotel-block notice: a corner card (the page stays usable) that
  // counts down to the booking deadline, the end of January 10, 2027 Pacific time.
  // Shows once per browser session; students.html#hotels always shows it; nothing
  // shows after the deadline.
  const hotelNotice = document.getElementById('hotel-popup');
  if (hotelNotice) {
    const deadline = new Date('2027-01-11T00:00:00-08:00');
    const days = Math.ceil((deadline - Date.now()) / 86400000);
    if (days > 0) {
      hotelNotice.querySelector('[data-hotel-days]').textContent = days;
      hotelNotice.querySelector('[data-hotel-unit]').textContent = days === 1 ? 'day' : 'days';

      const HOTEL_KEY = 'sls-hotel-popup-seen';
      const forced = location.hash === '#hotels';
      let seen = false;
      try { seen = sessionStorage.getItem(HOTEL_KEY) === '1'; } catch (e) {}

      const closeNotice = () => { hotelNotice.hidden = true; };
      if (forced || !seen) {
        setTimeout(() => {
          hotelNotice.hidden = false;
          try { sessionStorage.setItem(HOTEL_KEY, '1'); } catch (e) {}
        }, forced ? 0 : 1000);
      }
      hotelNotice.querySelector('.toast-close').addEventListener('click', closeNotice);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !hotelNotice.hidden) closeNotice(); });
    }
  }

  // Sponsor photo carousels: snap-scrolling track with arrows and dots.
  document.querySelectorAll('.sponsor-carousel').forEach((carousel) => {
    const track = carousel.querySelector('.sc-track');
    const slides = track.querySelectorAll('img');
    const dotsWrap = carousel.querySelector('.sc-dots');
    const prev = carousel.querySelector('.sc-prev');
    const next = carousel.querySelector('.sc-next');

    function current() { return Math.round(track.scrollLeft / track.clientWidth); }
    function goTo(i) {
      const last = slides.length - 1;
      const index = i < 0 ? last : i > last ? 0 : i;
      track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
    }

    if (slides.length < 2) {
      [prev, next, dotsWrap].forEach((el) => el && (el.hidden = true));
      return;
    }

    const dots = [...slides].map((_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', 'Show photo ' + (i + 1));
      dot.addEventListener('click', () => goTo(i));
      dotsWrap.appendChild(dot);
      return dot;
    });
    function syncDots() { dots.forEach((d, i) => d.classList.toggle('active', i === current())); }
    track.addEventListener('scroll', syncDots, { passive: true });
    syncDots();

    prev.addEventListener('click', () => goTo(current() - 1));
    next.addEventListener('click', () => goTo(current() + 1));
  });

  const copyBtn = document.getElementById('copy-sponsor-email');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const email = copyBtn.textContent.trim();
      const status = document.getElementById('copy-sponsor-status');
      const showCopied = () => {
        status.textContent = ' Copied!';
        setTimeout(() => { status.textContent = ''; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(showCopied).catch(() => { fallbackCopy(email); showCopied(); });
      } else {
        fallbackCopy(email);
        showCopied();
      }
    });
  }

  // Pop-ups on linked terms. Hover and keyboard focus open them through CSS; a
  // click or tap pins one open, and Escape or clicking elsewhere closes it.
  const terms = [...document.querySelectorAll('.term-pop')];
  if (terms.length) {
    const setOpen = (term, open) => {
      term.classList.toggle('open', open);
      term.querySelector('.term-btn').setAttribute('aria-expanded', String(open));
    };
    terms.forEach((term) => {
      term.querySelector('.term-btn').addEventListener('click', () => {
        const open = !term.classList.contains('open');
        term.classList.toggle('closed', !open);
        setOpen(term, open);
      });
      const reset = () => term.classList.remove('closed');
      term.addEventListener('mouseleave', reset);
      term.addEventListener('focusout', reset);
    });
    document.addEventListener('click', (e) => {
      terms.forEach((term) => { if (!term.contains(e.target)) setOpen(term, false); });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      terms.forEach((term) => { setOpen(term, false); term.classList.add('closed'); });
    });
  }

  // Register page quiz: show only the panel for the chosen attendee type. The
  // ticketstripe embed loads only once "Individual" is picked. Links such as
  // register.html#student-registration open with that choice already made.
  const quiz = document.querySelector('.register-quiz');
  if (quiz) {
    const radios = [...quiz.querySelectorAll('input[name="attendee"]')];
    const panels = [...document.querySelectorAll('.register-panel')];

    function showPanel(type) {
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.attendee !== type;
        const frame = panel.querySelector('iframe[data-src]');
        if (frame && !panel.hidden && !frame.src) frame.src = frame.dataset.src;
      });
    }

    function chooseFromHash() {
      const panel = panels.find((p) => '#' + p.id === location.hash);
      if (!panel) return false;
      radios.forEach((r) => { r.checked = r.value === panel.dataset.attendee; });
      showPanel(panel.dataset.attendee);
      return true;
    }

    radios.forEach((radio) => radio.addEventListener('change', () => {
      showPanel(radio.value);
      const panel = panels.find((p) => p.dataset.attendee === radio.value);
      history.replaceState(null, '', '#' + panel.id);
    }));
    window.addEventListener('hashchange', chooseFromHash);

    if (!chooseFromHash()) {
      // The browser may restore a checked option when navigating back.
      const checked = radios.find((r) => r.checked);
      showPanel(checked ? checked.value : null);
    }
  }

  // Google Apps Script Web App URL for the mailing-list Google Sheet.
  // See assets/js/mailing-list-setup.md for how to create and deploy it.
  const MAILING_LIST_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxkYvYLU9NqwBN6sA_FKkhqUdVd8tP-xmrLBG7lMojzzpeEeIDvOfl7mEdrPZhUuV4BEA/exec';

  const mailingListForm = document.getElementById('mailing-list-form');
  if (mailingListForm) {
    mailingListForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const status = document.getElementById('mailing-list-status');
      const email = document.getElementById('ml-email').value;

      if (MAILING_LIST_SCRIPT_URL.includes('PASTE_YOUR')) {
        status.textContent = "This form isn't connected to the mailing list sheet yet. See assets/js/mailing-list-setup.md.";
        status.classList.add('show');
        return;
      }

      const data = new FormData();
      data.append('email', email);

      fetch(MAILING_LIST_SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: data })
        .then(() => {
          status.textContent = "Thanks! You're on the list.";
          status.classList.add('show', 'ok');
          mailingListForm.reset();
        })
        .catch(() => {
          status.textContent = "Something went wrong. Please try again or email us directly.";
          status.classList.add('show');
        });
    });
  }
});

// Sticky sponsor card: if it is taller than the screen, let its bottom come into view before it sticks
(function () {
  var card = document.querySelector('.sponsor-follow');
  if (!card) return;
  function place() {
    card.style.top = Math.min(88, window.innerHeight - card.offsetHeight - 16) + 'px';
  }
  window.addEventListener('resize', place);
  window.addEventListener('load', place);
  if (window.ResizeObserver) new ResizeObserver(place).observe(card);
  place();
})();
