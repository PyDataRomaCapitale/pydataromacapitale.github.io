// custom JS here
document.addEventListener('DOMContentLoaded', function() {
    const SKYLINE_ASPECT = 317.77332 / 666.69336; // height / width of skyline SVGs
    const MOBILE_BREAKPOINT = 768;
    const MOBILE_SPEED_MULTIPLIER = 0.4;
    const root = document.documentElement;
    const parallaxBackground = document.querySelector('.parallax-background');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Detect Android WebView and Mobile WebKit (all iOS/iPadOS browsers use WebKit).
    // backdrop-filter, will-change, simultaneous CSS entry animations, and
    // scroll-driven transforms on fixed layers cause compositing flicker on these engines.
    const isAndroidWebView = (function () {
        const ua = navigator.userAgent || '';
        if (/\bwv\b/.test(ua)) return true;
        if (/Android/.test(ua) && /Version\/[\d.]+/.test(ua) && !/Chrome\//.test(ua)) return true;
        return false;
    })();

    const isMobileWebKit = (function () {
        const ua = navigator.userAgent || '';
        const isAppleTouchDevice = /iP(hone|ad|od)/.test(ua) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const isWebKitEngine = /AppleWebKit/i.test(ua);
        return isAppleTouchDevice && isWebKitEngine;
    })();

    const isSafeCompositing = isAndroidWebView || isMobileWebKit;

    if (isSafeCompositing || prefersReducedMotion.matches) {
        root.classList.add('webview-safe');
    }
    const snapSections = Array.from(document.querySelectorAll('.snap-section'));
    const getScrollPadding = () => {
        const bodyStyle = getComputedStyle(document.body);
        return parseFloat(bodyStyle.scrollPaddingTop) || 80;
    };

    const getSectionTop = (section) => {
        // Use the viewport-relative position to avoid offsetParent quirks across layouts
        const rect = section.getBoundingClientRect();
        return (window.scrollY || window.pageYOffset) + rect.top;
    };

    const layers = Array.from(document.querySelectorAll('.parallax-layer[data-speed]'))
        .map(el => ({
            el,
            baseSpeed: parseFloat(el.dataset.speed) || 0,
            speed: parseFloat(el.dataset.speed) || 0,
            baseOffset: parseFloat(el.dataset.offset) || 0,
            lift: parseFloat(el.dataset.lift) || 0,
            tail: parseFloat(el.dataset.tail) || 0,
            scale: parseFloat(getComputedStyle(el).getPropertyValue('--layer-scale')) || 1,
            offsetPx: 0
        }))
        .filter(layer => layer.speed > 0);

    const updateParallaxSizing = () => {
        const viewportWidth = window.innerWidth || root.clientWidth;
        const viewportHeight = window.innerHeight || root.clientHeight;
        const isMobile = viewportWidth <= MOBILE_BREAKPOINT;
        const containerRect = parallaxBackground?.getBoundingClientRect();
        const containerHeight = containerRect?.height || viewportHeight;
        const containerTop = containerRect?.top || 0;
        
        // Horizon at the bottom of the viewport
        const horizonPosition = viewportHeight - containerTop - 100; // 100px adjustment for visual alignment

        const maxScale = layers.length
            ? layers.reduce((max, layer) => Math.max(max, layer.scale), 1)
            : 1;
        const baseWidth = viewportWidth / Math.max(1, maxScale);
        const target = parallaxBackground || root;
        target.style.setProperty('--parallax-base-width', `${baseWidth}px`);

        layers.forEach(layer => {
            layer.speed = layer.baseSpeed * (isMobile ? MOBILE_SPEED_MULTIPLIER : 1);
        });

        layers.forEach(layer => {
            const layerHeight = baseWidth * layer.scale * SKYLINE_ASPECT;
            const baseOffset = (layer.baseOffset || 0) + (layer.lift || 0);
            const tail = layer.tail * ((viewportHeight || 1) / 900);
            const offset = horizonPosition + baseOffset - containerHeight + (layerHeight / 2) + tail;
            layer.offsetPx = offset;
            layer.el.style.setProperty('--layer-offset', `${offset}px`);
        });
    };

    updateParallaxSizing();

    let parallaxEnabled = layers.length > 0 && !prefersReducedMotion.matches && !isSafeCompositing;
    let lastViewportWidth = window.innerWidth || root.clientWidth;
    let ticking = false;
    let resizeRaf = null;
    let activeIndex = 0;
    let activeRaf = null;

    const updateLayers = () => {
        if (!parallaxEnabled) {
            ticking = false;
            return;
        }
        const scrollY = window.scrollY || window.pageYOffset;

        layers.forEach(({ el, speed }) => {
            const offset = (- scrollY * speed);
            el.style.transform = `translate3d(0, ${offset}px, 0)`;
        });

        ticking = false;
    };

    const scrollToSection = (index) => {
        if (!snapSections[index]) return;
        const snapPadding = getScrollPadding();
        const targetTop = Math.max(0, getSectionTop(snapSections[index]) - snapPadding);
        window.scrollTo({
            top: targetTop,
            behavior: prefersReducedMotion.matches ? 'auto' : 'smooth'
        });
    };

    const onScroll = () => {
        if (parallaxEnabled && !ticking) {
            window.requestAnimationFrame(updateLayers);
            ticking = true;
        }
        if (!activeRaf) {
            activeRaf = window.requestAnimationFrame(updateActiveSection);
        }
    };

    const onResize = () => {
        const currentWidth = window.innerWidth || root.clientWidth;
        // Ignore vertical-only resizes (e.g. mobile browser address bar collapse/expand)
        // to avoid mutating background-position and triggering repaints during scroll.
        if (currentWidth === lastViewportWidth) {
            return;
        }
        lastViewportWidth = currentWidth;

        if (resizeRaf) {
            window.cancelAnimationFrame(resizeRaf);
        }
        resizeRaf = window.requestAnimationFrame(() => {
            updateParallaxSizing();
            updateLayers();
            resizeRaf = null;
        });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    updateLayers();

    const updateActiveSection = () => {
        if (!snapSections.length) {
            activeRaf = null;
            return;
        }
        const viewportHeight = window.innerHeight || root.clientHeight;
        const scrollY = window.scrollY || window.pageYOffset;
        const snapPadding = getScrollPadding();
        if (scrollY <= snapPadding + 10) {
            activeIndex = 0;
            updateSnapUI();
            activeRaf = null;
            return;
        }
        const reference = scrollY + viewportHeight * 0.1;

        let closestIdx = activeIndex;
        let minDist = Infinity;

        snapSections.forEach((section, idx) => {
            const top = getSectionTop(section) - snapPadding;
            const dist = Math.abs(top - reference);
            if (dist < minDist) {
                minDist = dist;
                closestIdx = idx;
            }
        });

        if (closestIdx !== activeIndex) {
            activeIndex = closestIdx;
            updateSnapUI();
        }
        activeRaf = null;
    };

    // Snap-section reveal animations - REMOVED
    // if (snapSections.length && !prefersReducedMotion.matches) {
    //     const reveal = (entries) => {
    //         entries.forEach(entry => {
    //             if (entry.isIntersecting) {
    //                 entry.target.classList.add('snap-visible');
    //             } else {
    //                 entry.target.classList.remove('snap-visible');
    //             }
    //         });
    //     };
    //     const observer = new IntersectionObserver(reveal, {
    //         threshold: 0.35,
    //         rootMargin: '-10% 0% -20% 0%'
    //     });
    //     snapSections.forEach(sec => observer.observe(sec));
    // } else {
    //     snapSections.forEach(sec => sec.classList.add('snap-visible'));
    // }

    // Snap controls (dots only)
    const createSnapControls = () => {
        if (snapSections.length <= 1) return null;

        const control = document.createElement('div');
        control.className = 'snap-controls';

        const dotsWrap = document.createElement('div');
        dotsWrap.className = 'snap-dots';

        snapSections.forEach((section, idx) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'snap-dot';
            const label = section.dataset.title || section.querySelector('h2')?.textContent || `Section ${idx + 1}`;
            dot.setAttribute('aria-label', label);
            dot.addEventListener('click', () => scrollToSection(idx));
            dotsWrap.appendChild(dot);
        });

        control.appendChild(dotsWrap);

        document.body.appendChild(control);
        return { control, dots: Array.from(dotsWrap.children) };
    };

    const updateSnapUI = () => {
        if (!snapUI) return;
        snapUI.dots.forEach((dot, idx) => {
            const isActive = idx === activeIndex;
            dot.classList.toggle('active', isActive);
            dot.setAttribute('aria-current', isActive ? 'true' : 'false');
        });
    };

    const snapUI = createSnapControls();

    if (snapUI) {
        // Handle initial hash navigation
        if (window.location.hash) {
            const targetId = window.location.hash.substring(1);
            const targetSection = document.getElementById(targetId);
            if (targetSection) {
                const idx = snapSections.indexOf(targetSection);
                if (idx !== -1) {
                    activeIndex = idx;
                    // Defer the scroll slightly to override browser default if needed
                    // or just let the updateActiveSection catch it.
                    // But to be safe and ensure alignment:
                    window.setTimeout(() => scrollToSection(idx), 100);
                }
            }
        } else {
            activeIndex = 0;
        }

        updateActiveSection();
        updateSnapUI();
        window.requestAnimationFrame(updateActiveSection);
    }

    // Handle scroll cue click without hash change
    const scrollCue = document.querySelector('.scroll-cue');
    if (scrollCue) {
        scrollCue.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = scrollCue.getAttribute('href').substring(1);
            const targetSection = document.getElementById(targetId);
            if (targetSection) {
                const idx = snapSections.indexOf(targetSection);
                if (idx !== -1) {
                    scrollToSection(idx);
                } else {
                    targetSection.scrollIntoView({ behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
                }
            }
        });
    }

    // Auto-close mobile navbar when a link is clicked
    const navbarCollapse = document.getElementById('nav');
    if (navbarCollapse) {
        navbarCollapse.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', () => {
                if (!navbarCollapse.classList.contains('show')) return;
                if (window.bootstrap?.Collapse) {
                    const instance = window.bootstrap.Collapse.getOrCreateInstance(navbarCollapse);
                    instance.hide();
                } else {
                    navbarCollapse.classList.remove('show');
                }
            });
        });
    }

    prefersReducedMotion.addEventListener('change', event => {
        if (event.matches) {
            parallaxEnabled = false;
            root.classList.add('webview-safe');
            layers.forEach(({ el }) => el.style.transform = '');
        } else if (!isSafeCompositing) {
            parallaxEnabled = layers.length > 0;
            root.classList.remove('webview-safe');
            updateParallaxSizing();
            updateLayers();
        }
    });

    const copyShareButtons = Array.from(document.querySelectorAll('.copy-share-button'));
    const copyText = async (text) => {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }

        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', 'readonly');
        helper.style.position = 'absolute';
        helper.style.left = '-9999px';
        document.body.appendChild(helper);
        helper.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(helper);
        return copied;
    };

    copyShareButtons.forEach(button => {
        const label = button.querySelector('span');
        const shareSupported = typeof navigator.share === 'function';
        const defaultLabel = shareSupported
            ? (button.dataset.shareLabel || 'Share link')
            : (button.dataset.copyLabel || 'Copy link');
        const copiedLabel = button.dataset.copiedLabel || 'Copied';
        const shareTitle = button.dataset.shareTitle || document.title;
        let resetTimer = null;

        if (label) {
            label.textContent = defaultLabel;
        }

        const showCopiedState = () => {
            if (label) {
                label.textContent = copiedLabel;
            }
            button.classList.add('is-copied');
            window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
                if (label) {
                    label.textContent = defaultLabel;
                }
                button.classList.remove('is-copied');
            }, 1800);
        };

        button.addEventListener('click', async () => {
            const shareUrl = button.dataset.shareUrl;
            if (!shareUrl) {
                return;
            }

            if (shareSupported) {
                try {
                    await navigator.share({
                        title: shareTitle,
                        url: shareUrl,
                    });
                    return;
                } catch (error) {
                    if (error && error.name === 'AbortError') {
                        return;
                    }
                    // Fall back to copying the link if native share fails
                }
            }

            try {
                await copyText(shareUrl);
                showCopiedState();
            } catch (error) {
                console.warn('Unable to copy share link', error);
            }
        });
    });
});
