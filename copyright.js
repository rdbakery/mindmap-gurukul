(() => {
  const year = String(new Date().getFullYear());
  const copyrightText = `© ${year} Mindmap Learners. All Rights Reserved.`;
  document.querySelectorAll("[data-current-year]").forEach(element => {
    element.textContent = year;
  });

  const currentPageIsWorkspace = Boolean(document.getElementById("canvas"));
  const footer = document.createElement("footer");
  footer.className = currentPageIsWorkspace
    ? "app-copyright app-copyright--workspace"
    : "app-copyright app-page-footer";

  const notice = document.createElement("span");
  notice.className = "app-copyright-text";
  notice.textContent = `© ${year} Mindmap Learners. All Rights Reserved.`;
  footer.appendChild(notice);

  let adminTapCount = 0;
  let adminTapTimer = 0;
  const handleCopyrightTap = () => {
    adminTapCount += 1;
    window.clearTimeout(adminTapTimer);

    if (adminTapCount >= 5) {
      adminTapCount = 0;
      if (typeof isAdmin !== "undefined" && isAdmin) {
        if (typeof disableAdminMode === "function") disableAdminMode();
      } else if (typeof enableAdminMode === "function") {
        enableAdminMode();
      }
      return;
    }

    adminTapTimer = window.setTimeout(() => {
      adminTapCount = 0;
    }, 2500);
  };
  notice.addEventListener("click", handleCopyrightTap);

  if (!currentPageIsWorkspace) {
    const links = document.createElement("nav");
    links.setAttribute("aria-label", "Footer links");

    const guideLink = document.createElement("a");
    guideLink.href = "#userGuideModal";
    guideLink.textContent = "User Guide";
    guideLink.addEventListener("click", event => {
      event.preventDefault();
      window.openUserGuide();
    });
    links.appendChild(guideLink);

    const termsLink = document.createElement("a");
    termsLink.href = document.documentElement.dataset.termsUrl || window.APP_TERMS_URL || "terms.html";
    termsLink.textContent = "Terms";
    links.appendChild(termsLink);
    footer.appendChild(links);
  }

  document.body.appendChild(footer);

  const overlaySelector = [
    "dialog[open]",
    ".note-editor-fullscreen",
    ".exam-test-modal",
    "#nodeQuizEditor",
    ".flashcard-modal",
    ".study-dashboard-fullscreen"
  ].join(",");

  const addOverlayCopyright = overlay => {
    if (overlay === document.getElementById("userGuideModal") || overlay.querySelector(":scope > .app-copyright--overlay")) return;
    const overlayNotice = document.createElement("span");
    overlayNotice.className = "app-copyright app-copyright--overlay app-copyright-text";
    overlayNotice.textContent = copyrightText;
    overlayNotice.setAttribute("aria-label", copyrightText);
    overlayNotice.addEventListener("click", handleCopyrightTap);
    overlay.appendChild(overlayNotice);
  };

  const syncOverlayCopyright = root => {
    if (root.matches?.(overlaySelector)) addOverlayCopyright(root);
    root.querySelectorAll?.(overlaySelector).forEach(addOverlayCopyright);
  };

  syncOverlayCopyright(document.body);
  new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE) syncOverlayCopyright(node);
    }));
  }).observe(document.body, { childList: true, subtree: true });

  window.openUserGuide = () => {
    const modal = document.getElementById("userGuideModal");
    if (!modal) {
      window.open("https://youtu.be/5iraDyHm6WY", "_blank", "noopener,noreferrer");
      return;
    }
    const frame = modal.querySelector("iframe[data-src]");
    if (frame && !frame.hasAttribute("src")) frame.src = frame.dataset.src;
    if (!modal.open) modal.showModal();
  };

  window.closeUserGuide = () => {
    const modal = document.getElementById("userGuideModal");
    if (!modal?.open) return;
    modal.close();
  };

  document.getElementById("userGuideModal")?.addEventListener("close", event => {
    event.currentTarget.querySelector("iframe[data-src]")?.removeAttribute("src");
  });

})();
