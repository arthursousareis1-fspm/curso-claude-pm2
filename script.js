(function () {
  'use strict';

  /* ============================================================
     STATE
  ============================================================ */
  let selectedProduct = {
    name:   'CDB DI 115%',
    issuer: 'Banco Inter · Liquidez diária',
    rate:   '17,3',
    min:    100,
  };
  let currentAmount = 235;
  let simIndex = 1; // índice atual em simAmounts (começa em R$500)
  const simAmounts = [250, 500, 1000, 2000];
  const RATE = 0.1725; // CDB DI 115% com Selic 15%

  /* ============================================================
     DOM REFS
  ============================================================ */
  const page     = document.querySelector('.proto-page');
  // os 3 wrappers de tela (excluindo o rodapé)
  const wrappers = Array.from(page.children).filter(el => !el.classList.contains('proto-footer'));
  const [s1, s2, s3] = wrappers;

  /* ============================================================
     ANALYTICS — helper de tracking
     Formato: [ArenaCash] nome_do_evento { propriedades }
  ============================================================ */
  function track(eventName, props) {
    console.log('[ArenaCash]', eventName, props);
  }

  // Gera product_id a partir do nome (ex: "CDB DI 115%" → "cdb_di_115")
  function toProductId(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  // Retorna a tela atual por índice
  const SCREEN_NAMES = ['home', 'product_selection', 'investment_confirm'];

  /* ============================================================
     ESTILOS INJETADOS (navegação + feedback visual)
  ============================================================ */
  const styleTag = document.createElement('style');
  styleTag.textContent = `
    /* Esconde todas as telas, exceto o rodapé */
    .proto-page > div:not(.proto-footer) { display: none; }
    .proto-page > div.screen-active {
      display: flex; flex-direction: column; align-items: center;
    }

    /* Animações de transição entre telas */
    @keyframes slideFwd  { from { opacity:0; transform:translateX(32px);  } to { opacity:1; transform:translateX(0); } }
    @keyframes slideBack { from { opacity:0; transform:translateX(-32px); } to { opacity:1; transform:translateX(0); } }
    .anim-fwd  .device { animation: slideFwd  240ms cubic-bezier(0.16,1,0.3,1) both; }
    .anim-back .device { animation: slideBack 240ms cubic-bezier(0.16,1,0.3,1) both; }

    /* Hover em cards clicáveis */
    .product-card, .category-card { cursor: pointer; transition: border-color 150ms; }

    /* Erro de validação */
    .input-error { border-color: #D93434 !important; background: #fff !important; }
    .error-msg {
      display: block;
      font-family: 'Inter', sans-serif; font-size: 12px;
      color: #D93434; padding: 4px 16px 0;
    }

    /* Modal de sucesso */
    .success-overlay {
      position: absolute; inset: 0;
      background: rgba(10,10,10,0.95);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      z-index: 200; padding: 32px; border-radius: 44px;
      animation: slideFwd 280ms cubic-bezier(0.16,1,0.3,1) both;
    }
    .success-icon {
      width: 76px; height: 76px; border-radius: 50%;
      background: rgba(31,160,91,0.12); border: 1.5px solid rgba(31,160,91,0.35);
      display: flex; align-items: center; justify-content: center;
      margin-bottom: 22px;
    }
    .success-title {
      font-family: 'Archivo', sans-serif; font-size: 26px; font-weight: 900;
      color: #fff; text-align: center; letter-spacing: -0.02em;
      line-height: 1.15; margin-bottom: 18px;
    }
    .success-amount {
      font-family: 'Inter', sans-serif; font-size: 40px; font-weight: 500;
      color: #1FA05B; font-variant-numeric: tabular-nums;
      line-height: 1; margin-bottom: 4px;
    }
    .success-label {
      font-family: 'Inter', sans-serif; font-size: 12px;
      color: rgba(255,255,255,0.38); margin-bottom: 18px;
    }
    .success-body {
      font-family: 'Inter', sans-serif; font-size: 13px;
      color: rgba(255,255,255,0.5); text-align: center;
      line-height: 1.55; margin-bottom: 32px;
    }
    .success-btn {
      width: 100%; background: #1FA05B; color: #fff;
      font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 600;
      padding: 15px; border-radius: 10px; border: none;
      cursor: pointer; margin-bottom: 10px;
    }
    .success-btn-sec {
      width: 100%; background: transparent; color: rgba(255,255,255,0.4);
      font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 600;
      padding: 12px; border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.1); cursor: pointer;
    }
  `;
  document.head.appendChild(styleTag);

  /* ============================================================
     LAYOUT — muda de side-by-side para single screen
  ============================================================ */
  page.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:0; min-width:unset; padding:32px 16px;';
  document.body.style.minWidth = 'unset';
  document.querySelectorAll('.screen-label').forEach(el => el.style.display = 'none');

  /* ============================================================
     NAVEGAÇÃO
  ============================================================ */
  let navStack = [0];
  let currentIdx = 0;

  // Mapeamento de índice → evento de screen view e propriedades
  function fireScreenEvent(idx) {
    if (idx === 0) {
      track('home_screen', {
        user_id: 'lucas_demo',
        plan_type: 'basic',
        account_age_days: 1,
        has_invested: false,
      });
    } else if (idx === 1) {
      track('product_selection_screen', {
        user_id: 'lucas_demo',
        entry_point: navStack.length > 1 ? SCREEN_NAMES[navStack[navStack.length - 2]] : 'direct',
        account_age_days: 1,
      });
    } else if (idx === 2) {
      track('investment_confirm_screen', {
        user_id: 'lucas_demo',
        product_id: toProductId(selectedProduct.name),
        product_name: selectedProduct.name,
        entry_point: 'product_selection',
      });
    }
  }

  function show(idx, dir) {
    wrappers[currentIdx].classList.remove('screen-active', 'anim-fwd', 'anim-back');
    currentIdx = idx;
    const w = wrappers[idx];
    w.classList.add('screen-active', dir === 'fwd' ? 'anim-fwd' : 'anim-back');
    w.querySelector('.screen-content')?.scrollTo(0, 0);
    setTimeout(() => w.classList.remove('anim-fwd', 'anim-back'), 260);
    fireScreenEvent(idx);
  }

  function goTo(idx) {
    if (idx === 2) syncScreen3();
    navStack.push(idx);
    show(idx, 'fwd');
  }

  function goBack() {
    if (navStack.length > 1) {
      navStack.pop();
      show(navStack[navStack.length - 1], 'back');
    }
  }

  // inicia na tela 1
  show(0, 'fwd');

  /* ============================================================
     BOTTOM NAV — todas as telas
     Evento sugerido (não mapeado explicitamente, segue padrão guia)
  ============================================================ */
  [s1, s2, s3].forEach((screen, screenIdx) => {
    screen.querySelectorAll('.nav-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const tabName = tab.querySelector('.nav-tab-label')?.textContent.trim().toLowerCase() || 'unknown';
        track('bottom_nav_click', {
          user_id: 'lucas_demo',
          tab_name: tabName,
          origin_screen: SCREEN_NAMES[screenIdx],
        });
      });
    });
  });

  /* ============================================================
     TELA 1 — HOME
  ============================================================ */

  // CTA principal "Começar a investir" → guided_invest_click
  on(s1, '.btn-primary', 'click', e => {
    e.preventDefault();
    track('guided_invest_click', {
      user_id: 'lucas_demo',
      entry_point: 'home_cta_primary',
    });
    goTo(1);
  });

  // Link secundário "Explorar todos os produtos" → explore_all_click
  on(s1, '.btn-text', 'click', e => {
    e.preventDefault();
    track('explore_all_click', {
      user_id: 'lucas_demo',
      entry_point: 'home_cta_secondary',
    });
    goTo(1);
  });

  // Cards de categoria "Por onde começar?" → category_card_click
  s1.querySelectorAll('.category-card').forEach((card, idx) => {
    card.addEventListener('click', () => {
      const categoryName = card.querySelector('.category-name')?.textContent.trim() || 'unknown';
      const isFeatured   = card.classList.contains('featured');
      track('category_card_click', {
        user_id: 'lucas_demo',
        category_name: categoryName.toLowerCase(),
        is_featured: isFeatured,
        position_in_list: idx,
      });
      if (isFeatured) goTo(1);
    });
  });

  // "Ver tudo" (section-link) → explore_all_click
  on(s1, '.section-link', 'click', e => {
    e.preventDefault();
    track('explore_all_click', {
      user_id: 'lucas_demo',
      entry_point: 'home_section_ver_tudo',
    });
    goTo(1);
  });

  // "Simular com outro valor" → projection_simulate_click
  s1.querySelectorAll('a').forEach(a => {
    if (!a.textContent.includes('Simular')) return;
    a.addEventListener('click', e => {
      e.preventDefault();
      track('projection_simulate_click', {
        user_id: 'lucas_demo',
        entry_point: 'home_projection_card',
      });
      simIndex = (simIndex + 1) % simAmounts.length;
      const val     = simAmounts[simIndex];
      const nextVal = simAmounts[(simIndex + 1) % simAmounts.length];
      refreshHomeProjection(val);
      a.textContent = `Simular com ${fmtBRL(nextVal)} →`;
    });
  });

  function refreshHomeProjection(value) {
    const rows = s1.querySelectorAll('.projection-card .projection-row');
    refreshRow(rows[0], value, 3);
    refreshRow(rows[1], value, 6);
    refreshRow(rows[2], value, 12);
    const title = s1.querySelector('.projection-title');
    if (title) title.textContent = `CDB DI 115% · se você investir ${fmtBRL(value)} hoje`;
  }

  /* ============================================================
     TELA 2 — ESCOLHA GUIADA
  ============================================================ */

  // Botão voltar → nav_back_click (segue padrão guia, não mapeado no doc)
  on(s2, '.nav-back', 'click', () => {
    track('nav_back_click', {
      user_id: 'lucas_demo',
      origin_screen: 'product_selection',
    });
    goBack();
  });

  s2.querySelectorAll('.product-card').forEach((card, idx) => {
    const productName    = card.querySelector('.product-name')?.textContent.trim()   || 'unknown';
    const isRecommended  = !!card.querySelector('.badge-recommended');
    const minAmountText  = card.querySelector('.product-min strong')?.textContent    || 'R$ 100';
    const minAmountBrl   = parseMinValue(minAmountText);

    // Clique no botão "Escolher" → product_choose_click
    card.querySelector('.btn-invest')?.addEventListener('click', e => {
      e.stopPropagation(); // não dispara o card_click abaixo
      track('product_choose_click', {
        user_id: 'lucas_demo',
        product_id: toProductId(productName),
        product_name: productName,
        product_type: 'renda_fixa',
        is_recommended: isRecommended,
        position_in_list: idx,
        min_amount_brl: minAmountBrl,
      });
    });

    // Clique no corpo do card (fora do botão) → product_card_click
    card.addEventListener('click', e => {
      if (e.target.closest('.btn-invest')) return; // já tratado acima

      track('product_card_click', {
        user_id: 'lucas_demo',
        product_id: toProductId(productName),
        product_name: productName,
        is_recommended: isRecommended,
        position_in_list: idx,
      });

      // feedback visual
      s2.querySelectorAll('.product-card').forEach(c => {
        c.style.outline = '';
        c.style.outlineOffset = '';
      });
      card.style.outline      = '2px solid #FF494C';
      card.style.outlineOffset = '-2px';

      selectedProduct = {
        name:   productName,
        issuer: card.querySelector('.product-issuer')?.textContent.trim() || 'Banco Inter · Liquidez diária',
        rate:   card.querySelector('.product-rate-value')?.textContent.trim().replace('%', '') || '17,3',
        min:    minAmountBrl,
      };

      // Dispara product_choose_click junto com a navegação (clique no card = intenção de escolha)
      track('product_choose_click', {
        user_id: 'lucas_demo',
        product_id: toProductId(productName),
        product_name: productName,
        product_type: 'renda_fixa',
        is_recommended: isRecommended,
        position_in_list: idx,
        min_amount_brl: minAmountBrl,
      });

      setTimeout(() => goTo(2), 160);
    });
  });

  /* ============================================================
     TELA 3 — CONFIRMAÇÃO
  ============================================================ */

  // Botão voltar → nav_back_click
  on(s3, '.nav-back', 'click', () => {
    track('nav_back_click', {
      user_id: 'lucas_demo',
      origin_screen: 'investment_confirm',
    });
    goBack();
  });

  // Pills de valor rápido → quick_amount_click + investment_amount_changed
  s3.querySelectorAll('.quick-pill').forEach((pill, idx) => {
    pill.addEventListener('click', () => {
      const prevAmount   = currentAmount;
      const newAmount    = parsePillValue(pill.textContent);
      const pillAmountBrl = newAmount;

      track('quick_amount_click', {
        user_id: 'lucas_demo',
        product_id: toProductId(selectedProduct.name),
        amount_brl: pillAmountBrl,
        pill_position: idx,
      });

      if (newAmount !== prevAmount) {
        track('investment_amount_changed', {
          user_id: 'lucas_demo',
          product_id: toProductId(selectedProduct.name),
          from_amount_brl: prevAmount,
          to_amount_brl: newAmount,
          input_method: 'pill',
        });
      }

      s3.querySelectorAll('.quick-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentAmount = newAmount;
      renderAmount(currentAmount);
      renderProjections(currentAmount);
      clearError();
    });
  });

  // Botão "Investir agora" → investment_started
  on(s3, '.btn-primary-full', 'click', () => {
    if (currentAmount < selectedProduct.min) {
      // Erro de validação — sugerido: investment_error (segue padrão {objeto}_{estado})
      track('investment_error', {
        user_id: 'lucas_demo',
        product_id: toProductId(selectedProduct.name),
        amount_brl: currentAmount,
        error_reason: 'below_minimum',
        min_amount_brl: selectedProduct.min,
      });
      showError(`Valor mínimo: R$ ${selectedProduct.min},00`);
    } else {
      track('investment_started', {
        user_id: 'lucas_demo',
        product_id: toProductId(selectedProduct.name),
        product_name: selectedProduct.name,
        product_type: 'renda_fixa',
        amount_brl: currentAmount,
        has_used_guide: true,
        is_first_investment: true,
      });
      showSuccessModal(currentAmount);
    }
  });

  function syncScreen3() {
    const issuerShort = selectedProduct.issuer.split('·')[0].trim();
    setTxt(s3, '.nav-title',             `${selectedProduct.name} · ${issuerShort}`);
    setTxt(s3, '.confirm-product-name',   selectedProduct.name);
    setTxt(s3, '.confirm-product-detail', selectedProduct.issuer);
    setTxt(s3, '.confirm-rate-value',     selectedProduct.rate);

    currentAmount = Math.max(235, selectedProduct.min);
    renderAmount(currentAmount);
    renderProjections(currentAmount);

    s3.querySelectorAll('.quick-pill').forEach(p => {
      p.classList.toggle('active', p.textContent.trim() === 'R$235');
    });

    const hint = s3.querySelector('.input-hint');
    if (hint) hint.textContent = `Mínimo: R$ ${selectedProduct.min},00 · Ticket médio dos usuários: R$ 235`;

    clearError();
  }

  function renderAmount(value) {
    const el = s3.querySelector('.input-amount');
    if (el) el.textContent = fmtDecimal(value);
  }

  function renderProjections(value) {
    const rows = s3.querySelectorAll('.projection-card .projection-row');
    refreshRow(rows[0], value, 3);
    refreshRow(rows[1], value, 6);
    refreshRow(rows[2], value, 12);
  }

  function showError(msg) {
    const iv = s3.querySelector('.input-value');
    iv?.classList.add('input-error');
    let err = s3.querySelector('.error-msg');
    if (!err) {
      err = document.createElement('span');
      err.className = 'error-msg';
      iv?.parentElement?.insertBefore(err, iv.nextSibling);
    }
    err.textContent = msg;
  }

  function clearError() {
    s3.querySelector('.input-value')?.classList.remove('input-error');
    s3.querySelector('.error-msg')?.remove();
  }

  function showSuccessModal(amount) {
    s3.querySelector('.success-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.className = 'success-overlay';
    overlay.innerHTML = `
      <div class="success-icon">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none"
             stroke="#1FA05B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
      <p class="success-title">Investimento<br/>realizado!</p>
      <p class="success-amount">${fmtBRL(amount)}</p>
      <p class="success-label">aplicados em ${selectedProduct.name}</p>
      <p class="success-body">
        Seu dinheiro já está rendendo<br/>
        <strong style="color:#fff">${selectedProduct.rate}% a.a.</strong>
        Acompanhe na sua carteira.
      </p>
      <button class="success-btn"     id="js-go-carteira">Ver minha carteira</button>
      <button class="success-btn-sec" id="js-go-home">Voltar para o início</button>
    `;

    s3.querySelector('.device').appendChild(overlay);

    // "Ver minha carteira" → success_cta_click (sugerido, segue padrão guia)
    overlay.querySelector('#js-go-carteira')?.addEventListener('click', () => {
      track('success_cta_click', {
        user_id: 'lucas_demo',
        cta_label: 'ver_carteira',
        product_id: toProductId(selectedProduct.name),
        amount_brl: amount,
      });
      overlay.remove();
      navStack = [0];
      show(0, 'back');
    });

    // "Voltar para o início" → success_cta_click
    overlay.querySelector('#js-go-home')?.addEventListener('click', () => {
      track('success_cta_click', {
        user_id: 'lucas_demo',
        cta_label: 'voltar_home',
        product_id: toProductId(selectedProduct.name),
        amount_brl: amount,
      });
      overlay.remove();
      navStack = [0];
      show(0, 'back');
    });
  }

  /* ============================================================
     HELPERS
  ============================================================ */

  function refreshRow(row, principal, months) {
    if (!row) return;
    const total = principal * Math.pow(1 + RATE, months / 12);
    const gain  = total - principal;
    setTxt(row, '.projection-value', fmtBRL(total));
    setTxt(row, '.projection-gain',  `+${fmtBRL(gain)}`);
  }

  function fmtBRL(n) {
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function fmtDecimal(n) {
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function parsePillValue(text) {
    const t = text.trim().replace(/R\$\s?/i, '').toUpperCase();
    if (t.endsWith('K')) return parseInt(t) * 1000;
    return parseInt(t.replace(/\D/g, '')) || 235;
  }

  function parseMinValue(text) {
    return parseInt(text.replace(/\D/g, '')) || 100;
  }

  function on(scope, selector, event, handler) {
    scope.querySelector(selector)?.addEventListener(event, handler);
  }

  function setTxt(scope, selector, value) {
    const el = scope.querySelector(selector);
    if (el) el.textContent = value;
  }

})();
