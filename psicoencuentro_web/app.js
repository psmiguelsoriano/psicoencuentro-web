/**
 * ============================================================================
 * PSICOENCUENTRO - LÓGICA INTERACTIVA DEL SITIO WEB
 * ============================================================================
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Sticky Header Effect on Scroll
  const header = document.querySelector('.site-header');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 20) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  // 2. Mobile Drawer Navigation
  const mobileToggle = document.getElementById('mobile-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const drawerClose = document.getElementById('drawer-close');
  const drawerLinks = document.querySelectorAll('.drawer-link');

  const openDrawer = () => {
    mobileDrawer.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  const closeDrawer = () => {
    mobileDrawer.classList.remove('active');
    document.body.style.overflow = '';
  };

  if (mobileToggle) mobileToggle.addEventListener('click', openDrawer);
  if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
  if (mobileDrawer) {
    mobileDrawer.addEventListener('click', (e) => {
      if (e.target === mobileDrawer) closeDrawer();
    });
  }
  drawerLinks.forEach(link => link.addEventListener('click', closeDrawer));

  // 3. Tab Navigation (Sedes & Modalidades)
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');

      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPane = document.getElementById(targetId);
      if (targetPane) {
        targetPane.classList.add('active');
      }
    });
  });

  // 4. FAQ Accordion
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const question = item.querySelector('.faq-question');
    if (question) {
      question.addEventListener('click', () => {
        const isActive = item.classList.contains('active');
        // Close others for clean single-view accordion
        faqItems.forEach(other => other.classList.remove('active'));
        if (!isActive) {
          item.classList.add('active');
        }
      });
    }
  });

  // 5. Render Blog Articles from blog-posts.js
  const blogGrid = document.getElementById('blog-grid');
  const blogModal = document.getElementById('blog-modal');
  const modalClose = document.getElementById('modal-close');
  const modalTag = document.getElementById('modal-article-tag');
  const modalTitle = document.getElementById('modal-article-title');
  const modalMeta = document.getElementById('modal-article-meta');
  const modalBody = document.getElementById('modal-article-body');
  const modalRefsList = document.getElementById('modal-refs-list');
  const modalRefsWrap = document.getElementById('modal-references-wrap');

  if (blogGrid && typeof BLOG_POSTS !== 'undefined') {
    blogGrid.innerHTML = '';
    BLOG_POSTS.forEach((post, index) => {
      const card = document.createElement('article');
      card.className = 'blog-card';
      card.setAttribute('data-id', post.id);
      card.innerHTML = `
        <div class="blog-meta">
          <span class="blog-category">${post.category}</span>
          <span class="blog-time">${post.readTime}</span>
        </div>
        <h3 class="blog-title">${post.title}</h3>
        <p class="blog-excerpt">${post.summary}</p>
        <span class="blog-read-more">
          Leer artículo completo
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        </span>
      `;

      card.addEventListener('click', () => openArticleModal(post));
      blogGrid.appendChild(card);
    });
  }

  function openArticleModal(post) {
    if (!blogModal) return;
    modalTag.textContent = post.category;
    modalTitle.textContent = post.title;
    modalMeta.textContent = `Por ${post.author} • ${post.date} • ${post.readTime}`;

    // Paragraphs
    modalBody.innerHTML = post.content.map(p => `<p>${p}</p>`).join('');

    // References
    if (post.references && post.references.length > 0) {
      modalRefsWrap.style.display = 'block';
      modalRefsList.innerHTML = post.references.map(ref => `<li>${ref}</li>`).join('');
    } else {
      modalRefsWrap.style.display = 'none';
    }

    blogModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  const closeArticleModal = () => {
    if (!blogModal) return;
    blogModal.classList.remove('active');
    document.body.style.overflow = '';
  };

  if (modalClose) modalClose.addEventListener('click', closeArticleModal);
  if (blogModal) {
    blogModal.addEventListener('click', (e) => {
      if (e.target === blogModal) closeArticleModal();
    });
  }

  // Keyboard accessibility (ESC closes modal or drawer)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeArticleModal();
      closeDrawer();
    }
  });

  // 6. Smooth Scroll for Anchor Links (with Header Offset)
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      const targetId = this.getAttribute('href');
      if (targetId === '#' || targetId === '') return;
      const targetEl = document.querySelector(targetId);
      if (targetEl) {
        e.preventDefault();
        const headerOffset = 80;
        const elementPosition = targetEl.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        });
      }
    });
  });
});
