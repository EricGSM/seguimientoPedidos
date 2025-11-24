(function (global) {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function createToast(message, type = 'success') {
    const container = $('#toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast align-items-center border-0 ${type === 'success' ? 'toast-success' : 'toast-error'}`;
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');
    toast.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">${message}</div>
        <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;
    container.appendChild(toast);
    const bsToast = new bootstrap.Toast(toast, { delay: 2500 });
    bsToast.show();
    toast.addEventListener('hidden.bs.toast', () => toast.remove());
  }

  function mapPrioridadBadge(prioridad) {
    if (!prioridad) return '';
    const key = prioridad.toString().trim().toLowerCase();
    const map = {
      alta: 'danger', alto: 'danger',
      media: 'warning', medio: 'warning',
      baja: 'success', bajo: 'success'
    };
    const label = {
      alta: 'Alta', alto: 'Alto',
      media: 'Media', medio: 'Medio',
      baja: 'Baja', bajo: 'Bajo'
    };
    const cls = map[key] || 'secondary';
    const txt = label[key] || prioridad;
    return `<span class="badge text-bg-${cls}">${txt}</span>`;
  }

  function renderPendientesTabla(pendientes, options = {}) {
    const { page = 1, pageSize = 15 } = options;
    const tbody = $('#tablaPendientes tbody');
    tbody.innerHTML = '';
    
    // Calcular índices para paginación
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    const paginatedPendientes = pendientes.slice(startIndex, endIndex);
    
    paginatedPendientes.forEach(p => {
      const tr = document.createElement('tr');
      const rawEstado = (p.estado ?? '').toString().trim();
      const estadoCode = (() => {
        const up = rawEstado.toUpperCase();
        if (up === 'PE' || up.startsWith('PEN')) return 'PE';
        if (up === 'PR' || up.startsWith('PRO')) return 'PR';
        if (up === 'AT' || up.startsWith('AT')) return 'AT';
        return up || '';
      })();
      const estadoIcon = estadoCode === 'PE' ? '<i class="bi bi-play-fill"></i>'
                        : estadoCode === 'PR' ? '<i class="bi bi-check2-circle"></i>'
                        : '<i class="bi bi-check2-circle"></i>';
      tr.innerHTML = `
        <td>${p.id ?? ''}</td>
        <td>${p.tarea ?? ''}</td>
        <td>${p.fecha ?? ''}</td>
        <td>${p.sucursal ?? ''}</td>
        <td>${mapPrioridadBadge(p.prioridad)}</td>
        <td>${rawEstado}</td>
        <td>${p.dias ?? ''}</td>
        <td>
          <button class="btn btn-link p-0" data-action="view-pedidos" data-id="${p.id}"
                  data-bs-toggle="tooltip" data-bs-placement="top" title="Ver pedidos de esta tarea">
            <span class="badge rounded-pill text-bg-info">${(p.cantpedidos ?? 0)}</span>
          </button>
        </td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary me-2" data-action="edit" data-id="${p.id}">
            <i class="bi bi-pencil"></i>
          </button>
          <button class="btn btn-sm btn-outline-danger me-2" data-action="delete" data-id="${p.id}">
            <i class="bi bi-trash"></i>
          </button>
          <button class="btn btn-sm btn-outline-success" data-action="state" data-id="${p.id}" data-estado="${estadoCode}" title="Cambiar estado">
            ${estadoIcon}
          </button>
        </td>`;
      tbody.appendChild(tr);
    });
    
    // Renderizar paginación
    renderPaginacion(pendientes.length, page, pageSize);
    
    // Actualizar información de paginación
    const total = pendientes.length;
    const desde = total > 0 ? startIndex + 1 : 0;
    const hasta = Math.min(endIndex, total);
    const infoEl = $('#infoPaginacion');
    if (infoEl) {
      infoEl.textContent = `Mostrando ${desde} - ${hasta} de ${total} registros`;
    }
  }

  function renderPaginacion(totalItems, currentPage, pageSize) {
    const paginacionEl = $('#paginacion');
    if (!paginacionEl) return;
    
    const totalPages = Math.ceil(totalItems / pageSize);
    paginacionEl.innerHTML = '';
    
    // Solo mostrar paginación si hay más de una página
    if (totalPages <= 1) {
      return;
    }
    
    // Botón Anterior
    const liPrev = document.createElement('li');
    liPrev.className = `page-item ${currentPage === 1 ? 'disabled' : ''}`;
    liPrev.innerHTML = `<a class="page-link" href="#" data-page="${currentPage - 1}">Anterior</a>`;
    paginacionEl.appendChild(liPrev);
    
    // Botones de página
    const maxVisible = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    let endPage = Math.min(totalPages, startPage + maxVisible - 1);
    
    if (endPage - startPage < maxVisible - 1) {
      startPage = Math.max(1, endPage - maxVisible + 1);
    }
    
    if (startPage > 1) {
      const liFirst = document.createElement('li');
      liFirst.className = 'page-item';
      liFirst.innerHTML = `<a class="page-link" href="#" data-page="1">1</a>`;
      paginacionEl.appendChild(liFirst);
      
      if (startPage > 2) {
        const liEllipsis = document.createElement('li');
        liEllipsis.className = 'page-item disabled';
        liEllipsis.innerHTML = `<span class="page-link">...</span>`;
        paginacionEl.appendChild(liEllipsis);
      }
    }
    
    for (let i = startPage; i <= endPage; i++) {
      const li = document.createElement('li');
      li.className = `page-item ${i === currentPage ? 'active' : ''}`;
      li.innerHTML = `<a class="page-link" href="#" data-page="${i}">${i}</a>`;
      paginacionEl.appendChild(li);
    }
    
    if (endPage < totalPages) {
      if (endPage < totalPages - 1) {
        const liEllipsis = document.createElement('li');
        liEllipsis.className = 'page-item disabled';
        liEllipsis.innerHTML = `<span class="page-link">...</span>`;
        paginacionEl.appendChild(liEllipsis);
      }
      
      const liLast = document.createElement('li');
      liLast.className = 'page-item';
      liLast.innerHTML = `<a class="page-link" href="#" data-page="${totalPages}">${totalPages}</a>`;
      paginacionEl.appendChild(liLast);
    }
    
    // Botón Siguiente
    const liNext = document.createElement('li');
    liNext.className = `page-item ${currentPage === totalPages ? 'disabled' : ''}`;
    liNext.innerHTML = `<a class="page-link" href="#" data-page="${currentPage + 1}">Siguiente</a>`;
    paginacionEl.appendChild(liNext);
  }

  function populateSelect(selectEl, items, opts = {}) {
    const { valueKey = 'id', labelKey = 'nombre', placeholder = 'Selecciona...' } = opts;
    selectEl.innerHTML = '';
    const ph = document.createElement('option');
    ph.value = '';
    ph.textContent = placeholder;
    ph.disabled = true;
    ph.selected = true;
    selectEl.appendChild(ph);

    items.forEach(it => {
      const op = document.createElement('option');
      op.value = it[valueKey];
      op.textContent = it[labelKey];
      selectEl.appendChild(op);
    });
  }

  function clearForm(formEl) {
    formEl.reset();
    const hiddenId = $('#pendienteId');
    if (hiddenId) hiddenId.value = '';
  }

  function renderPedidosTemp(pedidos, tableEl) {
    const tbody = $('tbody', tableEl);
    tbody.innerHTML = '';
    pedidos.forEach((pd, idx) => {
      const tr = document.createElement('tr');
      const tipoLabel = pd.tipo === 'c' ? 'Compra' : (pd.tipo === 's' ? 'Servicio' : (pd.tipo || ''));
      tr.innerHTML = `
        <td>${pd.empresaNombre}</td>
        <td>${tipoLabel}</td>
        <td>${pd.serie ?? ''}</td>
        <td>${pd.numero}</td>
        <td class="text-end">
          <button type="button" class="btn btn-sm btn-outline-danger" data-action="remove-pedido" data-index="${idx}"
                  data-empresa="${pd.empresaId ?? ''}" data-tipo="${pd.tipo ?? ''}" data-serie="${pd.serie ?? ''}" data-numero="${pd.numero ?? ''}" data-idpedido="${pd.idpedido ?? ''}">
            <i class="bi bi-trash"></i>
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Exponer helpers de UI
  global.UI = {
    $, $$,
    createToast,
    renderPendientesTabla,
    populateSelect,
    clearForm,
    renderPedidosTemp,
    setLoading(loading) {
      const loader = $('#appLoader');
      if (!loader) return;
      if (loading) {
        loader.classList.remove('d-none');
      } else {
        loader.classList.add('d-none');
      }
      // Deshabilitar/habilitar botones visibles
      $$("button").forEach(btn => { btn.disabled = !!loading; });
    },
    initTooltips() {
      if (!window.bootstrap) return;
      const triggers = document.querySelectorAll('[data-bs-toggle="tooltip"]');
      triggers.forEach(el => {
        // Evitar duplicados: si ya tiene instancia, saltar
        if (bootstrap.Tooltip.getInstance(el)) return;
        new bootstrap.Tooltip(el);
      });
    }
  };
})(window);
