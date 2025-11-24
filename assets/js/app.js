// Entrada principal de la app
(function () {
  const {
    $,
    $$,
    createToast,
    renderPendientesTabla,
    populateSelect,
    clearForm,
    renderPedidosTemp,
    setLoading,
    initTooltips,
  } = UI;
  const {
    fetchPendientes,
    savePendiente,
    fetchSucursales,
    fetchEmpresas,
    fetchPendienteDetalle,
    deletePendiente,
    insertarTarea,
    guardarPedidos,
    insertPedido,
    eliminarPedidoById,
  } = AppApi;

  let pedidosTemp = [];
  let allPendientes = []; // Almacenar todos los pendientes sin filtrar
  let currentPage = 1;
  const pageSize = 15;

  // Función para normalizar estado
  function normalizeEstado(estado) {
    if (!estado) return '';
    const up = estado.toString().trim().toUpperCase();
    if (up === 'PE' || up.startsWith('PEN')) return 'PE';
    if (up === 'PR' || up.startsWith('PRO')) return 'PR';
    if (up === 'AT' || up.startsWith('AT')) return 'AT';
    return up;
  }

  // Función para obtener pendientes filtrados (sin renderizar)
  function getFilteredPendientes() {
    const filtroTarea = ($('#filtroTarea')?.value || '').toLowerCase().trim();
    const filtroSucursal = $('#filtroSucursal')?.value || '';
    const filtroEstado = $('#filtroEstado')?.value || '';

    return allPendientes.filter(p => {
      // Filtro por tarea
      if (filtroTarea) {
        const tarea = (p.tarea || '').toLowerCase();
        if (!tarea.includes(filtroTarea)) return false;
      }

      // Filtro por sucursal
      if (filtroSucursal) {
        const sucursal = p.sucursal || '';
        if (sucursal !== filtroSucursal) return false;
      }

      // Filtro por estado
      if (filtroEstado) {
        const estadoNormalizado = normalizeEstado(p.estado);
        if (estadoNormalizado !== filtroEstado) return false;
      }

      return true;
    });
  }

  // Función para renderizar pendientes con filtros y paginación
  function renderFilteredPendientes(resetPage = false) {
    if (resetPage) {
      currentPage = 1;
    }
    
    const filtered = getFilteredPendientes();
    
    // Ajustar página actual si es mayor al total de páginas
    const totalPages = Math.ceil(filtered.length / pageSize);
    if (currentPage > totalPages && totalPages > 0) {
      currentPage = totalPages;
    }
    
    renderPendientesTabla(filtered, { page: currentPage, pageSize });
    initTooltips();
  }

  // Función para filtrar pendientes (cuando cambian los filtros)
  function filterPendientes() {
    renderFilteredPendientes(true); // Resetear a página 1 cuando cambian los filtros
  }

  // Cargar listado inicial
  async function loadPendientes() {
    const data = await fetchPendientes();
    allPendientes = data;
    renderFilteredPendientes(true); // Aplicar filtros (si hay) y renderizar desde página 1
  }

  // Abrir modal grande con los pedidos de una tarea
  async function openModalPedidosTarea(idTarea) {
    const modalEl = $("#modalPedidosTarea");
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    // Actualizar título y mostrar modal inmediatamente
    const title = $("#modalPedidosTareaTitulo");
    if (title) title.textContent = `Pedidos de la tarea ${idTarea}`;
    modal.show();
    // Limpiar cabecera y detalle
    $("#cabSerie").textContent = "-";
    $("#cabNumero").textContent = "-";
    $("#cabGlosa").textContent = "-";
    $("#cabFecha").textContent = "-";
    $("#cabEstado").textContent = "-";
    $("#cabArea").textContent = "-";
    $("tbody", $("#tablaDetallePedido")).innerHTML = "";

    // Cargar pedidos relacionados (luego de abrir modal)
    try {
      setLoading(true);
      const pedidos = (await AppApi.fetchPedidosDeTarea(idTarea)).filter(
        (p) => (p.tipo || "").toLowerCase() === "c"
      );
      const empresas = await fetchEmpresas();
      const tbody = $("tbody", $("#tablaPedidosTarea"));
      tbody.innerHTML = "";
      pedidos.forEach((p, idx) => {
        const tr = document.createElement("tr");
        const tipoLabel =
          p.tipo === "c"
            ? "Compra"
            : p.tipo === "s"
            ? "Servicio"
            : p.tipo || "";
        const empresaNombre =
          empresas.find((e) => e.id === p.empresaId)?.nombre || p.empresaId;
        tr.innerHTML = `
          <td>${empresaNombre}</td>
          <td>${tipoLabel}</td>
          <td>${p.serie ?? ""}</td>
          <td>${p.numero ?? ""}</td>
        `;
        tr.dataset.empresa = p.empresaId || "";
        tr.dataset.serie = p.serie || "";
        tr.dataset.numero = p.numero || "";
        tr.dataset.tipo = (p.tipo || "").toLowerCase();
        tbody.appendChild(tr);
      });

      // Click en fila de la tabla superior de pedidos (modal grande)
      $("#tablaPedidosTarea").addEventListener("click", async (ev) => {
        const tr = ev.target.closest("tr");
        if (!tr) return;
        if ((tr.dataset.tipo || "") !== "c") {
          createToast(
            "Solo se puede consultar seguimiento para pedidos de tipo Compra (c).",
            "error"
          );
          return;
        }
        // resaltar selección
        Array.from($("#tablaPedidosTarea tbody").children).forEach((r) =>
          r.classList.remove("table-active")
        );
        tr.classList.add("table-active");
        const empresa = tr.dataset.empresa;
        const serie = tr.dataset.serie;
        const numero = tr.dataset.numero;
        await loadPedidoCabeceraDetalle({ empresa, serie, numero });
      });

      // Click en fila del detalle: resaltar selección
      $("#tablaDetallePedido").addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr");
        if (!tr) return;
        const tbody = $("#tablaDetallePedido").querySelector("tbody");
        Array.from(tbody.children).forEach((r) =>
          r.classList.remove("table-active")
        );
        tr.classList.add("table-active");
      });
      // Guardar id tarea en dataset del modal para usos futuros
      modalEl.dataset.idtarea = idTarea;
    } catch (e) {
      createToast(
        `No se pudieron cargar los pedidos: ${e?.message || ""}`,
        "error"
      );
      console.error("fetchPedidosDeTarea error", e);
    } finally {
      setLoading(false);
    }
  }

  // Cargar cabecera y detalle del pedido seleccionado en el modal
  async function loadPedidoCabeceraDetalle({ empresa, serie, numero }) {
    try {
      setLoading(true);
      const info = await AppApi.fetchPedidoInfo({ empresa, serie, numero });
      const cab = info.cabecera || {};
      $("#cabSerie").textContent = cab.serie ?? "-";
      $("#cabNumero").textContent = cab.numero ?? "-";
      $("#cabGlosa").textContent = cab.glosa ?? "-";
      $("#cabFecha").textContent = cab.fecha ?? "-";
      $("#cabEstado").textContent = cab.estado ?? "-";
      $("#cabArea").textContent = cab.area ?? "-";

      const tbody = $("tbody", $("#tablaDetallePedido"));
      tbody.innerHTML = "";
      (info.detalle || []).forEach((row) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${row.item ?? ""}</td>
          <td>${row.idproducto ?? ""}</td>
          <td>${row.descripcion ?? ""}</td>
          <td>${row.cantidad ?? ""}</td>
          <td>${row.idmedida ?? ""}</td>
          <td>${row.destatus ?? ""}</td>
          <td>${row.cotizacion ?? ""}</td>
          <td>${row.itemcotiza ?? ""}</td>
          <td>${row.cantidadcotiza ?? ""}</td>
          <td>${row.fechacotiza ?? ""}</td>
          <td>${row.ordencompra ?? ""}</td>
          <td>${row.idestado ?? ""}</td>
          <td>${row.itemcompra ?? ""}</td>
          <td>${row.cantidadcompra ?? ""}</td>
          <td>${row.fechacompra ?? ""}</td>
          <td>${row.guiarecepcion ?? ""}</td>
          <td>${row.itemrecepcion ?? ""}</td>
          <td>${row.cantidadrecepcion ?? ""}</td>
          <td>${row.fecharecepcion ?? ""}</td>
        `;
        tbody.appendChild(tr);
      });
    } catch (e) {
      createToast(
        `No se pudo cargar la información del pedido: ${e?.message || ""}`,
        "error"
      );
      console.error("fetchPedidoInfo error", e);
    } finally {
      setLoading(false);
    }
  }

  // Abrir modal de pendiente (nuevo o edición)
  async function openModalPendiente(pendiente) {
    const modalEl = $("#modalPendiente");
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

    // Limpiar y setear título
    clearForm($("#formPendiente"));
    pedidosTemp = [];
    renderPedidosTemp(pedidosTemp, $("#tablaPedidosTemp"));

    $("#modalPendienteTitulo").textContent = pendiente?.id
      ? `Editar pendiente ${pendiente.id}`
      : "Nuevo pendiente";

    // Cargar sucursales
    const sucursales = await fetchSucursales();
    populateSelect($("#sucursal"), sucursales, {
      placeholder: "Selecciona una sucursal",
    });

    // Pre-cargar datos si es edición
    if (pendiente) {
      $("#pendienteId").value = pendiente.id;
      $("#descripcion").value = pendiente.descripcion || "";
      $("#fecha").value = pendiente.fecha || "";
      $("#sucursal").value = pendiente.sucursalId || "";
      // Mapear prioridad 'alta/media/baja' -> '3/2/1' si aplica
      (function setPrioridadSelect(val) {
        if (!val) return;
        const v = val.toString().toLowerCase();
        let mapped = val;
        if (v === "alta") mapped = "3";
        else if (v === "media") mapped = "2";
        else if (v === "baja") mapped = "1";
        $("#prioridad").value = mapped;
      })(pendiente.prioridad || "");
      pedidosTemp = Array.isArray(pendiente.pedidos)
        ? [...pendiente.pedidos]
        : [];
      renderPedidosTemp(pedidosTemp, $("#tablaPedidosTemp"));
    }

    modal.show();
  }

  // Abrir modal pequeño para agregar pedido temporal a la lista
  async function openModalPedido() {
    const empresas = await fetchEmpresas();
    populateSelect($("#empresa"), empresas, {
      placeholder: "Selecciona empresa",
    });

    const modalEl = $("#modalPedido");
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    $("#formPedido").reset();
    modal.show();
  }

  function getSucursalNombreById(id, sucursales) {
    return sucursales.find((s) => s.id === id)?.nombre || "";
  }

  // Guardar pendiente (nuevo o actualización)
  async function onGuardarPendiente() {
    const id = $("#pendienteId").value || undefined;
    const descripcion = $("#descripcion").value.trim();
    const fechaIso = $("#fecha").value; // yyyy-mm-dd
    const sucursalId = $("#sucursal").value; // ej: '002'
    const prioridadSel = $("#prioridad").value; // '1'|'2'|'3'

    if (!descripcion || !fechaIso || !sucursalId || !prioridadSel) {
      createToast("Completa los campos requeridos", "error");
      return;
    }

    // Convertir fecha a dd/mm/yyyy
    const fechaDMY = (() => {
      const [yyyy, mm, dd] = fechaIso.split("-");
      return `${dd}/${mm}/${yyyy}`;
    })();

    if (!id) {
      // Crear nueva tarea con estado PE
      try {
        setLoading(true);
        const res = await insertarTarea({
          tarea: descripcion,
          prioridad: String(prioridadSel),
          fecha: fechaDMY,
          estado: "PE",
          sucursal: sucursalId,
        });
        const tareaId = res?.id;
        // Si hay pedidos, guardarlos con el id devuelto (placeholder de momento)
        if (
          Array.isArray(pedidosTemp) &&
          pedidosTemp.length > 0 &&
          tareaId != null
        ) {
          try {
            await guardarPedidos(tareaId, pedidosTemp);
          } catch (e) {
            console.warn("Fallo guardarPedidos (placeholder):", e);
          }
        }
        createToast("Tarea creada correctamente", "success");
      } catch (e) {
        createToast("No se pudo crear la tarea", "error");
        console.error(e);
        return;
      } finally {
        setLoading(false);
      }
    } else {
      // Edición: usar endpoint actualizar-tarea (id, prioridad, sucursal)
      try {
        setLoading(true);
        const response = await AppApi.actualizarTarea({
          id,
          prioridad: prioridadSel,
          sucursal: sucursalId,
          tarea: descripcion,
          fecha: fechaDMY,
        });
        console.log("Respuesta del servidor:", response);
        const successMessage =
          response.mensaje ||
          response.message ||
          "Tarea actualizada correctamente";
        createToast(successMessage, "success");
        bootstrap.Modal.getInstance($("#modalPendiente"))?.hide();
        await loadPendientes();
      } catch (e) {
        console.error("Error al actualizar tarea:", e);
        createToast(
          `No se pudo actualizar la tarea: ${
            e?.message || "Error desconocido"
          }`,
          "error"
        );
      } finally {
        setLoading(false);
      }
    }

    bootstrap.Modal.getInstance($("#modalPendiente"))?.hide();
    await loadPendientes();
  }

  // Eventos
  function bindEvents() {
    // Botón para crear nuevo pendiente
    $("#btnNuevoPendiente").addEventListener("click", () =>
      openModalPendiente()
    );

    // Eventos de filtros
    const filtroTarea = $('#filtroTarea');
    const filtroSucursal = $('#filtroSucursal');
    const filtroEstado = $('#filtroEstado');

    if (filtroTarea) {
      filtroTarea.addEventListener('input', filterPendientes);
    }

    if (filtroSucursal) {
      filtroSucursal.addEventListener('change', filterPendientes);
    }

    if (filtroEstado) {
      filtroEstado.addEventListener('change', filterPendientes);
    }

    // Evento de paginación (usar delegación de eventos para elementos dinámicos)
    document.addEventListener('click', (ev) => {
      const link = ev.target.closest('#paginacion a.page-link');
      if (!link) return;
      
      ev.preventDefault();
      
      // Verificar si el elemento padre (li) está deshabilitado
      const li = link.closest('li.page-item');
      if (li && li.classList.contains('disabled')) return;
      
      const page = parseInt(link.getAttribute('data-page'), 10);
      if (page && !isNaN(page) && page > 0) {
        const filtered = getFilteredPendientes();
        const totalPages = Math.ceil(filtered.length / pageSize);
        
        // Validar que la página esté en rango
        if (page <= totalPages && page !== currentPage) {
          currentPage = page;
          renderFilteredPendientes(false); // No resetear página, solo cambiar
          // Scroll al inicio de la tabla
          const tabla = $('#tablaPendientes');
          if (tabla) {
            tabla.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      }
    });

    // Click en ícono editar de cada fila
    $("#tablaPendientes tbody").addEventListener("click", async (ev) => {
      const btnEdit = ev.target.closest('[data-action="edit"]');
      const btnDelete = ev.target.closest('[data-action="delete"]');
      const btnState = ev.target.closest('[data-action="state"]');
      const btnViewPedidos = ev.target.closest('[data-action="view-pedidos"]');

      if (btnViewPedidos) {
        const id = btnViewPedidos.getAttribute("data-id");
        await openModalPedidosTarea(id);
        return;
      }

      if (btnState) {
        const id = btnState.getAttribute("data-id");
        console.info("[estado] click en botón estado", {
          id,
          raw: btnState.getAttribute("data-estado"),
        });
        // normalizar estado a códigos
        const raw = String(
          btnState.getAttribute("data-estado") || ""
        ).toUpperCase();
        const norm = (() => {
          if (raw === "PE" || raw.startsWith("PEN")) return "PE";
          if (raw === "PR" || raw.startsWith("PRO")) return "PR";
          if (raw === "AT" || raw.startsWith("AT")) return "AT";
          return raw;
        })();

        let nextEstado = null;
        let msg = "";
        if (norm === "PE") {
          nextEstado = "PR";
          msg = "¿Deseas iniciar la tarea?";
        } else if (norm === "PR") {
          nextEstado = "AT";
          msg = "¿Deseas dar por finalizado esta tarea?";
        } else {
          createToast("Esta tarea no permite cambio de estado", "error");
          return;
        }

        console.info("[estado] confirmado?", { norm, nextEstado });

        if (confirm(msg)) {
          try {
            setLoading(true);
            console.info("[estado] POST actualizar-estado-tarea", {
              id,
              estado: nextEstado,
            });
            await AppApi.actualizarEstadoTarea({ id, estado: nextEstado });
            createToast("Estado actualizado correctamente", "success");
            await loadPendientes();
          } catch (e) {
            createToast(
              `No se pudo actualizar el estado: ${e?.message || ""}`,
              "error"
            );
            console.error("actualizarEstadoTarea error", e);
          } finally {
            setLoading(false);
          }
        }
        return;
      }

      if (btnEdit) {
        const id = btnEdit.getAttribute("data-id");
        try {
          // Intentar traer detalle desde endpoint (placeholder en api.js)
          const det = await fetchPendienteDetalle(id);
          // Mapear detalle al formato del formulario
          const sucursales = await fetchSucursales();
          const empresas = await fetchEmpresas();
          const mapFecha = (f) => {
            // Convierte dd/mm/yyyy a yyyy-mm-dd si aplica
            if (!f) return "";
            if (/^\d{2}\/\d{2}\/\d{4}$/.test(f)) {
              const [dd, mm, yyyy] = f.split("/");
              return `${yyyy}-${mm}-${dd}`;
            }
            return f; // ya compatible
          };
          const mapPrioridad = (p) => {
            if (!p) return "";
            const k = p.toString().toLowerCase();
            if (k.includes("alto")) return "alta";
            if (k.includes("medio")) return "media";
            if (k.includes("bajo")) return "baja";
            return k;
          };
          // Intentar resolver sucursalId por nombre si no viene
          let sucursalId = det.sucursalId || "";
          if (!sucursalId && det.sucursal) {
            const found = sucursales.find(
              (s) =>
                (s.nombre || "").toLowerCase() ===
                det.sucursal.toString().toLowerCase()
            );
            if (found) sucursalId = found.id;
          }

          // Enriquecer pedidos con empresaNombre
          const pedidosDet = Array.isArray(det.pedidos)
            ? det.pedidos.map((pd) => ({
                ...pd,
                empresaNombre:
                  empresas.find((e) => e.id === pd.empresaId)?.nombre ||
                  pd.empresaId,
              }))
            : [];

          const model = {
            id: det.id,
            descripcion: det.descripcion || det.tarea || "",
            fecha: mapFecha(det.fecha),
            sucursalId,
            prioridad: mapPrioridad(det.prioridad),
            pedidos: pedidosDet,
          };
          await openModalPendiente(model);
        } catch (err) {
          // Si no hay endpoint configurado o falla, informamos y abrimos modal con datos mínimos del listado
          createToast(
            "No se pudo cargar el detalle. Configura el endpoint de detalle.",
            "error"
          );
          // Buscar datos del listado para pre-llenar lo posible
          const listado = await fetchPendientes();
          const basic = listado.find((x) => x.id === id);
          if (basic) {
            const sucursales = await fetchSucursales();
            let sucursalId = "";
            if (basic.sucursal) {
              const found = sucursales.find(
                (s) =>
                  (s.nombre || "").toLowerCase() ===
                  basic.sucursal.toString().toLowerCase()
              );
              if (found) sucursalId = found.id;
            }
            const fechaIso = /^\d{2}\/\d{2}\/\d{4}$/.test(basic.fecha || "")
              ? (() => {
                  const [dd, mm, yyyy] = basic.fecha.split("/");
                  return `${yyyy}-${mm}-${dd}`;
                })()
              : basic.fecha || "";
            const prioridad = (basic.prioridad || "")
              .toLowerCase()
              .includes("alto")
              ? "alta"
              : (basic.prioridad || "").toLowerCase().includes("medio")
              ? "media"
              : (basic.prioridad || "").toLowerCase().includes("bajo")
              ? "baja"
              : "";
            await openModalPendiente({
              id: basic.id,
              descripcion: basic.tarea || "",
              fecha: fechaIso,
              sucursalId,
              prioridad,
              pedidos: [],
            });
          }
        }
        return;
      }

      if (btnDelete) {
        const id = btnDelete.getAttribute("data-id");
        if (confirm(`¿Eliminar la tarea ${id}?`)) {
          try {
            setLoading(true);
            await AppApi.eliminarTarea(id);
            createToast("Tarea eliminada", "success");
            await loadPendientes();
          } catch (e) {
            createToast(
              `No se pudo eliminar la tarea: ${e?.message || ""}`,
              "error"
            );
            console.error("eliminarTarea error", e);
          } finally {
            setLoading(false);
          }
        }
      }
    });

    // Abrir modal de pedido pequeño
    $("#btnAgregarPedido").addEventListener("click", openModalPedido);

    // Guardar pedido temporal
    $("#btnGuardarPedido").addEventListener("click", async () => {
      const empresaSel = $("#empresa");
      const tipo = $("#tipoPedido").value; // 'c' | 's'
      const serieRaw = $("#seriePedido").value.trim();
      const numeroRaw = $("#numeroPedido").value.trim();

      if (!empresaSel.value || !tipo || !numeroRaw) {
        createToast("Completa los datos del pedido", "error");
        return;
      }

      // Normalizar: solo dígitos y pad izquierda
      const digits = (s) => (s || "").replace(/\D/g, "");
      const pad = (v, len) => digits(v).padStart(len, "0").slice(-len);
      const serie = pad(serieRaw || "0001", 4);
      const numero = pad(numeroRaw, 7);

      const empresaNombre =
        empresaSel.options[empresaSel.selectedIndex].textContent;
      const pedido = {
        empresaId: empresaSel.value,
        empresaNombre,
        tipo,
        serie,
        numero,
      };
      const currentId = $("#pendienteId").value;
      if (currentId) {
        // Modo edición: insertar directamente en BD
        try {
          setLoading(true);
          await insertPedido(currentId, pedido);
          pedidosTemp.push(pedido);
          renderPedidosTemp(pedidosTemp, $("#tablaPedidosTemp"));
          createToast("Pedido agregado", "success");
        } catch (e) {
          createToast(
            `No se pudo agregar el pedido: ${e?.message || ""}`,
            "error"
          );
          console.error("insertPedido error", e);
          return;
        } finally {
          setLoading(false);
        }
      } else {
        // Modo nuevo: solo temporal
        pedidosTemp.push(pedido);
        renderPedidosTemp(pedidosTemp, $("#tablaPedidosTemp"));
      }
      bootstrap.Modal.getInstance($("#modalPedido"))?.hide();
      $("#formPedido").reset();
      // Restaurar serie por defecto tras reset
      $("#seriePedido").value = "0001";
    });

    // Eliminar pedido temporal
    $("#tablaPedidosTemp").addEventListener("click", async (ev) => {
      const btn = ev.target.closest('[data-action="remove-pedido"]');
      if (!btn) return;
      const idx = parseInt(btn.getAttribute("data-index"), 10);
      if (Number.isNaN(idx)) return;

      const currentId = $("#pendienteId").value;
      if (currentId) {
        // Modo edición: eliminar en BD y luego de la lista
        const idPedidoAttr = btn.getAttribute("data-idpedido");
        try {
          setLoading(true);
          if (idPedidoAttr) {
            await eliminarPedidoById(currentId, idPedidoAttr);
          } else {
            const pedido = {
              empresaId: btn.getAttribute("data-empresa"),
              tipo: btn.getAttribute("data-tipo"),
              serie: btn.getAttribute("data-serie"),
              numero: btn.getAttribute("data-numero"),
            };
            await eliminarPedido(currentId, pedido);
          }
          pedidosTemp.splice(idx, 1);
          renderPedidosTemp(pedidosTemp, $("#tablaPedidosTemp"));
          createToast("Pedido eliminado", "success");
        } catch (e) {
          createToast(
            `No se pudo eliminar el pedido: ${e?.message || ""}`,
            "error"
          );
          console.error("eliminarPedido error", e);
        } finally {
          setLoading(false);
        }
      } else {
        // Modo nuevo: solo quitar de la lista temporal
        pedidosTemp.splice(idx, 1);
        renderPedidosTemp(pedidosTemp, $("#tablaPedidosTemp"));
      }
    });

    // Guardar pendiente
    $("#btnGuardarPendiente").addEventListener("click", onGuardarPendiente);
  }

  // Cargar sucursales en el filtro
  async function loadSucursalesFilter() {
    try {
      const sucursales = await fetchSucursales();
      const filtroSucursal = $('#filtroSucursal');
      if (filtroSucursal) {
        // Mantener la opción "Todas las sucursales"
        const todasOption = filtroSucursal.querySelector('option[value=""]');
        filtroSucursal.innerHTML = '';
        if (todasOption) {
          filtroSucursal.appendChild(todasOption);
        }
        
        // Agregar sucursales
        sucursales.forEach(s => {
          const option = document.createElement('option');
          option.value = s.nombre; // Usar nombre como valor para comparar
          option.textContent = s.nombre;
          filtroSucursal.appendChild(option);
        });
      }
    } catch (e) {
      console.error('Error al cargar sucursales para filtro:', e);
    }
  }

  // Init
  document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await loadSucursalesFilter();
    await loadPendientes();
  });
})();
