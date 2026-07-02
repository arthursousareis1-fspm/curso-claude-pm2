(function () {
  'use strict';

  // ---------- Analytics ----------
  // Fonte primária: 08-mapeamento-eventos/Mapeamento_Eventos_Verificacao_Identidade_KYC.xlsx
  // Convenções: Guia_de_Eventos_ArenaCash.pdf (snake_case; {objeto}_{ação} para cliques;
  // {tela}_screen para visualizações de tela; {objeto}_{estado} para mudanças de estado).
  //
  // Eventos marcados com "Sugerido" abaixo não constam na planilha — foram propostos
  // seguindo o mesmo padrão, para não deixar nenhum elemento clicável sem tracking:
  //   - kyc_help_modal_close_click     (fechar o modal de ajuda)
  //   - kyc_fallback_modal_cancel_click (cancelar o modal de envio manual)
  //   - kyc_fallback_submitted          (submeter o formulário de envio manual —
  //                                      equivalente a "risk_profile_submitted" no guia)
  //   - kyc_prototype_restarted         (botão "Reiniciar protótipo" — controle exclusivo
  //                                      deste protótipo, sem equivalente em produção)

  var MOCK_USER_ID = 'user_demo_001';

  function track(eventName, properties) {
    console.log('[ArenaCash Analytics] ' + eventName, properties || {});
  }

  function slugifyStatus(text) {
    return text
      .trim()
      .toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\s+/g, '_');
  }

  function getLightingStatus() {
    var pill = document.querySelector('.status-pill');
    return pill ? slugifyStatus(pill.textContent) : null;
  }

  function parseBRL(text) {
    var digits = text.replace(/[^\d,]/g, '').replace(',', '.');
    var value = parseFloat(digits);
    return isNaN(value) ? null : value;
  }

  var SCREEN_META = {
    1: {
      number: 'Tela 1 de 3',
      title: 'Preparo',
      desc: 'Passo novo do funil: aparece antes de abrir a câmera, com um checklist rápido para evitar as falhas mais comuns na verificação.'
    },
    2: {
      number: 'Tela 2 de 3',
      title: 'Captura (selfie + documento)',
      desc: 'Câmera com guia de posicionamento e feedback de iluminação em tempo real, além de um fallback manual para quem tiver dificuldade — hoje esse é o ponto de maior abandono.'
    },
    3: {
      number: 'Tela 3 de 3',
      title: 'Resultado da verificação',
      desc: 'Confirmação rápida (meta: ~40s) que já direciona para o próximo passo de ativação, sugerindo um valor inicial de aplicação.'
    }
  };

  var checklistState = { luz: false, documento: false, acessorios: false };

  var screenNumberEl = document.getElementById('screenNumber');
  var screenTitleEl = document.getElementById('screenTitle');
  var screenDescEl = document.getElementById('screenDesc');
  var phoneFrameEl = document.querySelector('.phone-frame');

  var prepForm = document.getElementById('prepForm');
  var prepError = document.getElementById('prepError');
  var docType = document.getElementById('docType');

  var fallbackForm = document.getElementById('fallbackForm');
  var fallbackError = document.getElementById('fallbackError');
  var fbName = document.getElementById('fbName');
  var fbDoc = document.getElementById('fbDoc');

  var btnCapture = document.getElementById('btnCapture');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  // ---------- Navegação entre telas ----------

  function trackScreenView(n, trigger) {
    if (n === 1) {
      track('kyc_prep_screen', {
        user_id: MOCK_USER_ID,
        entry_point: trigger === 'back_click' ? 'back_navigation' : 'app_open'
      });
    } else if (n === 2) {
      track('kyc_capture_screen', {
        user_id: MOCK_USER_ID,
        document_type: docType.value || null
      });
    } else if (n === 3) {
      track('kyc_result_screen', {
        user_id: MOCK_USER_ID,
        verification_result: 'success',
        verification_method: trigger === 'fallback_submitted' ? 'manual' : 'camera',
        duration_seconds: 40
      });
    }
  }

  function goToScreen(n, trigger) {
    document.querySelectorAll('.screen-content[data-screen]').forEach(function (el) {
      var isActive = el.getAttribute('data-screen') === String(n);
      el.classList.toggle('is-hidden', !isActive);
      if (isActive) {
        el.scrollTop = 0;
      }
    });

    var meta = SCREEN_META[n];
    screenNumberEl.textContent = meta.number;
    screenTitleEl.textContent = meta.title;
    screenDescEl.textContent = meta.desc;

    if (phoneFrameEl) {
      phoneFrameEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    trackScreenView(n, trigger);
  }

  // ---------- Toast ----------

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    // força reflow para a transição funcionar ao remover/adicionar hidden em sequência
    void toastEl.offsetWidth;
    toastEl.classList.add('show');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
      setTimeout(function () {
        toastEl.hidden = true;
      }, 200);
    }, 2600);
  }

  // ---------- Modais ----------

  function openModal(id) {
    document.getElementById(id).hidden = false;
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
  }

  document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) {
        backdrop.hidden = true;
      }
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach(function (m) {
        m.hidden = true;
      });
    }
  });

  // ---------- Tela 1: checklist (toggle) ----------
  // Evento: kyc_checklist_item_toggled (planilha)

  document.querySelectorAll('.checklist-item').forEach(function (item) {
    item.addEventListener('click', function () {
      var key = item.getAttribute('data-check');
      checklistState[key] = !checklistState[key];
      item.classList.toggle('checked', checklistState[key]);
      item.setAttribute('aria-pressed', String(checklistState[key]));

      track('kyc_checklist_item_toggled', {
        item: key,
        checked: checklistState[key]
      });
    });
  });

  // ---------- Tela 1: tipo de documento ----------
  // Evento: kyc_document_type_selected (planilha)

  docType.addEventListener('change', function () {
    track('kyc_document_type_selected', {
      document_type: docType.value
    });
  });

  // ---------- Tela 1: validação do formulário e avanço ----------
  // Evento: kyc_start_click (planilha)

  prepForm.addEventListener('submit', function (e) {
    e.preventDefault();

    var allChecked = Object.keys(checklistState).every(function (key) {
      return checklistState[key];
    });
    var hasDoc = docType.value !== '';
    var validationPassed = allChecked && hasDoc;

    track('kyc_start_click', {
      document_type: docType.value || null,
      checklist_completed: allChecked,
      validation_passed: validationPassed
    });

    if (!validationPassed) {
      var missing = [];
      if (!allChecked) missing.push('confirme os itens do checklist');
      if (!hasDoc) missing.push('selecione o tipo de documento');

      prepError.textContent = 'Antes de continuar, ' + missing.join(' e ') + '.';
      prepError.hidden = false;
      docType.classList.toggle('input-error', !hasDoc);

      if (!hasDoc) {
        docType.focus();
      }
      return;
    }

    prepError.hidden = true;
    docType.classList.remove('input-error');
    goToScreen(2, 'start_click');
  });

  // Evento: kyc_help_click (planilha)
  document.getElementById('btnHelp').addEventListener('click', function () {
    track('kyc_help_click', { screen_name: 'preparo' });
    openModal('helpModal');
  });

  // Evento: kyc_help_modal_close_click (Sugerido — não consta na planilha;
  // segue padrão {objeto}_{ação} do guia)
  document.getElementById('closeHelpModal').addEventListener('click', function () {
    track('kyc_help_modal_close_click', { screen_name: 'preparo' });
    closeModal('helpModal');
  });

  // ---------- Tela 2: voltar, captura e fallback ----------

  // Evento: kyc_back_click (planilha — linha "Captura")
  document.getElementById('backTo1').addEventListener('click', function () {
    track('kyc_back_click', { from_screen: 'captura', to_screen: 'preparo' });
    goToScreen(1, 'back_click');
  });

  // Evento: kyc_fallback_click (planilha)
  document.getElementById('btnFallback').addEventListener('click', function () {
    track('kyc_fallback_click', { lighting_status: getLightingStatus() });
    openModal('fallbackModal');
  });

  // Evento: kyc_fallback_modal_cancel_click (Sugerido — não consta na planilha;
  // segue padrão {objeto}_{ação} do guia)
  document.getElementById('cancelFallback').addEventListener('click', function () {
    track('kyc_fallback_modal_cancel_click', { screen_name: 'captura' });
    closeModal('fallbackModal');
    fallbackError.hidden = true;
  });

  // Evento: kyc_fallback_submitted (Sugerido — não consta na planilha;
  // segue padrão {objeto}_{estado} do guia, equivalente a "risk_profile_submitted")
  fallbackForm.addEventListener('submit', function (e) {
    e.preventDefault();

    var name = fbName.value.trim();
    var doc = fbDoc.value.trim();
    var validName = name.length >= 3;
    var validDoc = /^\d{5,}$/.test(doc);
    var validationPassed = validName && validDoc;

    track('kyc_fallback_submitted', { validation_passed: validationPassed });

    fbName.classList.toggle('input-error', !validName);
    fbDoc.classList.toggle('input-error', !validDoc);

    if (!validationPassed) {
      fallbackError.textContent = 'Informe seu nome completo e um número de documento válido (somente números, mínimo 5 dígitos).';
      fallbackError.hidden = false;
      return;
    }

    fallbackError.hidden = true;
    closeModal('fallbackModal');
    fallbackForm.reset();
    fbName.classList.remove('input-error');
    fbDoc.classList.remove('input-error');
    showToast('Documento enviado para análise manual.');
    goToScreen(3, 'fallback_submitted');
  });

  // Evento: kyc_capture_click (planilha)
  btnCapture.addEventListener('click', function () {
    track('kyc_capture_click', { lighting_status: getLightingStatus() });

    btnCapture.disabled = true;
    btnCapture.textContent = 'Capturando...';

    setTimeout(function () {
      btnCapture.disabled = false;
      btnCapture.textContent = 'Capturar foto';
      goToScreen(3, 'capture_click');
    }, 900);
  });

  // ---------- Tela 3: voltar e ações finais ----------

  // Evento: kyc_back_click (planilha — linha "Resultado")
  document.getElementById('backTo2').addEventListener('click', function () {
    track('kyc_back_click', { from_screen: 'resultado', to_screen: 'captura' });
    goToScreen(2, 'back_click');
  });

  // Evento: kyc_invest_click (planilha)
  document.getElementById('btnInvest').addEventListener('click', function () {
    var amountEl = document.querySelector('.suggestion-card .value');
    track('kyc_invest_click', {
      suggested_amount_brl: amountEl ? parseBRL(amountEl.textContent) : null
    });
    showToast('Redirecionando para o fluxo de investimento (fora do escopo deste protótipo).');
  });

  // Evento: kyc_profile_click (planilha — sem propriedades definidas)
  document.getElementById('btnProfile').addEventListener('click', function () {
    track('kyc_profile_click', {});
    showToast('Fora do escopo deste protótipo.');
  });

  // ---------- Reiniciar protótipo ----------
  // Evento: kyc_prototype_restarted (Sugerido — controle exclusivo deste protótipo,
  // sem equivalente em produção; segue padrão {objeto}_{estado} do guia)

  document.getElementById('btnRestart').addEventListener('click', function () {
    track('kyc_prototype_restarted', {});

    checklistState = { luz: false, documento: false, acessorios: false };
    document.querySelectorAll('.checklist-item').forEach(function (item) {
      item.classList.remove('checked');
      item.setAttribute('aria-pressed', 'false');
    });

    docType.value = '';
    docType.classList.remove('input-error');
    prepError.hidden = true;

    fallbackForm.reset();
    fbName.classList.remove('input-error');
    fbDoc.classList.remove('input-error');
    fallbackError.hidden = true;

    goToScreen(1, 'restart');
  });

  // ---------- Estado inicial ----------

  goToScreen(1, 'app_open');
})();
