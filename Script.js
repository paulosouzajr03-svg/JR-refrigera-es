"use strict";

(() => {
  const STORAGE_KEY = "jr-refrigeracao.v1";
  const defaultServices = [
    { id: "instalacao", name: "Instalação de ar-condicionado", description: "Instalação cuidadosa para o melhor desempenho e conforto.", icon: "install", labor: 0 },
    { id: "preventiva", name: "Manutenção preventiva", description: "Cuidados periódicos para ajudar seu equipamento a funcionar melhor.", icon: "maintenance", labor: 0 },
    { id: "corretiva", name: "Manutenção corretiva", description: "Diagnóstico e solução para falhas e equipamentos com problemas.", icon: "repair", labor: 0 },
    { id: "higienizacao", name: "Higienização", description: "Limpeza técnica para mais cuidado com o ar e o equipamento.", icon: "clean", labor: 0 },
    { id: "recarga", name: "Recarga de gás", description: "Verificação do sistema e recarga quando tecnicamente necessária.", icon: "gas", labor: 0 },
    { id: "conserto", name: "Conserto de equipamentos", description: "Assistência para identificar defeitos e recuperar equipamentos.", icon: "tools", labor: 0 },
    { id: "camara-fria", name: "Câmaras frigoríficas", description: "Instalação e manutenção de sistemas para conservação a frio.", icon: "coldroom", labor: 0 },
    { id: "comercial-residencial", name: "Refrigeração comercial e residencial", description: "Soluções para casas, comércios e diferentes necessidades.", icon: "home", labor: 0 },
    { id: "outros-servicos", name: "Outros serviços", description: "Conte para nós o que você precisa e vamos avaliar a melhor solução.", icon: "tools", labor: 0 }
  ];
  const equipmentTypes = [
    "Ar-condicionado Split", "Ar-condicionado Inverter", "Ar-condicionado Janela",
    "Geladeira", "Freezer", "Câmara fria", "Outros"
  ];
  const capacities = [
    "9.000 BTUs", "12.000 BTUs", "18.000 BTUs", "24.000 BTUs",
    "30.000 BTUs", "36.000 BTUs", "Não se aplica", "Outra capacidade"
  ];
  const complexities = ["Simples", "Moderada", "Complexa"];
  const unitFactors = values => Object.fromEntries(values.map(value => [value, 1]));

  const defaultData = () => ({
    config: {
      services: defaultServices.map(service => ({ ...service })),
      equipmentFactors: unitFactors(equipmentTypes),
      capacityFactors: unitFactors(capacities),
      complexityFactors: unitFactors(complexities),
      catalogItems: [],
      marginPercent: 0,
      perKm: 0,
      pricingConfigured: false,
      whatsapp: "",
      companyName: "JR REFRIGERAÇÃO",
      companyPhone: "",
      companyEmail: "",
      companyAddress: ""
    },
    quotes: [],
    adminHash: ""
  });

  let state = defaultData();
  let currentQuote = null;
  let adminTab = "pricing";
  let adminAuthenticated = false;
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
  const roundMoney = value => Math.round((value + Number.EPSILON) * 100) / 100;
  const dateLabel = value => new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(new Date(value));

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function showToast(message, type) {
    const region = $("toastRegion");
    const toast = document.createElement("div");
    toast.className = "toast" + (type === "error" ? " error" : "");
    toast.textContent = message;
    region.appendChild(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  function loadState() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || !parsed.config || !Array.isArray(parsed.config.services) || !Array.isArray(parsed.quotes)) {
        throw new Error("Os dados salvos não possuem o formato esperado.");
      }
      const fresh = defaultData();
      const loadedConfig = parsed.config;
      state = {
        config: {
          ...fresh.config,
          ...loadedConfig,
          services: loadedConfig.services,
          equipmentFactors: { ...fresh.config.equipmentFactors, ...(loadedConfig.equipmentFactors || {}) },
          capacityFactors: { ...fresh.config.capacityFactors, ...(loadedConfig.capacityFactors || {}) },
          complexityFactors: { ...fresh.config.complexityFactors, ...(loadedConfig.complexityFactors || {}) },
          catalogItems: Array.isArray(loadedConfig.catalogItems) ? loadedConfig.catalogItems : []
        },
        quotes: parsed.quotes,
        adminHash: typeof parsed.adminHash === "string" ? parsed.adminHash : ""
      };
    } catch (error) {
      showToast("Não foi possível ler os dados salvos neste navegador. " + error.message, "error");
    }
  }

  function persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      showToast("Não foi possível salvar neste navegador. Verifique o espaço disponível e as permissões de armazenamento.", "error");
      return false;
    }
  }

  function iconSvg(icon) {
    const drawings = {
      install: '<path d="M5 8h14v8H5zM8 11h8M8 13h8M8 16v3m8-3v3M7 5h10v3H7z"/><path d="M9 10v1m3-1v1m3-1v1"/>',
      maintenance: '<path d="M5 8h14v8H5zM8 11h8M8 13h8M8 16v3m8-3v3"/><path d="m18 4 2 2-4 4-2-2zM13 9l2 2"/>',
      repair: '<path d="m14 6 4-3 3 3-3 4-3-1-8 9a2 2 0 0 1-3-3l9-8z"/><path d="m5 17 2 2"/>',
      clean: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3m-15.4-6.4 2.1 2.1m10.6 10.6 2.1 2.1m0-14.8-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="4"/>',
      gas: '<path d="M8 4h8v16H8zM10 8h4m-4 3h4m-2 9v2M6 20h12"/><path d="M12 5V2m-2 0h4"/>',
      tools: '<path d="M14 6a5 5 0 0 0-6 6l-5 5a2 2 0 1 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-3-3z"/><path d="m17 4 3 3"/>',
      coldroom: '<path d="M5 4h14v16H5zM5 9h14M5 15h14M9 4v16m6-16v16"/><path d="M12 10v4m-2-2h4m-3.4-1.4 2.8 2.8m0-2.8-2.8 2.8"/>',
      home: '<path d="m3 11 9-7 9 7v9h-6v-6H9v6H3z"/><path d="M12 9v3m-1.5-1.5h3"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (drawings[icon] || drawings.tools) + '</svg>';
  }

  function renderServices() {
    const grid = $("servicesGrid");
    grid.innerHTML = state.config.services.map(service => `
      <article class="service-card">
        <div class="service-art">${iconSvg(service.icon)}<span class="art-tag">JR REFRIGERAÇÃO</span></div>
        <div class="service-card-content">
          <h3>${escapeHtml(service.name)}</h3>
          <p>${escapeHtml(service.description)}</p>
          <button type="button" data-service="${escapeHtml(service.id)}">Solicitar orçamento <span aria-hidden="true">→</span></button>
        </div>
      </article>
    `).join("");
    const select = $("serviceType");
    const previous = select.value;
    select.innerHTML = state.config.services.map(service =>
      `<option value="${escapeHtml(service.id)}">${escapeHtml(service.name)}</option>`
    ).join("");
    if (state.config.services.some(service => service.id === previous)) select.value = previous;
    renderCatalogOptions();
    updateEstimate();
  }

  function renderCatalogOptions() {
    ["materialCatalog", "partsCatalog"].forEach((selectId, index) => {
      const select = $(selectId);
      if (!select) return;
      const previous = select.value;
      const kind = index === 0 ? "Material" : "Peça";
      const items = state.config.catalogItems.filter(item => item.kind === kind);
      select.innerHTML = `<option value="">Sem ${kind.toLowerCase()} cadastrado</option>` +
        items.map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)} — ${money(item.price)} / un.</option>`).join("");
      if (items.some(item => item.id === previous)) select.value = previous;
    });
    updateEstimate();
  }

  function finiteInput(id) {
    const value = Number($(id).value);
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }

  function calculate() {
    const service = state.config.services.find(item => item.id === $("serviceType").value);
    const quantity = Math.min(50, Math.max(1, Math.floor(finiteInput("quantity") || 1)));
    const complexityName = $("complexity").value;
    const complexity = Number(state.config.complexityFactors[complexityName]);
    const factor = Number.isFinite(complexity) && complexity >= 0 ? complexity : 1;
    const equipmentFactor = Number(state.config.equipmentFactors[$("equipmentType").value]);
    const capacityFactor = Number(state.config.capacityFactors[$("capacity").value]);
    const equipmentMultiplier = Number.isFinite(equipmentFactor) && equipmentFactor >= 0 ? equipmentFactor : 1;
    const capacityMultiplier = Number.isFinite(capacityFactor) && capacityFactor >= 0 ? capacityFactor : 1;
    const laborMultiplier = quantity * factor * equipmentMultiplier * capacityMultiplier;
    const selectedMaterial = state.config.catalogItems.find(item => item.id === $("materialCatalog").value && item.kind === "Material");
    const selectedPart = state.config.catalogItems.find(item => item.id === $("partsCatalog").value && item.kind === "Peça");
    const baseLabor = roundMoney((service ? Number(service.labor) || 0 : 0) * laborMultiplier);
    const extraLabor = roundMoney(finiteInput("extraLabor") * laborMultiplier);
    const materials = roundMoney((selectedMaterial ? Number(selectedMaterial.price) || 0 : 0) * quantity + finiteInput("materials") * quantity);
    const parts = roundMoney((selectedPart ? Number(selectedPart.price) || 0 : 0) * quantity + finiteInput("parts") * quantity);
    const travel = roundMoney(finiteInput("distance") * (Number(state.config.perKm) || 0));
    const otherCosts = roundMoney(finiteInput("otherCosts") * quantity);
    const subtotal = roundMoney(baseLabor + extraLabor + materials + parts + travel + otherCosts);
    const marginPercent = Math.max(0, Number(state.config.marginPercent) || 0);
    const margin = roundMoney(subtotal * marginPercent / 100);
    return {
      service, quantity, complexity: factor, baseLabor, extraLabor, materials, parts, travel, otherCosts,
      subtotal, margin, marginPercent, equipmentMultiplier, capacityMultiplier, total: roundMoney(subtotal + margin)
    };
  }

  function updateEstimate() {
    const submitButton = $("quoteForm").querySelector('button[type="submit"]');
    submitButton.disabled = !state.config.pricingConfigured;
    if (!$("serviceType").value) {
      $("estimateValue").textContent = state.config.pricingConfigured ? money(0) : "—";
      return;
    }
    if (!state.config.pricingConfigured) {
      $("estimateValue").textContent = "—";
      $("estimateBreakdown").textContent = "Valores aguardando configuração da empresa";
      return;
    }
    const estimate = calculate();
    $("estimateValue").textContent = money(estimate.total);
    $("estimateBreakdown").textContent = `${estimate.quantity} equipamento(s) · margem de ${estimate.marginPercent}%`;
  }

  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
    document.body.classList.add("dialog-open");
  }

  function closeDialog(dialog) {
    if (dialog.open) dialog.close();
    if (!document.querySelector("dialog[open]")) document.body.classList.remove("dialog-open");
  }

  function summaryMarkup(quote) {
    return [
      ["Serviço", quote.serviceName],
      ["Equipamento", `${quote.equipment} · ${quote.capacity}`],
      ["Quantidade", `${quote.quantity} equipamento(s)`],
      ["Estimativa", money(quote.total)]
    ].map(([label, value]) => `<div class="quote-summary-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
  }

  function buildQuote() {
    const estimate = calculate();
    if (!estimate.service) {
      showToast("Cadastre ou selecione um serviço para continuar.", "error");
      return null;
    }
    const description = $("description").value.trim();
    return {
      id: "JR-" + new Date().toISOString().replace(/\D/g, "").slice(0, 14),
      createdAt: new Date().toISOString(),
      serviceId: estimate.service.id,
      serviceName: estimate.service.name,
      equipment: $("equipmentType").value,
      capacity: $("capacity").value,
      quantity: estimate.quantity,
      complexity: estimate.complexity,
      equipmentFactor: estimate.equipmentMultiplier,
      capacityFactor: estimate.capacityMultiplier,
      complexityFactor: estimate.complexity,
      distance: finiteInput("distance"),
      description,
      costs: {
        baseLabor: estimate.baseLabor,
        extraLabor: estimate.extraLabor,
        materials: estimate.materials,
        parts: estimate.parts,
        travel: estimate.travel,
        otherCosts: estimate.otherCosts,
        subtotal: estimate.subtotal,
        margin: estimate.margin,
        marginPercent: estimate.marginPercent,
        materialName: (state.config.catalogItems.find(item => item.id === $("materialCatalog").value) || {}).name || "",
        partName: (state.config.catalogItems.find(item => item.id === $("partsCatalog").value) || {}).name || ""
      },
      total: estimate.total,
      status: "Pendente"
    };
  }

  function openCustomerForm() {
    currentQuote = buildQuote();
    if (!currentQuote) return;
    $("customerQuoteSummary").innerHTML = summaryMarkup(currentQuote);
    openDialog($("customerDialog"));
  }

  function quoteDocMarkup(quote) {
    const company = state.config;
    const costs = quote.costs;
    const rows = [
      ["Mão de obra do serviço", costs.baseLabor],
      ["Mão de obra adicional", costs.extraLabor],
      ["Materiais", costs.materials],
      ["Peças adicionais", costs.parts],
      ["Deslocamento", costs.travel],
      ["Outros custos", costs.otherCosts],
      [`Margem configurada (${costs.marginPercent}%)`, costs.margin]
    ];
    const details = [
      ["Nome", quote.customer.name], ["Telefone", quote.customer.phone],
      ["Endereço", quote.customer.address], ["Data", dateLabel(quote.createdAt)]
    ];
    return `
      <div class="quote-doc-header">
        <div class="quote-doc-brand"><span class="brand-mark"><span>J</span><span>R</span><i></i></span><div><h2>${escapeHtml(company.companyName)}</h2><small>CLIMATIZAÇÃO E ASSISTÊNCIA</small></div></div>
        <div class="quote-doc-number"><strong>ORÇAMENTO ${escapeHtml(quote.id)}</strong>${escapeHtml(dateLabel(quote.createdAt))}</div>
      </div>
      <h2 class="quote-doc-title" id="resultTitle">Orçamento de serviço</h2>
      <div class="quote-doc-client">${details.map(([label, value]) => `<div><span>${escapeHtml(label)}<strong>${escapeHtml(value)}</strong></span></div>`).join("")}</div>
      <table class="quote-doc-table"><thead><tr><th>Serviço / item</th><th>Detalhes</th><th>Valor</th></tr></thead>
      <tbody><tr><td><strong>${escapeHtml(quote.serviceName)}</strong><br>${escapeHtml(quote.equipment)}</td><td>${escapeHtml(quote.capacity)} · ${quote.quantity} un.<br>Fatores: equipamento ${Number(quote.equipmentFactor ?? 1).toFixed(2)} × capacidade ${Number(quote.capacityFactor ?? 1).toFixed(2)} × complexidade ${Number(quote.complexityFactor ?? 1).toFixed(2)}<br>${escapeHtml(quote.description || "Sem observações adicionais")}${costs.materialName ? `<br>Material: ${escapeHtml(costs.materialName)}` : ""}${costs.partName ? `<br>Peça: ${escapeHtml(costs.partName)}` : ""}</td><td>${money(costs.subtotal)}</td></tr></tbody></table>
      <div class="quote-doc-costs"><strong>Composição detalhada</strong><br>${rows.map(([label, value]) => `${escapeHtml(label)}: ${money(value)}`).join(" &nbsp;·&nbsp; ")}</div>
      <div class="quote-doc-total"><span>VALOR ESTIMADO</span><strong>${money(quote.total)}</strong></div>
      <p class="quote-doc-note">Orçamento sujeito à avaliação técnica e confirmação dos serviços necessários.</p>
      <div class="quote-doc-footer">${[company.companyPhone, company.companyEmail, company.companyAddress].filter(Boolean).map(escapeHtml).join(" · ") || "JR Refrigeração · Atendimento residencial e comercial"}</div>
    `;
  }

  function whatsappNumber() {
    return String(state.config.whatsapp || "").replace(/\D/g, "");
  }

  function quoteMessage(quote) {
    return `Olá! Gostaria de solicitar um orçamento com a JR REFRIGERAÇÃO.\n\nNome: ${quote.customer.name}\nTelefone: ${quote.customer.phone}\nServiço: ${quote.serviceName}\nEquipamento: ${quote.equipment} (${quote.capacity})\nDescrição: ${quote.description || "Sem informações adicionais"}\nValor estimado: ${money(quote.total)}\n\nAguardo o contato!`;
  }

  function updateWhatsAppButton() {
    const number = whatsappNumber();
    const message = encodeURIComponent("Olá! Gostaria de falar com a JR REFRIGERAÇÃO.");
    $("whatsappFloat").href = `https://wa.me/${number}?text=${message}`;
  }

  function generateQrCode() {
    const urlInput = $("qrUrl");
    const url = urlInput.value.trim();
    if (!url || !urlInput.checkValidity()) {
      showToast("Informe um endereço válido começando com http:// ou https://.", "error");
      urlInput.focus();
      return;
    }
    if (typeof window.QRCode !== "function") {
      showToast("O gerador de QR Code não carregou. Verifique sua conexão e tente novamente.", "error");
      return;
    }
    $("qrPreview").innerHTML = "";
    $("downloadQr").disabled = true;
    new window.QRCode($("qrPreview"), {
      text: url,
      width: 200,
      height: 200,
      colorDark: "#071d35",
      colorLight: "#ffffff",
      correctLevel: window.QRCode.CorrectLevel.H
    });
    window.setTimeout(() => {
      const canvas = $("qrPreview").querySelector("canvas");
      const image = $("qrPreview").querySelector("img");
      $("downloadQr").disabled = !(canvas || image);
    }, 100);
  }

  function downloadQrCode() {
    const canvas = $("qrPreview").querySelector("canvas");
    const image = $("qrPreview").querySelector("img");
    let dataUrl = "";
    if (canvas) {
      dataUrl = canvas.toDataURL("image/png");
    } else if (image && image.src) {
      dataUrl = image.src;
    }
    if (!dataUrl) {
      showToast("Gere o QR Code antes de baixar.", "error");
      return;
    }
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "qr-code-jr-refrigeracao.png";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function setupCustomerForm() {
    $("customerForm").addEventListener("submit", event => {
      event.preventDefault();
      if (!currentQuote || !event.currentTarget.reportValidity()) return;
      currentQuote.customer = {
        name: $("customerName").value.trim(),
        phone: $("customerPhone").value.trim(),
        address: $("customerAddress").value.trim()
      };
      if (!currentQuote.customer.name || !currentQuote.customer.phone || !currentQuote.customer.address) {
        showToast("Preencha nome, telefone e endereço para continuar.", "error");
        return;
      }
      state.quotes.unshift(currentQuote);
      if (!persist()) {
        state.quotes.shift();
        return;
      }
      closeDialog($("customerDialog"));
      $("printableQuote").innerHTML = quoteDocMarkup(currentQuote);
      $("sendWhatsApp").href = `https://wa.me/${whatsappNumber()}?text=${encodeURIComponent(quoteMessage(currentQuote))}`;
      openDialog($("resultDialog"));
      showToast("Orçamento gerado e salvo neste navegador.");
    });
  }

  async function hashPassword(password) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("Este navegador não disponibiliza criptografia segura neste contexto. Abra o site em HTTPS ou localhost para configurar o acesso.");
    }
    const bytes = new TextEncoder().encode(password);
    const digest = await window.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function adminIntro(title, subtitle) {
    return `<span class="section-kicker">GESTÃO JR REFRIGERAÇÃO</span><h2 class="admin-title" id="adminTitle">${title}</h2><p class="admin-subtitle">${subtitle}</p>`;
  }

  function showAdminAccess() {
    adminAuthenticated = false;
    const content = $("adminContent");
    if (!state.adminHash) {
      content.innerHTML = `${adminIntro("Configure seu acesso", "Crie uma senha para proteger o painel neste navegador.")}<form class="admin-login-card" id="adminSetupForm"><label class="field">Nova senha<input id="adminPassword" type="password" minlength="10" autocomplete="new-password" required placeholder="Use pelo menos 10 caracteres"></label><label class="field">Confirme a senha<input id="adminPasswordConfirm" type="password" minlength="10" autocomplete="new-password" required placeholder="Digite a senha novamente"></label><button class="button button-primary" type="submit">Criar acesso administrativo</button><p class="admin-security-note">A senha fica apenas neste navegador. Isso não substitui autenticação segura em um servidor e não deve ser usado para proteger dados sensíveis.</p></form>`;
      $("adminSetupForm").addEventListener("submit", async event => {
        event.preventDefault();
        const password = $("adminPassword").value;
        if (password.length < 10) {
          showToast("Escolha uma senha com pelo menos 10 caracteres.", "error");
          return;
        }
        if (password !== $("adminPasswordConfirm").value) {
          showToast("As senhas não conferem.", "error");
          return;
        }
        try {
          state.adminHash = await hashPassword(password);
          if (!persist()) {
            state.adminHash = "";
            return;
          }
          adminAuthenticated = true;
          renderAdmin();
          showToast("Acesso administrativo configurado.");
        } catch (error) {
          showToast(error.message, "error");
        }
      });
      return;
    }
    content.innerHTML = `${adminIntro("Área administrativa", "Entre para editar valores, serviços e informações da empresa.")}<form class="admin-login-card" id="adminLoginForm"><label class="field">Senha administrativa<input id="adminPassword" type="password" autocomplete="current-password" required placeholder="Sua senha"></label><button class="button button-primary" type="submit">Entrar no painel</button><p class="admin-security-note">Este painel protege apenas a interface deste navegador; os dados locais não têm proteção de servidor.</p></form>`;
    $("adminLoginForm").addEventListener("submit", async event => {
      event.preventDefault();
      try {
        const supplied = await hashPassword($("adminPassword").value);
        if (supplied !== state.adminHash) {
          showToast("Senha incorreta.", "error");
          return;
        }
        adminAuthenticated = true;
        renderAdmin();
      } catch (error) {
        showToast(error.message, "error");
      }
    });
  }

  function renderAdmin() {
    if (!adminAuthenticated) {
      showAdminAccess();
      return;
    }
    const content = $("adminContent");
    const tabNames = { pricing: "Preços", catalog: "Materiais e peças", services: "Serviços", quotes: "Orçamentos", settings: "Empresa" };
    content.innerHTML = `
      <div class="admin-bar"><div>${adminIntro("Painel administrativo", "Edite preços e acompanhe os orçamentos.")}</div><div class="admin-bar-actions"><button type="button" class="admin-small-button" id="adminLogout">Sair</button></div></div>
      <div class="admin-tabs" role="tablist">${Object.entries(tabNames).map(([id, name]) => `<button type="button" class="admin-tab${adminTab === id ? " active" : ""}" data-tab="${id}" role="tab" aria-selected="${adminTab === id}">${name}</button>`).join("")}</div>
      <div class="admin-panel" id="adminPanel"></div>`;
    content.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => {
      adminTab = button.dataset.tab;
      renderAdmin();
    }));
    $("adminLogout").addEventListener("click", () => {
      adminAuthenticated = false;
      showAdminAccess();
    });
    renderAdminPanel();
  }

  function renderPricingPanel() {
    const panel = $("adminPanel");
    panel.innerHTML = `<p class="admin-help">Os valores abaixo representam mão de obra base por equipamento. Use zero enquanto ainda não tiver definido os preços. Materiais, peças e mão de obra adicional são informados em cada orçamento; a complexidade multiplica a mão de obra.</p>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Serviço</th><th>Mão de obra base (R$ / un.)</th></tr></thead><tbody>${state.config.services.map(service => `<tr><td>${escapeHtml(service.name)}</td><td><input type="number" min="0" step="0.01" value="${Math.max(0, Number(service.labor) || 0)}" data-labor="${escapeHtml(service.id)}" aria-label="Mão de obra para ${escapeHtml(service.name)}"></td></tr>`).join("") || '<tr><td colspan="2">Cadastre ao menos um serviço na aba Serviços.</td></tr>'}</tbody></table></div>
      <div class="admin-settings-grid" style="margin-top:13px">
        <div class="admin-setting-card"><h3>Fatores por equipamento</h3><p class="admin-help">Multiplicadores sobre a mão de obra base. 1,00 mantém o valor sem alteração.</p>${equipmentTypes.map(type => `<label class="field">${escapeHtml(type)}<input type="number" min="0" step="0.01" value="${Number(state.config.equipmentFactors[type] ?? 1)}" data-equipment-factor="${escapeHtml(type)}"></label>`).join("")}</div>
        <div class="admin-setting-card"><h3>Fatores por capacidade</h3><p class="admin-help">Multiplicadores sobre a mão de obra base. 1,00 mantém o valor sem alteração.</p>${capacities.map(capacity => `<label class="field">${escapeHtml(capacity)}<input type="number" min="0" step="0.01" value="${Number(state.config.capacityFactors[capacity] ?? 1)}" data-capacity-factor="${escapeHtml(capacity)}"></label>`).join("")}</div>
      </div>
      <div class="admin-settings-grid" style="margin-top:13px"><div class="admin-setting-card"><h3>Fatores por complexidade</h3><p class="admin-help">Defina como a complexidade ajusta a mão de obra. 1,00 mantém o valor sem alteração.</p>${complexities.map(complexity => `<label class="field">${escapeHtml(complexity)}<input type="number" min="0" step="0.01" value="${Number(state.config.complexityFactors[complexity] ?? 1)}" data-complexity-factor="${escapeHtml(complexity)}"></label>`).join("")}</div></div>
      <div class="admin-settings-grid" style="margin-top:13px"><div class="admin-setting-card"><h3>Regras de cálculo</h3><label class="field">Margem sobre o custo (%)<input type="number" min="0" max="1000" step="0.1" id="adminMargin" value="${Math.max(0, Number(state.config.marginPercent) || 0)}"></label><label class="field">Deslocamento (R$ por km)<input type="number" min="0" step="0.01" id="adminPerKm" value="${Math.max(0, Number(state.config.perKm) || 0)}"></label></div><div class="admin-setting-card"><h3>Como o cálculo funciona</h3><p class="admin-help">Custo = mão de obra + materiais + peças + deslocamento + outros custos. Preço estimado = custo + margem configurada. Equipamento, capacidade e complexidade ajustam a mão de obra; a quantidade multiplica custos por unidade.</p><p class="admin-help">Os valores são estimativas e devem ser confirmados pela empresa após avaliação técnica.</p></div></div>
      <div class="admin-save-row"><button type="button" class="button button-primary" id="savePricing">Salvar tabela de preços</button></div>`;
    $("savePricing").addEventListener("click", () => {
      const margin = Number($("adminMargin").value);
      const perKm = Number($("adminPerKm").value);
      if (!Number.isFinite(margin) || margin < 0 || margin > 1000 || !Number.isFinite(perKm) || perKm < 0) {
        showToast("Informe margem entre 0 e 1000% e deslocamento igual ou maior que zero.", "error");
        return;
      }
      const laborValues = Array.from(panel.querySelectorAll("[data-labor]"));
      const factorValues = Array.from(panel.querySelectorAll("[data-equipment-factor], [data-capacity-factor], [data-complexity-factor]"));
      if (laborValues.concat(factorValues).some(input => !Number.isFinite(Number(input.value)) || Number(input.value) < 0)) {
        showToast("Os valores de mão de obra e os fatores devem ser números iguais ou maiores que zero.", "error");
        return;
      }
      const previous = {
        services: state.config.services.map(service => service.labor),
        equipmentFactors: { ...state.config.equipmentFactors },
        capacityFactors: { ...state.config.capacityFactors },
        complexityFactors: { ...state.config.complexityFactors },
        marginPercent: state.config.marginPercent,
        perKm: state.config.perKm,
        pricingConfigured: state.config.pricingConfigured
      };
      state.config.services.forEach(service => {
        const field = panel.querySelector(`[data-labor="${CSS.escape(service.id)}"]`);
        if (field) service.labor = Number(field.value);
      });
      panel.querySelectorAll("[data-equipment-factor]").forEach(input => {
        state.config.equipmentFactors[input.dataset.equipmentFactor] = Number(input.value);
      });
      panel.querySelectorAll("[data-capacity-factor]").forEach(input => {
        state.config.capacityFactors[input.dataset.capacityFactor] = Number(input.value);
      });
      panel.querySelectorAll("[data-complexity-factor]").forEach(input => {
        state.config.complexityFactors[input.dataset.complexityFactor] = Number(input.value);
      });
      state.config.marginPercent = margin;
      state.config.perKm = perKm;
      state.config.pricingConfigured = true;
      if (persist()) {
        updateEstimate();
        showToast("Tabela de preços atualizada.");
      } else {
        state.config.services.forEach((service, index) => { service.labor = previous.services[index]; });
        state.config.equipmentFactors = previous.equipmentFactors;
        state.config.capacityFactors = previous.capacityFactors;
        state.config.complexityFactors = previous.complexityFactors;
        state.config.marginPercent = previous.marginPercent;
        state.config.perKm = previous.perKm;
        state.config.pricingConfigured = previous.pricingConfigured;
      }
    });
  }

  function renderCatalogPanel() {
    const panel = $("adminPanel");
    panel.innerHTML = `<p class="admin-help">Cadastre materiais e peças com seus valores unitários. Eles ficarão disponíveis na calculadora; o preço continua totalmente editável por você.</p>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Tipo</th><th>Nome</th><th>Valor unitário (R$)</th><th>Ações</th></tr></thead><tbody>${state.config.catalogItems.map(item => `<tr><td><select class="status-select" data-item-kind="${escapeHtml(item.id)}"><option${item.kind === "Material" ? " selected" : ""}>Material</option><option${item.kind === "Peça" ? " selected" : ""}>Peça</option></select></td><td><input class="wide-input" type="text" maxlength="70" value="${escapeHtml(item.name)}" data-item-name="${escapeHtml(item.id)}" aria-label="Nome do item"></td><td><input type="number" min="0" step="0.01" value="${Math.max(0, Number(item.price) || 0)}" data-item-price="${escapeHtml(item.id)}" aria-label="Valor unitário"></td><td><button type="button" data-save-item="${escapeHtml(item.id)}">Salvar</button> <button type="button" data-delete-item="${escapeHtml(item.id)}">Excluir</button></td></tr>`).join("") || '<tr><td colspan="4">Nenhum item cadastrado.</td></tr>'}</tbody></table></div>
      <form class="admin-inline-form" id="addCatalogItem"><label class="field">Tipo<select id="newItemKind"><option>Material</option><option>Peça</option></select></label><label class="field">Nome<input id="newItemName" maxlength="70" required placeholder="Ex.: Tubulação de cobre"></label><label class="field">Valor unitário (R$)<input id="newItemPrice" type="number" min="0" step="0.01" required value="0"></label><button type="submit" class="button button-primary">Adicionar</button></form>`;
    panel.querySelectorAll("[data-save-item]").forEach(button => button.addEventListener("click", () => {
      const item = state.config.catalogItems.find(entry => entry.id === button.dataset.saveItem);
      if (!item) return;
      const name = panel.querySelector(`[data-item-name="${CSS.escape(item.id)}"]`).value.trim();
      const price = Number(panel.querySelector(`[data-item-price="${CSS.escape(item.id)}"]`).value);
      const kind = panel.querySelector(`[data-item-kind="${CSS.escape(item.id)}"]`).value;
      if (!name || !Number.isFinite(price) || price < 0) {
        showToast("Informe um nome e um valor válido, igual ou maior que zero.", "error");
        return;
      }
      const previous = { name: item.name, price: item.price, kind: item.kind };
      item.name = name;
      item.price = price;
      item.kind = kind;
      if (persist()) {
        renderCatalogOptions();
        renderAdmin();
        showToast("Item atualizado.");
      } else {
        Object.assign(item, previous);
      }
    }));
    panel.querySelectorAll("[data-delete-item]").forEach(button => button.addEventListener("click", () => {
      const index = state.config.catalogItems.findIndex(item => item.id === button.dataset.deleteItem);
      if (index < 0) return;
      const [removed] = state.config.catalogItems.splice(index, 1);
      if (persist()) {
        renderCatalogOptions();
        renderAdmin();
        showToast("Item excluído do catálogo.");
      } else {
        state.config.catalogItems.splice(index, 0, removed);
      }
    }));
    $("addCatalogItem").addEventListener("submit", event => {
      event.preventDefault();
      const name = $("newItemName").value.trim();
      const price = Number($("newItemPrice").value);
      if (!name || !Number.isFinite(price) || price < 0) {
        showToast("Informe nome e valor unitário válido.", "error");
        return;
      }
      state.config.catalogItems.push({
        id: "item-" + Date.now().toString(36),
        kind: $("newItemKind").value,
        name,
        price
      });
      if (persist()) {
        renderCatalogOptions();
        renderAdmin();
        showToast("Item cadastrado e disponível na calculadora.");
      } else {
        state.config.catalogItems.pop();
      }
    });
  }

  function renderServicesPanel() {
    const panel = $("adminPanel");
    panel.innerHTML = `<p class="admin-help">Cadastre e remova serviços. A mão de obra base é ajustada na aba Preços.</p>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Nome</th><th>Descrição</th><th>Ações</th></tr></thead><tbody>${state.config.services.map(service => `<tr><td><input class="wide-input" type="text" maxlength="70" value="${escapeHtml(service.name)}" data-service-name="${escapeHtml(service.id)}" aria-label="Nome do serviço"></td><td><input class="wide-input" type="text" maxlength="150" value="${escapeHtml(service.description)}" data-service-description="${escapeHtml(service.id)}" aria-label="Descrição do serviço"></td><td><button type="button" data-save-service="${escapeHtml(service.id)}">Salvar</button> <button type="button" data-delete-service="${escapeHtml(service.id)}">Excluir</button></td></tr>`).join("") || '<tr><td colspan="3">Nenhum serviço cadastrado.</td></tr>'}</tbody></table></div>
      <form class="admin-inline-form" id="addServiceForm"><label class="field">Nome do serviço<input id="newServiceName" required maxlength="70" placeholder="Ex.: Instalação de freezer"></label><label class="field">Descrição<input id="newServiceDescription" required maxlength="150" placeholder="Descrição curta"></label><button type="submit" class="button button-primary">Adicionar</button></form>`;
    panel.querySelectorAll("[data-save-service]").forEach(button => button.addEventListener("click", () => {
      const service = state.config.services.find(item => item.id === button.dataset.saveService);
      if (!service) return;
      const name = panel.querySelector(`[data-service-name="${CSS.escape(service.id)}"]`).value.trim();
      const description = panel.querySelector(`[data-service-description="${CSS.escape(service.id)}"]`).value.trim();
      if (!name || !description) {
        showToast("Nome e descrição do serviço são obrigatórios.", "error");
        return;
      }
      const previous = { name: service.name, description: service.description };
      service.name = name;
      service.description = description;
      if (persist()) {
        renderServices();
        renderAdmin();
        showToast("Serviço atualizado.");
      } else {
        service.name = previous.name;
        service.description = previous.description;
      }
    }));
    panel.querySelectorAll("[data-delete-service]").forEach(button => button.addEventListener("click", () => {
      const service = state.config.services.find(item => item.id === button.dataset.deleteService);
      if (!service || !window.confirm(`Excluir o serviço “${service.name}”?`)) return;
      const previousServices = state.config.services;
      state.config.services = state.config.services.filter(item => item.id !== service.id);
      if (persist()) {
        renderServices();
        renderAdmin();
        showToast("Serviço excluído.");
      } else {
        state.config.services = previousServices;
      }
    }));
    $("addServiceForm").addEventListener("submit", event => {
      event.preventDefault();
      const name = $("newServiceName").value.trim();
      const description = $("newServiceDescription").value.trim();
      if (!name || !description) {
        showToast("Preencha o nome e a descrição do serviço.", "error");
        return;
      }
      const id = "servico-" + Date.now().toString(36);
      state.config.services.push({ id, name, description, icon: "tools", labor: 0 });
      if (persist()) {
        renderServices();
        renderAdmin();
        showToast("Serviço cadastrado. Defina o custo de mão de obra na aba Preços.");
      } else {
        state.config.services.pop();
      }
    });
  }

  function renderQuotesPanel() {
    const panel = $("adminPanel");
    if (!state.quotes.length) {
      panel.innerHTML = '<div class="empty-state">Nenhum orçamento foi gerado neste navegador ainda.</div>';
      return;
    }
    panel.innerHTML = `<p class="admin-help">Orçamentos e clientes registrados neste navegador. Use o status para acompanhar cada solicitação.</p>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Data</th><th>Cliente / contato / endereço</th><th>Serviço / equipamento</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>${state.quotes.map(quote => `<tr><td>${escapeHtml(new Date(quote.createdAt).toLocaleDateString("pt-BR"))}</td><td>${escapeHtml(quote.customer.name)}<br>${escapeHtml(quote.customer.phone)}<br>${escapeHtml(quote.customer.address)}</td><td>${escapeHtml(quote.serviceName)}<br>${escapeHtml(quote.equipment)} · ${escapeHtml(quote.capacity)}</td><td>${money(quote.total)}</td><td><select class="status-select" data-status="${escapeHtml(quote.id)}"><option${quote.status === "Pendente" ? " selected" : ""}>Pendente</option><option${quote.status === "Aprovado" ? " selected" : ""}>Aprovado</option><option${quote.status === "Recusado" ? " selected" : ""}>Recusado</option></select></td><td><button type="button" data-view-quote="${escapeHtml(quote.id)}">Ver</button> <button type="button" data-delete-quote="${escapeHtml(quote.id)}">Excluir</button></td></tr>`).join("")}</tbody></table></div>`;
    panel.querySelectorAll("[data-view-quote]").forEach(button => button.addEventListener("click", () => {
      const quote = state.quotes.find(item => item.id === button.dataset.viewQuote);
      if (!quote) return;
      $("printableQuote").innerHTML = quoteDocMarkup(quote);
      $("sendWhatsApp").href = `https://wa.me/${whatsappNumber()}?text=${encodeURIComponent(quoteMessage(quote))}`;
      openDialog($("resultDialog"));
    }));
    panel.querySelectorAll("[data-status]").forEach(select => select.addEventListener("change", () => {
      const quote = state.quotes.find(item => item.id === select.dataset.status);
      if (!quote) return;
      const previous = quote.status;
      quote.status = select.value;
      if (!persist()) quote.status = previous;
      else showToast("Status do orçamento atualizado.");
    }));
    panel.querySelectorAll("[data-delete-quote]").forEach(button => button.addEventListener("click", () => {
      const index = state.quotes.findIndex(item => item.id === button.dataset.deleteQuote);
      if (index < 0 || !window.confirm("Excluir este orçamento e os dados de contato associados?")) return;
      const [removed] = state.quotes.splice(index, 1);
      if (persist()) {
        renderAdminPanel();
        showToast("Orçamento excluído.");
      } else {
        state.quotes.splice(index, 0, removed);
      }
    }));
  }

  function renderSettingsPanel() {
    const config = state.config;
    $("adminPanel").innerHTML = `<p class="admin-help">Atualize os dados exibidos nos orçamentos e o número de WhatsApp usado pelos botões do site. Informe o número com código do país e DDD, somente números (ex.: 55 + DDD + telefone).</p>
      <div class="admin-settings-grid">
        <div class="admin-setting-card"><h3>Identificação</h3><label class="field">Nome da empresa<input id="companyName" maxlength="70" value="${escapeHtml(config.companyName)}"></label><label class="field">Telefone de contato<input id="companyPhone" maxlength="30" value="${escapeHtml(config.companyPhone)}"></label><label class="field">E-mail<input id="companyEmail" type="email" maxlength="100" value="${escapeHtml(config.companyEmail)}"></label><label class="field">Endereço<input id="companyAddress" maxlength="150" value="${escapeHtml(config.companyAddress)}"></label></div>
        <div class="admin-setting-card"><h3>WhatsApp</h3><label class="field">Número para WhatsApp<input id="companyWhatsApp" inputmode="numeric" maxlength="20" value="${escapeHtml(config.whatsapp)}" placeholder="5511999999999"></label><p class="admin-help">O número será aplicado ao botão flutuante, aos links de orçamento e às mensagens enviadas ao cliente.</p></div>
      </div><div class="admin-save-row"><button type="button" class="button button-primary" id="saveCompany">Salvar informações</button></div>`;
    $("saveCompany").addEventListener("click", () => {
      const email = $("companyEmail").value.trim();
      const whatsapp = $("companyWhatsApp").value.trim();
      if (email && !$("companyEmail").checkValidity()) {
        showToast("Informe um e-mail válido.", "error");
        return;
      }
      if (whatsapp && !/^[+\d\s()-]{8,20}$/.test(whatsapp)) {
        showToast("Informe um telefone de WhatsApp válido.", "error");
        return;
      }
      const previous = { ...config };
      config.companyName = $("companyName").value.trim() || "JR REFRIGERAÇÃO";
      config.companyPhone = $("companyPhone").value.trim();
      config.companyEmail = email;
      config.companyAddress = $("companyAddress").value.trim();
      config.whatsapp = whatsapp;
      if (persist()) {
        updateWhatsAppButton();
        showToast("Informações da empresa atualizadas.");
      } else {
        Object.assign(config, previous);
      }
    });
  }

  function renderAdminPanel() {
    if (adminTab === "pricing") renderPricingPanel();
    else if (adminTab === "catalog") renderCatalogPanel();
    else if (adminTab === "services") renderServicesPanel();
    else if (adminTab === "quotes") renderQuotesPanel();
    else renderSettingsPanel();
  }

  function setupEvents() {
    $("quoteForm").addEventListener("input", updateEstimate);
    $("quoteForm").addEventListener("change", updateEstimate);
    $("quoteForm").addEventListener("submit", event => {
      event.preventDefault();
      if (!event.currentTarget.reportValidity()) return;
      openCustomerForm();
    });
    $("customerPhone").addEventListener("input", event => {
      const digits = event.target.value.replace(/\D/g, "").slice(0, 11);
      if (digits.length >= 11) event.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
      else if (digits.length >= 7) event.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
      else if (digits.length >= 3) event.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      else event.target.value = digits;
    });
    $("servicesGrid").addEventListener("click", event => {
      const button = event.target.closest("[data-service]");
      if (!button) return;
      $("serviceType").value = button.dataset.service;
      updateEstimate();
      $("calculadora").scrollIntoView({ behavior: "smooth" });
    });
    $("adminOpen").addEventListener("click", () => {
      showAdminAccess();
      openDialog($("adminDialog"));
    });
    $("qrOpen").addEventListener("click", () => {
      const currentUrl = window.location.href.split("#")[0];
      if (!$("qrUrl").value) $("qrUrl").value = currentUrl;
      openDialog($("qrDialog"));
      if (typeof window.QRCode === "function" && $("qrPreview").children.length === 0) generateQrCode();
    });
    $("generateQr").addEventListener("click", generateQrCode);
    $("downloadQr").addEventListener("click", downloadQrCode);
    $("qrUrl").addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        generateQrCode();
      }
    });
    document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => closeDialog($(button.dataset.close))));
    document.querySelectorAll("dialog").forEach(dialog => {
      dialog.addEventListener("click", event => {
        if (event.target === dialog) closeDialog(dialog);
      });
      dialog.addEventListener("close", () => {
        if (!document.querySelector("dialog[open]")) document.body.classList.remove("dialog-open");
      });
    });
    $("printQuote").addEventListener("click", () => window.print());
    $("menuToggle").addEventListener("click", () => {
      const expanded = $("menuToggle").getAttribute("aria-expanded") === "true";
      $("menuToggle").setAttribute("aria-expanded", String(!expanded));
      $("mainNav").classList.toggle("open", !expanded);
    });
    $("mainNav").addEventListener("click", event => {
      if (event.target.closest("a")) {
        $("mainNav").classList.remove("open");
        $("menuToggle").setAttribute("aria-expanded", "false");
      }
    });
  }

  loadState();
  renderServices();
  updateWhatsAppButton();
  setupEvents();
  setupCustomerForm();
  $("currentYear").textContent = String(new Date().getFullYear());
})();