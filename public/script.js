/* Accessible portfolio header and responsive navigation */
const siteHeader = document.getElementById("site-header");
const menuToggle = document.querySelector(".rk-menu-toggle");
const mobileNavigation = document.getElementById("mobile-navigation");
const aboutDropdownToggles = document.querySelectorAll(".rk-dropdown-toggle");
const headerNavLinks = document.querySelectorAll(".rk-nav-link[data-section], .rk-mobile-link[data-section]");

function closeAboutDropdown(toggle) {
  const container = toggle.closest(".rk-dropdown, .rk-mobile-dropdown");
  if (!container) return;
  container.classList.remove("is-open");
  toggle.setAttribute("aria-expanded", "false");
}

function closeAllAboutDropdowns() {
  aboutDropdownToggles.forEach(closeAboutDropdown);
}

aboutDropdownToggles.forEach((toggle) => {
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const container = toggle.closest(".rk-dropdown, .rk-mobile-dropdown");
    const shouldOpen = !container.classList.contains("is-open");
    closeAllAboutDropdowns();
    container.classList.toggle("is-open", shouldOpen);
    toggle.setAttribute("aria-expanded", String(shouldOpen));
  });
});

document.querySelectorAll(".rk-dropdown-menu a").forEach((link) => {
  link.addEventListener("click", closeAllAboutDropdowns);
});

function setMobileNavigation(open) {
  if (!siteHeader || !menuToggle || !mobileNavigation) return;
  siteHeader.classList.toggle("menu-open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
  mobileNavigation.setAttribute("aria-hidden", String(!open));
  mobileNavigation.inert = !open;
}

if (siteHeader && menuToggle && mobileNavigation) {
  menuToggle.addEventListener("click", () => {
    setMobileNavigation(menuToggle.getAttribute("aria-expanded") !== "true");
  });

  mobileNavigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      closeAllAboutDropdowns();
      setMobileNavigation(false);
    }
  });

  document.addEventListener("click", (event) => {
    if (!siteHeader.contains(event.target) && !mobileNavigation.contains(event.target)) {
      setMobileNavigation(false);
    }
    if (!event.target.closest(".rk-dropdown, .rk-mobile-dropdown")) closeAllAboutDropdowns();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const openDropdown = Array.from(aboutDropdownToggles).find((toggle) => toggle.getAttribute("aria-expanded") === "true");
      if (openDropdown) {
        closeAboutDropdown(openDropdown);
        openDropdown.focus();
      } else if (menuToggle.getAttribute("aria-expanded") === "true") {
        setMobileNavigation(false);
        menuToggle.focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 960) setMobileNavigation(false);
    closeAllAboutDropdowns();
  });

  let scrollTicking = false;
  const updateHeaderState = () => {
    siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
    const activationLine = siteHeader.getBoundingClientRect().height + 28;
    let activeId = "homepage";
    ["homepage", "aboutpage", "skillspage", "experiencepage", "projectspage"].forEach((id) => {
      const section = document.getElementById(id);
      if (section && section.getBoundingClientRect().top <= activationLine) activeId = id;
    });
    headerNavLinks.forEach((link) => {
      const active = link.dataset.section === activeId;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    scrollTicking = false;
  };
  window.addEventListener("scroll", () => {
    if (!scrollTicking) {
      window.requestAnimationFrame(updateHeaderState);
      scrollTicking = true;
    }
  }, { passive: true });
  updateHeaderState();
}
// --- 6. Elite High-Interaction Skills 3D Tilt & Magnetic Track Engine ---
const isMobileUI = window.innerWidth < 768;

if (!isMobileUI) {
  const skillCards = document.querySelectorAll(".skill-grid-card");

  skillCards.forEach((card) => {
    // Mouse move parameters tracker function
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();

      // Track dynamic mouse relative coordinates variables inside cards for CSS gradients
      const xGlow = e.clientX - rect.left;
      const yGlow = e.clientY - rect.top;
      card.style.setProperty("--mouse-x", `${xGlow}px`);
      card.style.setProperty("--mouse-y", `${yGlow}px`);

      // 3D Perspective Angular Matrix Multipliers Calculations
      const width = rect.width;
      const height = rect.height;
      const mouseX = e.clientX - rect.left - width / 2;
      const mouseY = e.clientY - rect.top - height / 2;

      // Bending values parameters calculations limit angle
      const rotateX = -(mouseY / height) * 15; // Vertical bend angle percentage multiplier
      const rotateY = (mouseX / width) * 15; // Horizontal bend angle percentage multiplier

      card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.03)`;
    });

    // Mouse reset state execution layout trigger when cursor exits cards surface mapping
    card.addEventListener("mouseleave", () => {
      card.style.transform = `perspective(1000px) rotateX(0deg) rotateY(0deg) scale(1)`;
      card.style.setProperty("--mouse-x", `0px`);
      card.style.setProperty("--mouse-y", `0px`);
    });
  });
}

const aboutToggle = document.getElementById("aboutToggle");
const aboutMenu = document.getElementById("aboutMenu");

if (aboutToggle && aboutMenu) {
  aboutToggle.addEventListener("click", () => {
    aboutMenu.classList.toggle("show");
  });
}

// --- 7. Interactive Premium Tab Project Filter Router Engine ---
const filterButtons = document.querySelectorAll(".filter-btn");
const projectCards = document.querySelectorAll(".project-card");
const projectGrid = document.querySelector("#projectspage .projects-grid");

if (filterButtons.length > 0 && projectCards.length > 0) {
  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      filterButtons.forEach((btn) => {
        btn.classList.remove("active");
        btn.setAttribute("aria-pressed", "false");
      });
      button.classList.add("active");
      button.setAttribute("aria-pressed", "true");

      const activeFilterValue = button.getAttribute("data-filter");
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      projectCards.forEach((card) => {
        const cardCategory = card.getAttribute("data-category");
        const shouldShow = activeFilterValue === "all" || cardCategory === activeFilterValue;

        if (shouldShow) {
          card.classList.remove("hide");
          card.removeAttribute("aria-hidden");
          if (typeof gsap !== "undefined" && !reduceMotion) {
            gsap.fromTo(card, { autoAlpha: 0, y: 12 }, {
              autoAlpha: 1,
              y: 0,
              duration: .32,
              ease: "power2.out",
              clearProps: "opacity,visibility,transform",
              overwrite: true,
            });
          }
        } else {
          if (typeof gsap !== "undefined") gsap.killTweensOf(card);
          card.classList.add("hide");
          card.setAttribute("aria-hidden", "true");
          card.style.removeProperty("opacity");
          card.style.removeProperty("visibility");
          card.style.removeProperty("transform");
        }
      });

      if (typeof ScrollTrigger !== "undefined") requestAnimationFrame(() => ScrollTrigger.refresh());
    });
  });
}

// --- 9. Dynamic Footer Year Configuration Auto Stamp ---
const copyrightYearSpan = document.getElementById("copyrightYear");
if (copyrightYearSpan) {
  copyrightYearSpan.textContent = new Date().getFullYear();
}

const contactForm = document.getElementById("portfolioContactForm");

if (contactForm) {
  const contactStatus = document.getElementById("contactFormStatus");
  const submitButton = contactForm.querySelector(".contact-submit");
  const submitLabel = submitButton?.querySelector("span");

  contactForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitButton?.disabled) return;

    const name = document.getElementById("userName").value.trim();
    const email = document.getElementById("userEmail").value.trim();
    const message = document.getElementById("userMessage").value.trim();
    if (contactStatus) contactStatus.textContent = "";
    contactForm.dataset.state = "loading";
    if (submitButton) submitButton.disabled = true;
    if (submitLabel) submitLabel.textContent = "Sending your message";

    try {
      const response = await fetch("/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Your message could not be sent. Please try again.");
      }

      contactForm.dataset.state = "success";
      if (contactStatus) contactStatus.textContent = data.duplicate
        ? "We already received this message. Thank you for reaching out."
        : "Thanks for reaching out. Your message has been received.";
      contactForm.reset();
    } catch (err) {
      console.error(err);
      contactForm.dataset.state = "error";
      if (contactStatus) contactStatus.textContent = err.message || "We could not send your message. Please try again.";
    } finally {
      if (submitButton) submitButton.disabled = false;
      if (submitLabel) submitLabel.textContent = "Send a message";
    }
  });
}
// --- 7. Automated Copyright Year Synchronization Hook ---
const yearSpan = document.getElementById("copyrightYear");
if (yearSpan) {
  yearSpan.textContent = new Date().getFullYear();
}

// --- AUTOMATED SPA 404 URL ROUTER ENGINE ---
const errorPageModal = document.getElementById("errorPage404");
const goHomeErrorBtn = document.getElementById("goHomeErrorBtn");

if (errorPageModal) {
  // Path checking: Check karega ki base root URL ke bad kuch extra subfolder toh nahi likha hai
  const currentPathname = window.location.pathname;

  // Port 5500 validation index tracker rule
  // Agar pathname "/" ya "/index.html" ke alawa kuch bhi aur hai (jaise /service), toh error active hoga
  if (
    currentPathname !== "/" &&
    currentPathname !== "/index.html" &&
    !currentPathname.endsWith(".html")
  ) {
    errorPageModal.classList.add("active");
    document.body.style.overflow = "hidden"; // Stop scrolling background components
  }

  // Back to home action button loop reset tracker mapping
  if (goHomeErrorBtn) {
    goHomeErrorBtn.addEventListener("click", () => {
      errorPageModal.classList.remove("active");
      // URL back coordinates parameters clean reset execution
      window.location.href = window.location.origin;
    });
  }
}








// Hero interactions use the GSAP system initialized below.

(() => {
  const hero = document.getElementById("homepage");
  if (!hero || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;

  gsap.registerPlugin(ScrollTrigger);

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const roleNode = document.getElementById("heroRole");
  const roleNames = [
    "Full Stack Development",
    "MERN Stack Development",
    "PHP & Laravel Development",
    "Web Application Development",
  ];
  const marquee = document.getElementById("heroTechMarquee");
  const marqueeTrack = marquee?.querySelector(".hero-tech-marquee__track");

  if (prefersReducedMotion) return;

  const titleLines = hero.querySelectorAll(".hero-title__line");
  const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
  gsap.set([
    hero.querySelector(".hero-eyebrow"),
    hero.querySelector(".hero-greeting"),
    ...titleLines,
    hero.querySelector(".hero-role"),
    hero.querySelector(".hero-description"),
    ...hero.querySelectorAll(".hero-button"),
    hero.querySelector(".employment-card"),
    hero.querySelector(".hero-tech-marquee"),
  ], { autoAlpha: 0, y: 22 });
  gsap.set(titleLines, { yPercent: 115, autoAlpha: 1 });
  gsap.set(hero.querySelector(".hero-portrait-frame"), { autoAlpha: 0, y: 28, scale: .985 });
  gsap.set(hero.querySelector(".hero-portrait-mask img"), { yPercent: 2, scale: 1 });

  intro
    .to(hero.querySelector(".hero-eyebrow"), { autoAlpha: 1, y: 0, duration: .45 })
    .to(hero.querySelector(".hero-greeting"), { autoAlpha: 1, y: 0, duration: .38 }, "-=.2")
    .to(titleLines, { yPercent: 0, duration: .78, stagger: .12, ease: "power4.out" }, "-=.08")
    .to(hero.querySelector(".hero-role"), { autoAlpha: 1, y: 0, duration: .42 }, "-=.25")
    .to(hero.querySelector(".hero-description"), { autoAlpha: 1, y: 0, duration: .48 }, "-=.2")
    .to(hero.querySelectorAll(".hero-button"), { autoAlpha: 1, y: 0, duration: .4, stagger: .1 }, "-=.22")
    .to(hero.querySelector(".employment-card"), { autoAlpha: 1, y: 0, duration: .52 }, "-=.12")
    .to(hero.querySelector(".hero-tech-marquee"), { autoAlpha: 1, y: 0, duration: .42 }, "-=.22")
    .to(hero.querySelector(".hero-portrait-frame"), { autoAlpha: 1, y: 0, scale: 1, duration: .9, ease: "power3.out" }, "-=1.25")
    .to(hero.querySelector(".hero-portrait-mask img"), { yPercent: 0, scale: 1, duration: 1.3, ease: "power2.out" }, "<");

  if (roleNode && roleNames.length > 1) {
    let roleIndex = 0;
    const rotateRole = () => {
      gsap.to(roleNode, {
        yPercent: -110,
        autoAlpha: 0,
        duration: .28,
        ease: "power2.in",
        onComplete: () => {
          roleIndex = (roleIndex + 1) % roleNames.length;
          roleNode.textContent = roleNames[roleIndex];
          gsap.fromTo(roleNode, { yPercent: 110, autoAlpha: 0 }, {
            yPercent: 0,
            autoAlpha: 1,
            duration: .38,
            ease: "power3.out",
            onComplete: () => gsap.delayedCall(2.7, rotateRole),
          });
        },
      });
    };
    gsap.delayedCall(3.2, rotateRole);
  }

  if (marqueeTrack && marquee) {
    const marqueeMotion = gsap.to(marqueeTrack, { xPercent: -50, duration: 28, ease: "none", repeat: -1 });
    marquee.addEventListener("pointerenter", () => marqueeMotion.pause());
    marquee.addEventListener("pointerleave", () => {
      if (!marquee.contains(document.activeElement)) marqueeMotion.resume();
    });
    marquee.addEventListener("focusin", () => marqueeMotion.pause());
    marquee.addEventListener("focusout", (event) => {
      if (!marquee.contains(event.relatedTarget) && !marquee.matches(":hover")) marqueeMotion.resume();
    });
  }

  hero.querySelectorAll(".hero-ornament path").forEach((path, index) => {
    gsap.to(path, { strokeDashoffset: -28, duration: 5 + index * .6, ease: "none", repeat: -1 });
  });
  gsap.to(hero.querySelectorAll(".hero-particle"), { y: -9, opacity: .25, duration: 2.4, stagger: .55, yoyo: true, repeat: -1, ease: "sine.inOut" });

  gsap.to(hero.querySelector(".hero-atmosphere__grid"), {
    yPercent: -8,
    opacity: .12,
    ease: "none",
    scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: .65 },
  });
  gsap.to(hero.querySelector(".hero-portrait-mask img"), {
    yPercent: -4,
    ease: "none",
    scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: .7 },
  });

  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches && window.innerWidth > 768;
  if (!finePointer) return;

  const light = document.getElementById("heroPointerLight");
  const portrait = hero.querySelector(".hero-portrait-frame");
  const portraitX = gsap.quickTo(portrait, "x", { duration: .55, ease: "power3.out" });
  const portraitY = gsap.quickTo(portrait, "y", { duration: .55, ease: "power3.out" });
  const portraitRotateX = gsap.quickTo(portrait, "rotationX", { duration: .65, ease: "power3.out" });
  const portraitRotateY = gsap.quickTo(portrait, "rotationY", { duration: .65, ease: "power3.out" });
  const lightOpacity = light && gsap.quickTo(light, "opacity", { duration: .35, ease: "power2.out" });
  const parallaxNodes = Array.from(hero.querySelectorAll("[data-depth]")).map((node) => ({
    node,
    depth: Number(node.dataset.depth) || 0,
    xTo: gsap.quickTo(node, "x", { duration: .7, ease: "power3.out" }),
    yTo: gsap.quickTo(node, "y", { duration: .7, ease: "power3.out" }),
  }));
  const lightX = light && gsap.quickTo(light, "x", { duration: .65, ease: "power3.out" });
  const lightY = light && gsap.quickTo(light, "y", { duration: .65, ease: "power3.out" });
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;

  const renderPointer = () => {
    pointerFrame = 0;
    const bounds = hero.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const offsetX = (pointerX - centerX) / Math.max(1, bounds.width / 2);
    const offsetY = (pointerY - centerY) / Math.max(1, bounds.height / 2);

    parallaxNodes.forEach(({ xTo, yTo, depth }) => {
      xTo(offsetX * depth);
      yTo(offsetY * depth);
    });
    portraitX(offsetX * 3);
    portraitY(offsetY * 3);
    portraitRotateX(offsetY * -2.5);
    portraitRotateY(offsetX * 3);
    if (light && lightX && lightY) {
      lightX(pointerX - bounds.left);
      lightY(pointerY - bounds.top);
      lightOpacity(.9);
    }
  };

  hero.addEventListener("pointermove", (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!pointerFrame) pointerFrame = window.requestAnimationFrame(renderPointer);
  }, { passive: true });
  hero.addEventListener("pointerleave", () => {
    if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    parallaxNodes.forEach(({ xTo, yTo }) => { xTo(0); yTo(0); });
    portraitX(0);
    portraitY(0);
    portraitRotateX(0);
    portraitRotateY(0);
    if (lightOpacity) lightOpacity(0);
  }, { passive: true });

  hero.querySelectorAll(".hero-button").forEach((button) => {
    const xTo = gsap.quickTo(button, "x", { duration: .28, ease: "power2.out" });
    const yTo = gsap.quickTo(button, "y", { duration: .28, ease: "power2.out" });
    button.addEventListener("pointermove", (event) => {
      const bounds = button.getBoundingClientRect();
      xTo(((event.clientX - bounds.left) / bounds.width - .5) * 9);
      yTo(((event.clientY - bounds.top) / bounds.height - .5) * 7);
    }, { passive: true });
    button.addEventListener("pointerleave", () => { xTo(0); yTo(0); }, { passive: true });
  });
})();

// About and expertise reveals: content remains visible unless GSAP is available.
(() => {
  const about = document.getElementById("aboutpage");
  const expertise = document.getElementById("skillspage");
  if (!about || !expertise || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  try {
    gsap.registerPlugin(ScrollTrigger);

    const aboutLines = about.querySelectorAll(".about-title__line");
    const aboutDetails = about.querySelectorAll("[data-about-reveal]");
    const expertiseLines = expertise.querySelectorAll(".expertise-title__line");
    const expertiseDetails = expertise.querySelectorAll("[data-expertise-reveal]");
    const cards = expertise.querySelectorAll("[data-expertise-card]");

    gsap.from(aboutLines, {
      yPercent: 105,
      opacity: 0,
      immediateRender: false,
      duration: .85,
      stagger: .12,
      ease: "power3.out",
      scrollTrigger: { trigger: about, start: "top 76%", once: true },
    });
    gsap.from(aboutDetails, {
      y: 18,
      opacity: 0,
      immediateRender: false,
      duration: .65,
      stagger: .1,
      ease: "power2.out",
      scrollTrigger: { trigger: about, start: "top 72%", once: true },
    });
    gsap.from(expertiseLines, {
      yPercent: 105,
      opacity: 0,
      immediateRender: false,
      duration: .8,
      stagger: .12,
      ease: "power3.out",
      scrollTrigger: { trigger: expertise, start: "top 78%", once: true },
    });
    gsap.from(expertiseDetails, {
      y: 16,
      opacity: 0,
      immediateRender: false,
      duration: .6,
      stagger: .1,
      ease: "power2.out",
      scrollTrigger: { trigger: expertise, start: "top 76%", once: true },
    });
    gsap.from(cards, {
      y: 24,
      opacity: 0,
      immediateRender: false,
      duration: .65,
      stagger: .1,
      ease: "power2.out",
      scrollTrigger: { trigger: expertise.querySelector(".expertise-grid"), start: "top 82%", once: true },
    });
  } catch (error) {
    // Fail open: clear any partial tween styles so content stays readable.
    gsap.set([aboutLines, aboutDetails, expertiseLines, expertiseDetails, cards], { clearProps: "all" });
  }
})();

// Featured project scroll reveals; cards remain visible if GSAP is unavailable.
(() => {
  const section = document.getElementById("projectspage");
  if (!section || !projectGrid || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const heading = section.querySelectorAll(".section-tag, .projects-title, .projects-subtitle, .project-filters");
  const cards = section.querySelectorAll(".project-card");

  try {
    gsap.registerPlugin(ScrollTrigger);
    gsap.from(heading, {
      y: 16,
      opacity: 0,
      immediateRender: false,
      duration: .6,
      stagger: .08,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: section, start: "top 76%", once: true },
    });
    gsap.from(cards, {
      y: 22,
      opacity: 0,
      immediateRender: false,
      duration: .62,
      stagger: .09,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: projectGrid, start: "top 82%", once: true },
    });
  } catch (error) {
    gsap.set([heading, cards], { clearProps: "all" });
  }
})();

// Career timeline reveals stay fail-open and respect reduced motion.
(() => {
  const section = document.getElementById("experiencepage");
  if (!section || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const heading = section.querySelectorAll("[data-career-reveal]");
  const entries = section.querySelectorAll("[data-career-card]");

  try {
    gsap.registerPlugin(ScrollTrigger);
    gsap.from(heading, {
      y: 14,
      opacity: 0,
      immediateRender: false,
      duration: .55,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: section, start: "top 76%", once: true },
    });
    gsap.from(entries, {
      y: 20,
      opacity: 0,
      immediateRender: false,
      duration: .58,
      stagger: .13,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: section.querySelector(".career-timeline"), start: "top 82%", once: true },
    });
  } catch (error) {
    gsap.set([heading, entries], { clearProps: "all" });
  }
})();

// Professional services staggered reveals; the grid is visible without GSAP.
(() => {
  const section = document.getElementById("servicespage");
  if (!section || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const heading = section.querySelector(".services-header");
  const cards = section.querySelectorAll("[data-service-card]");

  try {
    gsap.registerPlugin(ScrollTrigger);
    gsap.from(heading, {
      y: 16,
      opacity: 0,
      immediateRender: false,
      duration: .58,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: section, start: "top 76%", once: true },
    });
    gsap.from(cards, {
      y: 22,
      opacity: 0,
      immediateRender: false,
      duration: .6,
      stagger: .1,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: section.querySelector(".services-grid"), start: "top 82%", once: true },
    });
  } catch (error) {
    gsap.set([heading, cards], { clearProps: "all" });
  }
})();

// Contact and footer reveals are progressive enhancements; content stays visible by default.
(() => {
  const contact = document.getElementById("contactpage");
  const footer = document.querySelector(".portfolio-footer-block");
  if (!contact || !footer || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const contactPanels = contact.querySelectorAll("[data-contact-reveal]");
  const footerColumns = footer.querySelectorAll("[data-footer-reveal]");

  try {
    gsap.registerPlugin(ScrollTrigger);
    gsap.from(contactPanels, {
      y: 20,
      opacity: 0,
      immediateRender: false,
      duration: .62,
      stagger: .12,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: contact, start: "top 78%", once: true },
    });
    gsap.from(footerColumns, {
      y: 18,
      opacity: 0,
      immediateRender: false,
      duration: .56,
      stagger: .09,
      ease: "power2.out",
      clearProps: "opacity,transform",
      scrollTrigger: { trigger: footer, start: "top 88%", once: true },
    });
  } catch (error) {
    gsap.set([contactPanels, footerColumns], { clearProps: "all" });
  }
})();
